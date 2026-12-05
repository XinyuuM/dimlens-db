#!/usr/bin/env node
// DimLens SQL 迁移执行器
// 设计：db/migrations/*.sql 与 db/seeds/*.sql 按文件名顺序执行，
// 已应用记录写入 schema_migrations 表；FULLTEXT 等索引只存在于 SQL 文件中。
//
// 用法：
//   node scripts/migrate.mjs                 # 应用所有待执行的迁移与种子
//   node scripts/migrate.mjs --status        # 查看已应用 / 待执行
//   node scripts/migrate.mjs --mark-applied migrations/001_init.sql
//   node scripts/migrate.mjs --mark-applied all

import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---- 加载 .env / .env.local（不覆盖已有环境变量） ----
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

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('缺少 DATABASE_URL，请在 .env 或 .env.local 中配置')
  process.exit(1)
}

// ---- 收集 SQL 文件：先 migrations 后 seeds，各自按文件名排序 ----
function listSql(dir, prefix) {
  const p = join(ROOT, 'db', dir)
  if (!existsSync(p)) return []
  return readdirSync(p)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ name: `${prefix}/${f}`, path: join(p, f) }))
}
const FILES = [...listSql('migrations', 'migrations'), ...listSql('seeds', 'seeds')]

const TRACKING_DDL = `CREATE TABLE IF NOT EXISTS schema_migrations (
  name VARCHAR(191) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`

const args = process.argv.slice(2)
const mode = args[0] === '--status' || args[0] === '--mark-applied' ? args[0] : (args[0] ? null : 'run')
if (mode === null) {
  console.error('未知参数：', args.join(' '))
  process.exit(1)
}

const conn = await mysql.createConnection({
  uri: DATABASE_URL,
  multipleStatements: true,
})

try {
  await conn.query(TRACKING_DDL)
  const [rows] = await conn.query('SELECT name FROM schema_migrations')
  const applied = new Set(rows.map((r) => r.name))
  const pending = FILES.filter((f) => !applied.has(f.name))

  if (mode === '--status') {
    console.log(`SQL 文件共 ${FILES.length} 个，已应用 ${applied.size}，待执行 ${pending.length}`)
    for (const f of FILES) console.log(`${applied.has(f.name) ? '✓' : '·'} ${f.name}`)
    process.exit(0)
  }

  if (mode === '--mark-applied') {
    const target = args[1]
    if (!target) {
      console.error('用法：--mark-applied <migrations/001_init.sql | all>')
      process.exit(1)
    }
    const targets = target === 'all' ? pending : pending.filter((f) => f.name === target || f.name.endsWith(target))
    if (targets.length === 0) {
      console.error('没有可标记的文件（可能已标记或名称不存在）')
      process.exit(1)
    }
    for (const f of targets) {
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f.name])
      console.log(`已标记（未执行）：${f.name}`)
    }
    process.exit(0)
  }

  // mode === run
  if (pending.length === 0) {
    console.log('没有待执行的 SQL 文件，数据库已是最新。')
    process.exit(0)
  }
  for (const f of pending) {
    const sql = readFileSync(f.path, 'utf8')
    process.stdout.write(`执行 ${f.name} ... `)
    try {
      await conn.query(sql)
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f.name])
      console.log('完成')
    } catch (err) {
      console.error('失败！')
      console.error(`  ${err.message}`)
      console.error(`  注意：多语句文件可能已部分应用。修复后可用 --mark-applied ${f.name} 跳过重放。`)
      process.exit(1)
    }
  }
  console.log(`全部完成：本次应用 ${pending.length} 个文件。`)
} finally {
  await conn.end()
}
