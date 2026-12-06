#!/usr/bin/env node
// Bangumi 评分同步 CLI（§8.11 A-SYNC：同步由服务器端 CLI 执行，Web 端 /admin/sync 只读展示）
//
// 从 Bangumi OpenAPI（api.bgm.tv v0）拉取评分与收藏分布，写回 subject 评分字段、
// 追加 rating_snapshot 快照，并记录一条 sync_log（job_name = bangumi_rating）。
//
// 用法：
//   node scripts/sync-bangumi-rating.mjs                 # 全量（所有含 bangumi 映射的条目）
//   node scripts/sync-bangumi-rating.mjs --limit 5       # 试运行：只取前 5 条
//   node scripts/sync-bangumi-rating.mjs --ids 84,73     # 指定内部条目 id（逗号分隔）
//   node scripts/sync-bangumi-rating.mjs --season current  # 只同步当季条目（按北京时间推导季度）
//   node scripts/sync-bangumi-rating.mjs --season 2026-Q4  # 只同步指定季度（可与 --limit/--ids 叠加）
//   node scripts/sync-bangumi-rating.mjs --interval 800  # 请求间隔 ms（默认 500）
//
// bgm.tv 需代理可达（Node ≥ 24 内置代理支持）：
//   $env:HTTPS_PROXY='http://127.0.0.1:7897'; node --use-env-proxy scripts/sync-bangumi-rating.mjs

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
// --season：current = 按北京时间推导当季；YYYY-QN = 指定季度。评分/收藏在播出当季变动最快，
// 旧季度基本冻结，常态只需同步当季以降低 bgm.tv API 压力；不带 --season 仍为全量
const SEASON = argValue('--season')

// Bangumi 要求自述式 User-Agent，否则 403
const UA = process.env.BGM_USER_AGENT || 'dimlens/db-sync (+https://dimlens.example; mailto:admin@dimlens.example)'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- Bangumi API ----

async function fetchBgmSubject(bgmId) {
  let lastErr
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`https://api.bgm.tv/v0/subjects/${bgmId}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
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

/** v0 响应 → subject 评分字段（collection 键名与 v0 API 一致，前台 RatingPanel 直接消费） */
function normalize(data) {
  const r = data.rating ?? {}
  const c = data.collection ?? {}
  return {
    ratingScore: typeof r.score === 'number' && r.score > 0 ? r.score : null,
    ratingTotal: typeof r.total === 'number' && r.total > 0 ? r.total : 0,
    ratingRank: typeof r.rank === 'number' && r.rank > 0 ? r.rank : null,
    ratingCount: r.count && typeof r.count === 'object' ? r.count : null,
    collection: {
      wish: c.wish ?? 0,
      doing: c.doing ?? 0,
      collect: c.collect ?? 0,
      on_hold: c.on_hold ?? 0,
      dropped: c.dropped ?? 0,
    },
  }
}

// ---- 主流程 ----

const prisma = new PrismaClient()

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

  console.log(`待同步 ${maps.length} 条 · 季 ${SEASON ?? '全部'}（间隔 ${INTERVAL}ms）`)

  let ok = 0
  let skip = 0
  let fail = 0

  for (let i = 0; i < maps.length; i++) {
    const map = maps[i]
    const id = map.entityId
    const bgmId = map.externalId
    const label = `#${id} ${nameById.get(id.toString()) ?? '?'} (bgm ${bgmId})`
    const prefix = `[${i + 1}/${maps.length}]`

    const { data, notFound, error } = await fetchBgmSubject(bgmId)
    if (notFound) {
      skip++
      console.log(`${prefix} ${label} → 跳过：Bangumi 无此条目`)
    } else if (error || !data) {
      fail++
      console.error(`${prefix} ${label} → 失败：${error ?? 'empty response'}`)
    } else {
      const fields = normalize(data)
      const now = new Date()
      try {
        await prisma.$transaction([
          prisma.subject.update({ where: { id }, data: { ...fields, syncedAt: now } }),
          prisma.ratingSnapshot.create({
            data: { subjectId: id, score: fields.ratingScore, total: fields.ratingTotal, count: fields.ratingCount, collectedAt: now },
          }),
        ])
        ok++
        const score = fields.ratingScore != null ? fields.ratingScore.toFixed(1) : '—'
        console.log(
          `${prefix} ${label} → ${score} · ${fields.ratingTotal}人 · rank ${fields.ratingRank ? '#' + fields.ratingRank : '—'} · 收藏 ${fields.collection.collect}`
        )
      } catch (e) {
        fail++
        console.error(`${prefix} ${label} → 写库失败：${e.message.split('\n')[0]}`)
      }
    }

    if (i < maps.length - 1) await sleep(INTERVAL)
  }

  const finishedAt = new Date()
  const summary = `共 ${maps.length} 条：成功 ${ok}，跳过 ${skip}，失败 ${fail}`
  console.log(summary + `，耗时 ${((finishedAt - startedAt) / 1000).toFixed(1)}s`)

  await prisma.syncLog.create({
    data: {
      jobName: 'bangumi_rating',
      status: ok === 0 && fail > 0 ? 'failed' : 'success',
      message: summary,
      startedAt,
      finishedAt,
    },
  })
} finally {
  await prisma.$disconnect()
}
