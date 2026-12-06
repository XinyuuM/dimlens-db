#!/usr/bin/env node
// Bangumi 信息同步 CLI（§8.11 A-SYNC：同步由服务器端 CLI 执行，Web 端 /admin/sync 只读展示）
//
// 从 Bangumi OpenAPI（api.bgm.tv v0）拉取条目详情（infobox / tags / 章节 / CAST / 关联），
// 写入 6 张派生子表：subject_infobox / subject_tag / episode / character(+subject_character)
// / character_actor / subject_relation，并更新 subject.synced_at，
// 记录一条 sync_log（job_name = bangumi_info）。
//
// 数据边界与锁定契约（§9.4）：
// - 本脚本不写 subject 主表业务字段（summary/date/封面等归导入批次与人工校对管），仅补全
//   派生子表，因此与 subject 字段的 field_override.is_locked 无冲突；
// - character / person 行的 name/images/summary 可能被人工锁定：更新前查 field_override，
//   is_locked=1 的字段一律跳过（新建行不可能有锁定，直接建）；
// - subject_relation.relatedSubjectId 是内部外键：仅当目标的 Bangumi id 也在
//   external_id_map（source=bangumi, entityType=subject）且条目存活时才建边，其余跳过；
// - 每条目一个事务：先 deleteMany 子表再重建（派生数据全量刷新，幂等自愈）。
//
// 用法：
//   node scripts/sync-bangumi-info.mjs                  # 全量（所有含 bangumi 映射的条目）
//   node scripts/sync-bangumi-info.mjs --limit 5        # 试运行：只取前 5 条
//   node scripts/sync-bangumi-info.mjs --ids 84,73      # 指定内部条目 id（逗号分隔）
//   node scripts/sync-bangumi-info.mjs --season current  # 只同步当季条目（按北京时间推导季度）
//   node scripts/sync-bangumi-info.mjs --season 2026-Q4  # 只同步指定季度（可与 --limit/--ids 叠加）
//   node scripts/sync-bangumi-info.mjs --interval 800   # 请求间隔 ms（默认 500，下限 200）
//   node scripts/sync-bangumi-info.mjs --dry-run        # 只拉取计数，不落库
//
// bgm.tv 需代理可达（Node ≥ 24 内置代理支持）：
//   $env:HTTPS_PROXY='http://127.0.0.1:7897'; node --use-env-proxy scripts/sync-bangumi-info.mjs

import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

for (const f of ['.env.local', '.env']) {
  const p = join(ROOT, f)
  if (!existsSync(p)) continue
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    if (process.env[m[1]] !== undefined) continue
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

// ---- 参数 ----

const argv = process.argv.slice(2)
function argValue(name) {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}

const LIMIT = Number(argValue('--limit')) || 0
const IDS = (argValue('--ids') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => BigInt(s))
const INTERVAL = Math.max(Number(argValue('--interval')) || 500, 200)
const DRY_RUN = argv.includes('--dry-run')
// --season：current = 按北京时间推导当季；YYYY-QN = 指定季度。旧季度数据基本冻结，常态只需
// 同步当季（条目数约为全量的 1/3），显著降低 bgm.tv API 压力；不带 --season 仍为全量
const SEASON = argValue('--season')

// Bangumi 要求自述式 User-Agent，否则 403
const UA = process.env.BGM_USER_AGENT || 'dimlens/db-sync (+https://dimlens.example; mailto:admin@dimlens.example)'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- Bangumi API ----

async function fetchBgm(pathname, timeoutMs = 90000) {
  let lastErr
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`https://api.bgm.tv${pathname}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        // bgm.tv 服务端偶发长尾延迟（实测主端点可 >45s，characters 端点可 >60s），超时放宽
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.status === 404) return { notFound: true }
      // 429 / 5xx：退避后重试一次
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`)
      if (!res.ok) return { error: `HTTP ${res.status}` }
      return { data: await res.json() }
    } catch (e) {
      lastErr = e
      await sleep(2000)
    }
  }
  return { error: lastErr?.message ?? 'unknown' }
}

/** 章节分页拉全：官方 v0 端点是 /v0/episodes?subject_id=（{data,total} 信封），按 total 循环 offset */
async function fetchAllEpisodes(bgmId) {
  const out = []
  for (let offset = 0; ; offset += 100) {
    const { data, notFound, error } = await fetchBgm(`/v0/episodes?subject_id=${bgmId}&limit=100&offset=${offset}`)
    if (notFound) return { data: [] }
    if (error || !data) return { error: error ?? 'empty' }
    const list = Array.isArray(data?.data) ? data.data : []
    out.push(...list)
    const total = Number(data?.total ?? 0)
    if (list.length === 0 || out.length >= total) break
  }
  return { data: out }
}

