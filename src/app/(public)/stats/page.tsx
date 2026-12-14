import type { Metadata } from "next";
import { getStatsRows } from "@/lib/queries/public";
import { buildStatsData } from "@/lib/stats-clean";
import { StatsPanels } from "@/components/stats-panels";

// 动态渲染：统计页访问频率低，每请求现查库聚合（实测开销可忽略），
// 换取导入/发布后数据即时生效——容器内 Next 16 的 ISR 后台再生不生效（stale 后不再生）。
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "数据统计 – 雪狐黑板报" },
  description:
    "季度收录条目、内容标签趋势、形式分布与改编来源趋势的季度统计。",
  alternates: { canonical: "/stats" },
};

export default async function StatsPage() {
  const rows = await getStatsRows();
  // 清洗与聚合在展示层完成，不修改库内原始数据
  const data = buildStatsData(rows);

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <header className="border-b border-hairline pb-6">
        <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2.25rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          数据统计
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">
          基于站内 {rows.length} 条已发布条目的聚合结果，口径与清洗规则随数据同步更新。
        </p>
      </header>

      <div className="mt-8">
        <StatsPanels data={data} />
      </div>
    </div>
  );
}
