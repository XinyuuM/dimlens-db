// 每日放送校准：GET /calendar → 只更新 air_weekday（1=周一 … 7=周日，与 Bangumi weekday.id 对应）。
// 整个任务落一条 sync_log；原始响应写 raw_import。
export const name = 'calendar'
export const description = 'GET /calendar 校准在播条目的放送星期（只更新 air_weekday）'

const CALENDAR_URL = 'https://api.bgm.tv/calendar'

export async function run(ctx) {
  const { prisma, http, log } = ctx
  const sync = await log.begin({ jobName: name })

  try {
    const calendar = await http.getJson(CALENDAR_URL)
    await prisma.rawImport.create({
      data: { source: 'bangumi', externalId: null, payload: calendar },
    })

    // 展平 7 天 × 条目
    const items = []
    for (const day of calendar ?? []) {
      const weekday = day?.weekday?.id
      if (weekday == null) continue
      for (const item of day.items ?? []) {
        items.push({ bgmId: String(item.id), weekday })
      }
    }

    // 批量取映射与锁定字段，避免逐条查询
    const maps = await prisma.externalIdMap.findMany({
      where: {
        source: 'bangumi',
        entityType: 'subject',
        externalId: { in: items.map((i) => i.bgmId) },
      },
      select: { entityId: true, externalId: true },
    })
    const byBgmId = new Map(maps.map((m) => [m.externalId, m.entityId]))

    const overrides = await prisma.fieldOverride.findMany({
      where: {
        entityType: 'subject',
        entityId: { in: maps.map((m) => m.entityId) },
        fieldName: 'air_weekday',
        isLocked: true,
      },
      select: { entityId: true },
    })
    const locked = new Set(overrides.map((r) => r.entityId))

    let updated = 0
    let missing = 0
    let skipped = 0
    for (const item of items) {
      const subjectId = byBgmId.get(item.bgmId)
      if (subjectId == null) {
        missing++
        continue
      }
      if (locked.has(subjectId)) {
        skipped++
        continue
      }
      await prisma.subject.update({
        where: { id: subjectId },
        data: { airWeekday: item.weekday },
      })
      updated++
    }

    const summary = `校准 ${updated} 条，未收录 ${missing} 条，人工锁定跳过 ${skipped} 条`
    await sync.ok(summary)
    return { summary, failedCount: 0 }
  } catch (err) {
    await sync.fail(err.message)
    throw err
  }
}
