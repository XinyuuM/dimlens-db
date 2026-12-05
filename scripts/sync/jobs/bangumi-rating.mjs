// M1 验收项：脚本可补全评分，Web 不发起抓取。
// 数据流：external_id_map(bangumi subject) → GET /v0/subjects/{id} → raw_import 快照
//        → 跳过 field_override 锁定字段 → 更新 subject.rating_* / collection / synced_at
//        → 追加 rating_snapshot（评分历史）
import { Prisma } from '@prisma/client'

export const name = 'bangumi-rating'
export const description =
  '按 Bangumi 条目详情补全评分与收藏数（写 raw_import + rating_snapshot）'

const API_BASE = 'https://api.bgm.tv'

export async function run(ctx) {
  const { prisma, http, log, args } = ctx

  // ---- 选定目标条目 ----
  let targets
  if (args.target) {
    const m = await prisma.externalIdMap.findFirst({
      where: {
        source: 'bangumi',
        entityType: 'subject',
        entityId: BigInt(args.target),
      },
      select: { entityId: true, externalId: true },
    })
    if (!m) {
      return {
        summary: `条目 ${args.target} 没有 bangumi 外部 ID 映射，未同步`,
        failedCount: 1,
      }
    }
    targets = [m]
  } else {
    targets = await prisma.externalIdMap.findMany({
      where: { source: 'bangumi', entityType: 'subject' },
      select: { entityId: true, externalId: true },
      orderBy: { entityId: 'asc' },
      ...(args.limit ? { take: args.limit } : {}),
    })
  }
  if (targets.length === 0) {
    return {
      summary:
        '没有可同步的条目（external_id_map 中无 bangumi subject 映射；导入收集表并匹配后生成映射）',
      failedCount: 0,
    }
  }

  // ---- 逐条同步（串行，由 http 队列限速） ----
  let okCount = 0
  let failedCount = 0
  for (const t of targets) {
    const sync = await log.begin({
      jobName: name,
      targetType: 'subject',
      targetId: t.entityId,
    })
    try {
      const detail = await http.getJson(`${API_BASE}/v0/subjects/${t.externalId}`)

      // 第三方响应先写 raw_import，再归一化
      await prisma.rawImport.create({
        data: { source: 'bangumi', externalId: String(t.externalId), payload: detail },
      })

      // 人工锁定的评分字段不覆盖（人工优先）
      const overrides = await prisma.fieldOverride.findMany({
        where: { entityType: 'subject', entityId: t.entityId, isLocked: true },
        select: { fieldName: true },
      })
      const locked = new Set(overrides.map((r) => r.fieldName))

      const rating = detail.rating ?? {}
      const collection = detail.collection ?? {}
      const data = {}
      if (!locked.has('rating_score') && rating.score != null) data.ratingScore = rating.score
      if (!locked.has('rating_total') && rating.total != null) data.ratingTotal = rating.total
      if (!locked.has('rating_rank') && rating.rank != null) data.ratingRank = rating.rank
      if (!locked.has('rating_count') && rating.count != null) data.ratingCount = rating.count
      if (!locked.has('collection') && Object.keys(collection).length > 0) {
        data.collection = collection
      }
      data.syncedAt = new Date()

      await prisma.subject.update({ where: { id: t.entityId }, data })
      await prisma.ratingSnapshot.create({
        data: {
          subjectId: t.entityId,
          score: rating.score ?? null,
          total: rating.total ?? 0,
          count: rating.count ?? Prisma.DbNull,
        },
      })

      await sync.ok(`评分 ${rating.score ?? '—'}（${rating.total ?? 0} 人）`)
      okCount++
    } catch (err) {
      await sync.fail(err.message)
      failedCount++
    }
  }

  return {
    summary: `共 ${targets.length} 条，成功 ${okCount}，失败 ${failedCount}`,
    okCount,
    failedCount,
  }
}