// ---- 归一化 ----

const EPISODE_TYPE = { 0: 'main', 1: 'sp', 2: 'op', 3: 'ed' }
const CHARACTER_ROLE = { 1: 'main', 2: 'support', 3: 'background' }

/** infobox：value 为 string 或 [{v}] 数组 → string[]；uk(subjectId,key) 要求 key 唯一，重复保首个。
 *  去重键按 NFKC+小写归一（utf8mb4_unicode_ci 大小写/全半角不敏感，原文不同也会撞唯一键） */
function normalizeInfobox(infobox) {
  const rows = []
  const seen = new Set()
  for (const item of Array.isArray(infobox) ? infobox : []) {
    const key = typeof item?.key === 'string' ? item.key.trim().slice(0, 191) : ''
    const nkey = key.normalize('NFKC').toLowerCase()
    if (!key || seen.has(nkey)) continue
    const v = item.value
    const value = Array.isArray(v)
      ? v.map((x) => (typeof x === 'string' ? x : x?.v)).filter((x) => typeof x === 'string' && x.trim())
      : typeof v === 'string' && v.trim()
        ? [v.trim()]
        : []
    if (value.length === 0) continue
    seen.add(nkey)
    rows.push({ key, value, sort: rows.length })
  }
  return rows
}

/** tags：去重键 NFKC+小写归一（同名/同形标签取较大 count） */
function normalizeTags(tags) {
  const byKey = new Map()
  for (const t of Array.isArray(tags) ? tags : []) {
    const name = typeof t?.name === 'string' ? t.name.trim().slice(0, 64) : ''
    if (!name) continue
    const count = Number.isInteger(t?.count) && t.count > 0 ? t.count : 0
    const key = name.normalize('NFKC').toLowerCase()
    const prev = byKey.get(key)
    if (!prev) byKey.set(key, { name, count })
    else if (count > prev.count) byKey.set(key, { ...prev, count })
  }
  return [...byKey.values()]
}

function parseDuration(d) {
  if (typeof d !== 'string' || !d.trim()) return null
  const t = d.trim()
  const min = t.match(/^(\d+)\s*(?:m|min|分)$/i)
  if (min) return Number(min[1]) * 60
  if (/^\d{1,3}:\d{2}(:\d{2})?$/.test(t)) return t.split(':').reduce((acc, n) => acc * 60 + Number(n), 0)
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? n : null
}

