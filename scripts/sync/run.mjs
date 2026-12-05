#!/usr/bin/env node
// DimLens 同步脚本骨架（独立进程运行，Web 代码不包含第三方请求逻辑）
// 规范（docs/功能实现稿.md 5.5 / 5.6）：
//   - 串行限速，请求间隔 ≥ 1 秒；超时 5s；失败指数退避最多 3 次，404 与其他 4xx 不重试；
//   - Bangumi 请求带自定义 User-Agent：DimLens/0.1 (contact@example.com)；
//   - 第三方响应先写 raw_import，再归一化入库；
//   - 全程记录 sync_log，失败不影响已有数据。
//
// 用法：
//   node scripts/sync/run.mjs                       # 列出全部任务
//   node scripts/sync/run.mjs <job> [--target id] [--limit n]
//   node scripts/sync/run.mjs logs [--job name] [-n 10]   # 查看最近同步日志
//
// 代理（Bangumi 直连不可达时）：Node 24+ 的 fetch 走环境变量代理，运行前设置：
//   $env:HTTPS_PROXY='http://127.0.0.1:7897'   # 本机系统代理地址
//   $env:NODE_USE_ENV_PROXY='1'
//   （可选）$env:HTTP_TIMEOUT_MS='10000'       # 代理链路较慢时可放宽 5s 超时

import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createDb } from './lib/db.mjs'
import { createHttp } from './lib/http.mjs'
import { beginSync } from './lib/log.mjs'
import * as bangumiRating from './jobs/bangumi-rating.mjs'
import * as calendar from './jobs/calendar.mjs'
import * as bilibiliPv from './jobs/bilibili-pv.mjs'

// ---- 加载 .env / .env.local（不覆盖已有环境变量） ----
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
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

const JOBS = {
  [bangumiRating.name]: bangumiRating,
  [calendar.name]: calendar,
  [bilibiliPv.name]: bilibiliPv,
}

// ---- 解析参数 ----
const argv = process.argv.slice(2)
const jobName = argv[0]

if (!jobName || jobName === 'list') {
  console.log('DimLens 同步任务：')
  for (const j of Object.values(JOBS)) {
    console.log(`  ${j.name.padEnd(16)} ${j.description}`)
  }
  console.log('\n用法：node scripts/sync/run.mjs <job> [--target <subjectId>] [--limit <n>]')
  console.log('      node scripts/sync/run.mjs logs [--job <name>] [-n <行数>]')
  process.exit(0)
}

if (jobName === 'logs') {
  await printLogs(argv.slice(1))
  process.exit(0)
}

const job = JOBS[jobName]
if (!job) {
  console.error(`未知任务：${jobName}（不带参数运行可查看任务列表）`)
  process.exit(1)
}

// 代理提示：设置了代理地址但未开 NODE_USE_ENV_PROXY 时，fetch 实际不会走代理
if (
  !process.env.NODE_USE_ENV_PROXY &&
  (process.env.HTTPS_PROXY || process.env.HTTP_PROXY)
) {
  console.error('提示：已设置 HTTPS_PROXY/HTTP_PROXY，请同时设置 NODE_USE_ENV_PROXY=1，否则请求不会走代理。')
}

const flags = {}
for (let i = 1; i < argv.length; i++) {
  if (argv[i] === '--target') flags.target = argv[++i]
  else if (argv[i] === '--limit') flags.limit = Number(argv[++i])
  else {
    console.error(`未知参数：${argv[i]}`)
    process.exit(1)
  }
}

// ---- 执行任务 ----
const prisma = createDb()
const ctx = {
  prisma,
  http: createHttp(),
  log: { begin: (o) => beginSync(prisma, o) },
  args: flags,
}
const startedAt = Date.now()

try {
  const result = await job.run(ctx)
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(`[${jobName}] ${result.summary}（耗时 ${seconds}s）`)
  if (result.failedCount > 0) process.exitCode = 1
} catch (err) {
  console.error(`[${jobName}] 失败：${err.message}`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}

// ---- logs 子命令：打印最近 sync_log ----
async function printLogs(argv) {
  let job = null
  let take = 10
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--job') job = argv[++i]
    else if (argv[i] === '-n') take = Number(argv[++i]) || 10
  }
  const prisma = createDb()
  try {
    const rows = await prisma.syncLog.findMany({
      where: job ? { jobName: job } : undefined,
      orderBy: { startedAt: 'desc' },
      take,
    })
    if (rows.length === 0) {
      console.log('暂无同步日志。')
      return
    }
    for (const r of rows) {
      const time = r.startedAt.toISOString().replace('T', ' ').slice(0, 19)
      const target = r.targetType ? `${r.targetType}#${r.targetId}` : '-'
      console.log(
        `${time}  ${r.jobName.padEnd(16)} ${r.status.padEnd(8)} ${target}  ${r.message ?? ''}`,
      )
    }
  } finally {
    await prisma.$disconnect()
  }
}
