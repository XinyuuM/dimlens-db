// sync_log 助手：begin() 落一条 running 记录，返回的 ok()/fail() 必须二选一收尾。
// 结构（docs 3.3 sync_log 表）：job_name / target_type / target_id / status / message / started_at / finished_at

export function beginSync(prisma, { jobName, targetType, targetId, message }) {
  return prisma.syncLog
    .create({
      data: {
        jobName,
        targetType,
        targetId,
        status: 'running',
        message,
      },
    })
    .then((row) => {
      const id = row.id
      const finish = (status, msg) =>
        prisma.syncLog.update({
          where: { id },
          data: { status, message: msg, finishedAt: new Date() },
        })
      return {
        ok: (msg) => finish('success', msg),
        fail: (msg) => finish('failed', msg),
      }
    })
}
