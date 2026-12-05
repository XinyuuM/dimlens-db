#!/usr/bin/env node
// B 站 PV 候选抓取 CLI（§8.11：同步由服务器端脚本执行，Web 端 /admin/sync、/admin/uploaders 只读展示）
//
// 遍历启用中的 UP 主（bilibili_uploader），按 pubdate 倒序扫描其投稿列表，遇到 last_bvid
// 游标即停止；标题匹配到条目（name / nameCn / 别名）则落一条 Pv 候选（candidate + auto），
// 未匹配的视频只计数不落库。每轮更新游标并写一条 sync_log（job_name = bilibili_pv）。
//
// 用法：
//   node scripts/sync-bilibili-pv.mjs                       # 同步所有启用中的 UP 主
//   node scripts/sync-bilibili-pv.mjs --uploader 346671188  # 只抓指定 mid（停用的也可显式指定）
//   node scripts/sync-bilibili-pv.mjs --pages 5             # 每个 UP 最多扫描页数（默认 3）
//   node scripts/sync-bilibili-pv.mjs --dry-run             # 只匹配不落库（不建 PV / 不动游标 / 不写日志）
//   node scripts/sync-bilibili-pv.mjs --interval 2000       # 请求间隔 ms（默认 1200）
//
// 鉴权：B 站投稿列表接口已强制登录态，游客一律 412/352。需提供账号 Cookie：
//   方式一：$env:BILI_COOKIE='SESSDATA=xxx; buvid3=xxx; ...'   （浏览器 DevTools 复制 Cookie 头）
//   方式二：node scripts/sync-bilibili-pv.mjs --cookie "SESSDATA=..."

import { readFileSync, existsSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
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

const ONLY_MID = argValue('--uploader')
const MAX_PAGES = Math.max(Number(argValue('--pages')) || 3, 1)
const INTERVAL = Math.max(Number(argValue('--interval')) || 1200, 300)
const DRY_RUN = argv.includes('--dry-run')
// 账号 Cookie（--cookie 优先于 BILI_COOKIE env）
const ACCOUNT_COOKIE = argValue('--cookie') ?? process.env.BILI_COOKIE ?? null

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- B 站 API（WBI 签名，公开资料通用算法）----

const MIXIN_ETAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28,
  14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54,
  21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

let wbiKeys = null
let visitorCookie = null

/** 账号 Cookie（提供时跳过游客流程）或真实游客 cookie（随机 uuid 会触发 -352 风控） */
async function getVisitorCookie() {
  if (ACCOUNT_COOKIE) return ACCOUNT_COOKIE
  if (visitorCookie) return visitorCookie
  const res = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(15000),
  })
  const body = await res.json()
  const b3 = body?.data?.b_3
  const b4 = body?.data?.b_4
  visitorCookie = b3 ? `buvid3=${b3}${b4 ? `; buvid4=${b4}` : ''}` : `buvid3=${randomUUID()}`
  return visitorCookie
}

async function getWbiKeys() {
  if (wbiKeys) return wbiKeys
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': UA, Cookie: await getVisitorCookie() },
    signal: AbortSignal.timeout(15000),
  })
  const body = await res.json()
  const img = body?.data?.wbi_img?.img_url
  const sub = body?.data?.wbi_img?.sub_url
  if (!img || !sub) throw new Error(`nav 接口无 wbi_img（code ${body?.code} ${body?.message ?? ''}）`)
  const base = (u) => u.split('/').pop()?.split('.')[0] ?? ''
  const raw = base(img) + base(sub)
  wbiKeys = MIXIN_ETAB.map((i) => raw[i]).join('').slice(0, 32)
  return wbiKeys
}