function normalizeEpisodes(list) {
  const rows = (Array.isArray(list) ? list : []).map((e) => {
    const sort = Number(e?.sort)
    const ep = e?.ep != null ? Number(e.ep) : null
    return {
      bgmId: e?.id != null ? String(e.id) : '',
      type: EPISODE_TYPE[e?.type] ?? 'main',
      sort: Number.isFinite(sort) ? sort : 0,
      ep: ep != null && Number.isFinite(ep) ? ep : null,
      name: typeof e?.name === 'string' && e.name.trim() ? e.name.slice(0, 255) : null,
      nameCn: typeof e?.name_cn === 'string' && e.name_cn.trim() ? e.name_cn.slice(0, 255) : null,
      airdate:
        typeof e?.airdate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.airdate) ? new Date(e.airdate) : null,
      duration: parseDuration(e?.duration),
      description: typeof e?.description === 'string' && e.description.trim() ? e.description : null,
    }
  })
  // uk(subjectId,type,sort)：同 type 内 sort 去重保首个
  const seen = new Set()
  return rows.filter((r) => {
    if (!r.bgmId) return false
    const k = `${r.type}:${r.sort}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

function normalizeCharacters(list) {
  const rows = (Array.isArray(list) ? list : []).map((c, i) => ({
    bgmId: c?.id != null ? String(c.id) : '',
    name: typeof c?.name === 'string' ? c.name.slice(0, 255) : '',
    images:
      c?.images && typeof c.images === 'object'
        ? { large: c.images.large ?? null, medium: c.images.medium ?? null }
        : null,
    summary: typeof c?.summary === 'string' && c.summary.trim() ? c.summary : null,
    role: CHARACTER_ROLE[c?.role] ?? 'support',
    sort: i,
    actors: (Array.isArray(c?.actors) ? c.actors : [])
      .map((a) => ({
        bgmId: a?.id != null ? String(a.id) : '',
        name: typeof a?.name === 'string' ? a.name.slice(0, 255) : '',
        images:
          a?.images && typeof a.images === 'object'
            ? { large: a.images.large ?? null, medium: a.images.medium ?? null }
            : null,
      }))
      .filter((a) => a.bgmId && a.name),
  }))
  // uk(subjectId,characterId)：同角色去重保首个
  const seen = new Set()
  return rows.filter((r) => {
    if (!r.bgmId || !r.name) return false
    if (seen.has(r.bgmId)) return false
    seen.add(r.bgmId)
    return true
  })
}

/** 关联分组归一化（§约定：MAIN 前传/续集/主线，BRANCH 外传/番外/衍生，ADAPTATION 改编，其余 OTHER） */
function relationGroup(relation) {
  const r = String(relation ?? '')
  if (/前传|续集|主线|正传/.test(r)) return 'MAIN'
  if (/外传|番外|衍生|side\s*story|spin[- ]?off/i.test(r)) return 'BRANCH'
  if (/改编/.test(r)) return 'ADAPTATION'
  return 'OTHER'
}

function normalizeRelations(list) {
  const rows = (Array.isArray(list) ? list : [])
    .map((s) => ({
      bgmId: s?.id != null ? String(s.id) : '',
      relation: typeof s?.relation === 'string' && s.relation.trim() ? s.relation.trim().slice(0, 64) : '关联',
      relationGroup: relationGroup(s?.relation),
    }))
    .filter((r) => /^\d+$/.test(r.bgmId))
  // uk(subjectId,relatedSubjectId,relation)：同目标同关系去重保首个（键按 NFKC+小写归一防 ci 碰撞）
  const seen = new Set()
  return rows.filter((r) => {
    const k = `${r.bgmId}:${r.relation.normalize('NFKC').toLowerCase()}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

// ---- 主流程 ----

const prisma = new PrismaClient()

/** §9.4 锁定保护：更新 character/person 行前查 field_override，is_locked=1 的字段跳过 */
async function lockedPatch(tx, entityType, entityId, data) {
  const locks = await tx.fieldOverride.findMany({
    where: { entityType, entityId, isLocked: true },
    select: { fieldName: true },
  })
  const locked = new Set(locks.map((l) => l.fieldName))
  const patch = {}
  for (const [k, v] of Object.entries(data)) if (!locked.has(k)) patch[k] = v
  return patch
}

try {
  const startedAt = new Date()

  // 解析 --season → season.id（季度不存在直接退出，避免误跑全量）
  let seasonId
  if (SEASON) {
    let year
    let quarter
    if (SEASON === 'current') {
      const bj = new Date(Date.now() + 8 * 3600e3) // UTC+8 北京时间
      const month = bj.getUTCMonth() + 1
      year = bj.getUTCFullYear()
      quarter = month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4
    } else {
      const m = SEASON.match(/^(\d{4})-Q([1-4])$/)
      if (!m) {
        console.error(`--season 需为 current 或 YYYY-QN（如 2026-Q4），收到：${SEASON}`)
        process.exit(1)
      }
      year = Number(m[1])
      quarter = Number(m[2])
    }
    const season = await prisma.season.findUnique({ where: { year_quarter: { year, quarter } } })
    if (!season) {
      console.error(`季度 ${year}-Q${quarter} 不在 season 表中，请先确认导入批次的季度`)
      process.exit(1)
    }
    seasonId = season.id
  }

  const where = {
    source: 'bangumi',
    entityType: 'subject',
    ...(IDS.length ? { entityId: { in: IDS } } : {}),
  }
  let maps = await prisma.externalIdMap.findMany({ where, orderBy: { entityId: 'asc' } })
  if (seasonId !== undefined) {
    const inSeason = await prisma.subject.findMany({ where: { seasonId }, select: { id: true } })
    const allow = new Set(inSeason.map((s) => s.id.toString()))
    maps = maps.filter((m) => allow.has(m.entityId.toString()))
  }
  if (LIMIT > 0) maps = maps.slice(0, LIMIT)

  const subjects = await prisma.subject.findMany({
    where: { id: { in: maps.map((m) => m.entityId) } },
    select: { id: true, name: true },
  })
  const nameById = new Map(subjects.map((s) => [s.id.toString(), s.name]))

  // ExternalIdMap 无外键约束，可能残留已删除条目的映射，跳过
  const exists = new Set(subjects.map((s) => s.id.toString()))
  maps = maps.filter((m) => exists.has(m.entityId.toString()))

  console.log(
    `待同步 ${maps.length} 条 · 季 ${SEASON ?? '全部'}（间隔 ${INTERVAL}ms${DRY_RUN ? '，dry-run 不落库' : ''}）`,
  )

  let ok = 0
  let skip = 0
  let fail = 0

  for (let i = 0; i < maps.length; i++) {
    const map = maps[i]
    const id = map.entityId
    const bgmId = map.externalId
    const label = `#${id} ${nameById.get(id.toString()) ?? '?'} (bgm ${bgmId})`
    const prefix = `[${i + 1}/${maps.length}]`

    // 四端点：主条目（infobox/tags）→ 章节 → CAST → 关联
    const sub = await fetchBgm(`/v0/subjects/${bgmId}`)
    await sleep(INTERVAL)
    const eps = await fetchAllEpisodes(bgmId)
    await sleep(INTERVAL)
    const chars = await fetchBgm(`/v0/subjects/${bgmId}/characters`, 150000)
    await sleep(INTERVAL)
    const rels = await fetchBgm(`/v0/subjects/${bgmId}/subjects`)
    if (i < maps.length - 1) await sleep(INTERVAL)

    if (sub.notFound) {
      skip++
      console.log(`${prefix} ${label} → 跳过：Bangumi 无此条目`)
      continue
    }
    if (sub.error || !sub.data) {
      fail++
      console.error(`${prefix} ${label} → 失败：${sub.error ?? 'empty response'}`)
      continue
    }
    if (eps.error) {
      fail++
      console.error(`${prefix} ${label} → 失败：章节接口 ${eps.error}`)
      continue
    }
    if (chars.error) {
      fail++
      console.error(`${prefix} ${label} → 失败：CAST 接口 ${chars.error}`)
      continue
    }

    const infoboxRows = normalizeInfobox(sub.data.infobox)
    const tagRows = normalizeTags(sub.data.tags)
    const epRows = normalizeEpisodes(eps.data)
    // /characters 与 /subjects（关联）返回裸数组；episodes 才是 {data,total} 分页信封
    const charRows = normalizeCharacters(chars.notFound ? [] : chars.data)
    const relRows = normalizeRelations(rels.notFound ? [] : rels.data)
    if (rels.error) relRows.length = 0 // 关联接口失败不阻塞其余数据

    const counts = `infobox ${infoboxRows.length} · tags ${tagRows.length} · 章节 ${epRows.length} · 角色 ${charRows.length} · 关联 ${relRows.length}`
    if (DRY_RUN) {
      ok++
      console.log(`${prefix} ${label} → ${counts}`)
      continue
    }

    try {
      // 关联目标解析为内部条目（仅存活条目建边；自身排除）
      const relMaps = relRows.length
        ? await prisma.externalIdMap.findMany({
            where: { source: 'bangumi', entityType: 'subject', externalId: { in: relRows.map((r) => r.bgmId) } },
          })
        : []
      const relSubjects = relMaps.length
        ? await prisma.subject.findMany({ where: { id: { in: relMaps.map((m) => m.entityId) } }, select: { id: true } })
        : []
      const internalByBgm = new Map(relMaps.map((m) => [m.externalId, m.entityId]))
      const alive = new Set(relSubjects.map((s) => s.id.toString()))

      // CAST：已映射的 character/person 内部 id（事务外批量读，事务内 upsert/刷新）
      const charBgmIds = charRows.map((c) => c.bgmId)
      const personBgmIds = charRows.flatMap((c) => c.actors.map((a) => a.bgmId))
      const charMaps = charBgmIds.length
        ? await prisma.externalIdMap.findMany({
            where: { source: 'bangumi', entityType: 'character', externalId: { in: charBgmIds } },
          })
        : []
      const personMaps = personBgmIds.length
        ? await prisma.externalIdMap.findMany({
            where: { source: 'bangumi', entityType: 'person', externalId: { in: personBgmIds } },
          })
        : []
      const charIdByBgm = new Map(charMaps.map((m) => [m.externalId, m.entityId]))
      const personIdByBgm = new Map(personMaps.map((m) => [m.externalId, m.entityId]))

      const now = new Date()
      await prisma.$transaction(async (tx) => {
        // 子表全量刷新（派生数据，先清后建）
        await tx.subjectInfobox.deleteMany({ where: { subjectId: id } })
        await tx.subjectTag.deleteMany({ where: { subjectId: id } })
        await tx.episode.deleteMany({ where: { subjectId: id } })
        await tx.subjectCharacter.deleteMany({ where: { subjectId: id } })
        await tx.characterActor.deleteMany({ where: { subjectId: id } })
        await tx.subjectRelation.deleteMany({ where: { subjectId: id } })

        if (infoboxRows.length) {
          await tx.subjectInfobox.createMany({
            data: infoboxRows.map((r) => ({ subjectId: id, key: r.key, value: r.value, sort: r.sort })),
            skipDuplicates: true,
          })
        }
        if (tagRows.length) {
          await tx.subjectTag.createMany({
            data: tagRows.map((t) => ({ subjectId: id, name: t.name, count: t.count })),
            skipDuplicates: true,
          })
        }
        if (epRows.length) {
          await tx.episode.createMany({
            data: epRows.map((e) => ({
              subjectId: id,
              type: e.type,
              sort: e.sort,
              ep: e.ep,
              name: e.name,
              nameCn: e.nameCn,
              airdate: e.airdate,
              duration: e.duration,
              description: e.description,
            })),
            skipDuplicates: true,
          })
        }

        // CAST：character / person 按 Bangumi id upsert（新建行回写 external_id_map）
        for (const [ci, c] of charRows.entries()) {
          let characterId = charIdByBgm.get(c.bgmId)
          if (characterId === undefined) {
            const created = await tx.character.create({
              data: { name: c.name, images: c.images, summary: c.summary },
            })
            characterId = created.id
            await tx.externalIdMap.create({
              data: { source: 'bangumi', entityType: 'character', externalId: c.bgmId, entityId: characterId },
            })
          } else {
            const patch = await lockedPatch(tx, 'character', characterId, {
              name: c.name,
              images: c.images,
              summary: c.summary,
            })
            if (Object.keys(patch).length) {
              await tx.character.update({ where: { id: characterId }, data: patch })
            }
          }

          await tx.subjectCharacter.create({
            data: { subjectId: id, characterId, role: c.role, sort: ci },
          })

          for (const a of c.actors) {
            let personId = personIdByBgm.get(a.bgmId)
            if (personId === undefined) {
              const created = await tx.person.create({
                data: { name: a.name, type: 'person', images: a.images },
              })
              personId = created.id
              await tx.externalIdMap.create({
                data: { source: 'bangumi', entityType: 'person', externalId: a.bgmId, entityId: personId },
              })
              personIdByBgm.set(a.bgmId, personId)
            } else {
              const patch = await lockedPatch(tx, 'person', personId, { name: a.name, images: a.images })
              if (Object.keys(patch).length) {
                await tx.person.update({ where: { id: personId }, data: patch })
              }
            }
            await tx.characterActor.create({
              data: { characterId, personId, subjectId: id },
            })
          }
        }

        // 关联条目（仅库内存活条目建边）
        let relSort = 0
        for (const r of relRows) {
          const related = internalByBgm.get(r.bgmId)
          if (related === undefined || !alive.has(related.toString()) || related === id) continue
          await tx.subjectRelation.create({
            data: {
              subjectId: id,
              relatedSubjectId: related,
              relation: r.relation,
              relationGroup: r.relationGroup,
              source: 'bangumi',
              sort: relSort++,
            },
          })
        }

        await tx.subject.update({ where: { id }, data: { syncedAt: now } })
      })
      ok++
      console.log(`${prefix} ${label} → ${counts}`)
    } catch (e) {
      fail++
      // Prisma 错误消息常以换行开头，取首个非空行并保留错误码
      const msg = String(e?.message ?? e)
        .split('\n')
        .filter((l) => l.trim())
        .slice(0, 2)
        .join(' ')
        .slice(0, 200)
      console.error(`${prefix} ${label} → 写库失败：${msg}${e?.code ? ` [${e.code}]` : ''}`)
    }
  }

  const finishedAt = new Date()
  const summary = `共 ${maps.length} 条：成功 ${ok}，跳过 ${skip}，失败 ${fail}`
  console.log(summary + `，耗时 ${((finishedAt - startedAt) / 1000).toFixed(1)}s`)

  if (!DRY_RUN) {
    await prisma.syncLog.create({
      data: {
        jobName: 'bangumi_info',
        status: ok === 0 && fail > 0 ? 'failed' : 'success',
        message: summary,
        startedAt,
        finishedAt,
      },
    })
  }
} finally {
  await prisma.$disconnect()
}
