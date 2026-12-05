#!/usr/bin/env node
// Prisma schema ↔ 数据库结构一致性校验
// 解析 prisma/schema.prisma 中所有 model 的标量字段（含 @map 映射），
// 与 INFORMATION_SCHEMA 实际表列对比，双向报告差异。
//
// 用法：node scripts/check-db.mjs

import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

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
if (!process.env.DATABASE_URL) {
  console.error('缺少 DATABASE_URL')
  process.exit(1)
}

// ---- 解析 schema ----
const schemaText = readFileSync(join(ROOT, 'prisma/schema.prisma'), 'utf8')

// 去掉注释行，避免注释里的示例干扰
const clean = schemaText
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith('//'))
  .join('\n')

const enumNames = new Set()
for (const m of clean.matchAll(/^enum\s+(\w+)/gm)) enumNames.add(m[1])

const SCALARS = new Set([
  'Int', 'BigInt', 'Float', 'Decimal', 'String', 'Boolean', 'DateTime', 'Json', 'Bytes',
])

// model 块
const models = [] // { table, columns: Set<string> }
for (const m of clean.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
  const [, modelName, body] = m
  const tableMap = body.match(/@@map\("([^"]+)"\)/)
  const table = tableMap ? tableMap[1] : modelName
  const columns = new Set()
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('@') || t.startsWith('@@')) continue
    const fm = t.match(/^(\w+)\s+([\w\[\]?]+)/)
    if (!fm) continue
    const [, fieldName, rawType] = fm
    const baseType = rawType.replace(/[\[\]?]/g, '')
    // 关系字段：类型为其他 model（大写且既非标量也非枚举）→ 没有对应列
    if (!SCALARS.has(baseType) && !enumNames.has(baseType)) continue
    const colMap = t.match(/@map\("([^"]+)"\)/)
    columns.add(colMap ? colMap[1] : fieldName)
  }
  models.push({ table, columns })
}

// ---- 读取实际库 ----
const conn = await mysql.createConnection({ uri: process.env.DATABASE_URL })
const [rows] = await conn.query(
  `SELECT TABLE_NAME AS t, COLUMN_NAME AS c
     FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()`
)
await conn.end()

const db = new Map() // table -> Set<column>
for (const r of rows) {
  if (!db.has(r.t)) db.set(r.t, new Set())
  db.get(r.t).add(r.c)
}

// schema 表会包含 Prisma 迁移工具视图？本项目无；schema_migrations 由脚本管理，不在 schema 中
const EXCLUDE_DB_TABLES = new Set(['schema_migrations'])

let problems = 0
for (const { table, columns } of models) {
  const actual = db.get(table)
  if (!actual) {
    console.error(`✗ 缺少表：${table}`)
    problems++
    continue
  }
  for (const c of columns) {
    if (!actual.has(c)) {
      console.error(`✗ ${table}.${c} 在库中不存在`)
      problems++
    }
  }
  for (const c of actual) {
    if (!columns.has(c)) {
      console.error(`? ${table}.${c} 在库中存在但 schema 未定义`)
      problems++
    }
  }
}
for (const t of db.keys()) {
  if (!EXCLUDE_DB_TABLES.has(t) && !models.some((m) => m.table === t)) {
    console.error(`? 库中存在表 ${t} 但 schema 无对应 model`)
    problems++
  }
}

if (problems === 0) {
  console.log(`✓ 结构一致：schema ${models.length} 个 model 与库 ${db.size} 张表完全匹配`)
} else {
  console.error(`共 ${problems} 处差异`)
  process.exit(1)
}