async function apiGet(pathname, params, referer) {
  const mixin = await getWbiKeys()
  // dm_* 为 B 站前端反爬指纹参数，占位值即可通过大部分风控
  const signed = {
    ...params,
    dm_img_list: '[]',
    dm_img_str: 'base64',
    dm_cover_img_str: 'base64',
    wts: Math.floor(Date.now() / 1000),
  }
  const query = Object.keys(signed)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(signed[k]).replace(/[!'()*]/g, ''))}`)
    .join('&')
  const w_rid = createHash('md5').update(query + mixin).digest('hex')
  const res = await fetch(`https://api.bilibili.com${pathname}?${query}&w_rid=${w_rid}`, {
    headers: {
      'User-Agent': UA,
      Referer: referer,
      Cookie: await getVisitorCookie(),
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  })
  const body = await res.json()
  if (body.code !== 0) {
    const e = new Error(`API code ${body.code}: ${body.message ?? ''}`)
    e.code = body.code
    throw e
  }
  return body.data
}

/** UP 主投稿列表，pubdate 倒序（需 WBI 签名） */
async function fetchUploaderPage(mid, pn) {
  return apiGet(
    '/x/space/wbi/arc/search',
    { mid: String(mid), order: 'pubdate', ps: 30, pn },
    `https://space.bilibili.com/${mid}/`
  )
}

// ---- 标题规范化与匹配 ----

/** 去掉 【...】 元信息块后保留正文 */
function stripTags(title) {
  return title.replace(/【[^】]*】/g, ' ')
}

/** 小写 + 去全部非字母数字（CJK 保留），用于子串匹配 */
function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function detectType(title) {
  const t = title.toLowerCase()
  if (/nc\s*op/.test(t)) return 'ncop'
  if (/nc\s*ed/.test(t)) return 'nced'
  if (/(^|[^a-z])cm([^a-z]|$)/.test(t)) return 'cm'
  if (/预告|予告|teaser/.test(t)) return 'teaser'
  if (/(^|[^a-z])op([^a-z]|$)/.test(t)) return 'ncop'
  if (/(^|[^a-z])ed([^a-z]|$)/.test(t)) return 'nced'
  if (/访谈|インタビュー|interview/.test(t)) return 'interview'
  if (/特番|特別番組|特别节目/.test(t)) return 'special'
  return 'pv'
}

function detectLang(title) {
  return /中字|中文|熟肉|官中/.test(title) ? 'zh' : null
}

function parseDuration(len) {
  if (!len) return null
  const parts = len.split(':').map(Number)
  if (parts.some(Number.isNaN)) return null
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

// ---- 主流程 ----

const prisma = new PrismaClient()

try {
  const startedAt = new Date()

  // 匹配索引：name / nameCn / 别名 → subjectId（规范化后 < 2 字符的丢弃，避免 "op" 之类误配）
  const subjects = await prisma.subject.findMany({
    select: { id: true, name: true, nameCn: true, aliases: { select: { alias: true } } },
  })
  const index = []
  for (const s of subjects) {
    const entries = [
      [s.name, s.name],
      [s.nameCn, s.nameCn],
      ...s.aliases.map((a) => [a.alias, a.alias]),
    ]
    for (const [text, key] of entries) {
      if (!text) continue
      const norm = normalize(text)
      if (norm.length < 2) continue
      index.push({ subjectId: s.id, norm, key })
    }
  }
  // 长名优先：避免「XX」先吃掉「XX 第2期」的匹配
  index.sort((a, b) => b.norm.length - a.norm.length)

  function matchSubject(title) {
    const normTitle = normalize(stripTags(title))
    if (!normTitle) return null
    for (const item of index) {
      if (normTitle.includes(item.norm)) {
        return {
          subjectId: item.subjectId,
          matchKey: item.key,
          matchScore: Math.min(Math.max(item.norm.length / normTitle.length, 0.1), 1).toFixed(3),
        }
      }
    }
    return null
  }

  const uploaders = await prisma.bilibiliUploader.findMany({
    where: ONLY_MID ? { mid: BigInt(ONLY_MID) } : { enabled: true },
    orderBy: { mid: 'asc' },
  })
  if (ONLY_MID && uploaders.length === 0) {
    console.error(`未找到 mid=${ONLY_MID} 的 UP 主`)
    process.exit(1)
  }
  console.log(`待抓取 ${uploaders.length} 个 UP 主${DRY_RUN ? '（dry-run，不落库）' : ''}`)

  for (const uploader of uploaders) {
    const uStart = new Date()
    const label = `${uploader.mid}${uploader.name ? ` ${uploader.name}` : ''}`
    console.log(`\n== ${label} ==`)

    let added = 0
    let dup = 0
    let unmatched = 0
    let scanned = 0
    let hitCursor = false
    let newest = null
    let author = null
    let error = null

    try {
      for (let pn = 1; pn <= MAX_PAGES; pn++) {
        const data = await fetchUploaderPage(uploader.mid, pn)
        const vlist = data?.list?.vlist ?? []
        if (vlist.length === 0) break

        if (pn === 1) {
          newest = { bvid: vlist[0].bvid, created: vlist[0].created }
          author = vlist[0].author ?? null
        }

        for (const v of vlist) {
          if (uploader.lastBvid && v.bvid === uploader.lastBvid) {
            hitCursor = true
            break
          }
          scanned++

          if (DRY_RUN) {
            const m = matchSubject(v.title)
            if (m) console.log(`  + ${v.bvid} ${v.title} → ${m.matchKey} (${m.matchScore})`)
            else unmatched++
            continue
          }

          const m = matchSubject(v.title)
          if (!m) {
            unmatched++
            continue
          }
          const exists = await prisma.pv.findFirst({
            where: { source: 'bilibili', videoId: v.bvid },
            select: { id: true },
          })
          if (exists) {
            dup++
            continue
          }
          try {
            await prisma.pv.create({
              data: {
                subjectId: m.subjectId,
                title: v.title.slice(0, 255),
                type: detectType(v.title),
                lang: detectLang(v.title),
                source: 'bilibili',
                videoId: v.bvid,
                url: `https://www.bilibili.com/video/${v.bvid}`,
                uploaderMid: uploader.mid,
                uploaderName: (author ?? uploader.name ?? '').slice(0, 128) || null,
                publishedAt: v.created ? new Date(v.created * 1000) : null,
                duration: parseDuration(v.length),
                matchedBy: 'auto',
                matchScore: m.matchScore,
                matchKey: m.matchKey.slice(0, 191),
              },
            })
            added++
          } catch (e) {
            if (e.code === 'P2002') dup++
            else throw e
          }
        }
        if (hitCursor) break
        if (pn < MAX_PAGES) await sleep(INTERVAL)
      }
    } catch (e) {
      error = e.message
      const hint =
        e.code === -404
          ? '（mid 不存在或空间不可见）'
          : e.code === -352 || e.code === -412
            ? '（风控拦截：游客无登录态被拦，需用 --cookie 或 BILI_COOKIE 提供账号 Cookie）'
            : ''
      console.error(`  抓取失败：${error}${hint}`)
    }

    const finishedAt = new Date()
    if (!DRY_RUN) {
      await prisma.$transaction([
        prisma.bilibiliUploader.update({
          where: { id: uploader.id },
          data: {
            lastBvid: newest?.bvid ?? uploader.lastBvid,
            lastPubdate: newest?.created ? new Date(newest.created * 1000) : uploader.lastPubdate,
            lastSyncedAt: finishedAt,
            ...(uploader.name == null && author ? { name: author.slice(0, 128) } : {}),
          },
        }),
        prisma.syncLog.create({
          data: {
            jobName: 'bilibili_pv',
            targetType: 'uploader',
            targetId: uploader.mid,
            status: error ? 'failed' : 'success',
            message: (error ?? `新增 ${added} · 重复 ${dup} · 未匹配 ${unmatched} · 扫描 ${scanned}`).slice(0, 255),
            startedAt: uStart,
            finishedAt,
          },
        }),
      ])
    }
    console.log(
      `  扫描 ${scanned} · 新增 ${added} · 重复 ${dup} · 未匹配 ${unmatched}${hitCursor ? ' · 已到游标' : ''}（${((finishedAt - uStart) / 1000).toFixed(1)}s）`
    )

    await sleep(INTERVAL)
  }

  console.log(`\n完成，耗时 ${((new Date() - startedAt) / 1000).toFixed(1)}s`)
} finally {
  await prisma.$disconnect()
}
