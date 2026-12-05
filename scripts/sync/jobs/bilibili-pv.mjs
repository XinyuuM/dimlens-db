// B 站 PV 候选抓取（占位任务）。
// 完整实现（M2）：后台配置 UP 主 mid → 抓取公开投稿（分页 + ≥1s 限速）→ 标题归一化
// → 与条目名/别名匹配打分 → 超阈值写 pv(status=candidate) → 后台人工确认。
export const name = 'bilibili-pv'
export const description = '抓取指定 UP 主公开投稿并匹配生成 PV 候选（占位，M2 实现）'

export async function run() {
  throw new Error('骨架占位：bilibili-pv 依赖后台 UP 主 mid 配置与标题匹配逻辑，将在 M2 实现')
}
