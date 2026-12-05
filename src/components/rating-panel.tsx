import { formatCount } from "@/lib/format";

type Distribution = Record<string, number>;

const COLLECTION_LABELS: Array<[string, string]> = [
  ["wish", "想看"],
  ["doing", "在看"],
  ["collect", "看过"],
  ["on_hold", "搁置"],
  ["dropped", "抛弃"],
];

function parseCounts(json: unknown): Distribution {
  if (!json || typeof json !== "object") return {};
  const out: Distribution = {};
  for (const [k, v] of Object.entries(json as Record<string, unknown>)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

/**
 * 评分面板：左侧总分 / 排名 / 人数，右侧 10→1 分布条（hover 显示人数与占比），底部收藏概览。
 * 分布数据来自 Bangumi 同步的 rating_count JSON。
 */
export function RatingPanel({
  score,
  total,
  rank,
  count,
  collection,
}: {
  score: string | number | null;
  total: number;
  rank: number | null;
  count: unknown;
  collection: unknown;
}) {
  const dist = parseCounts(count);
  const distTotal = Object.values(dist).reduce((a, b) => a + b, 0);
  const n = Number(score);
  const hasScore = Number.isFinite(n) && n > 0;
  const coll = parseCounts(collection);

  return (
    <section className="rounded-xl border border-hairline bg-surface-secondary p-6 max-md:p-4">
      <div className="flex flex-col gap-6 sm:flex-row sm:gap-8">
        {/* 总分块 */}
        <div className="flex shrink-0 flex-row items-center gap-4 sm:w-36 sm:flex-col sm:items-start sm:gap-1">
          <p className="text-[44px] leading-none font-medium tracking-[-0.02em] text-text-emphasis">
            {hasScore ? n.toFixed(1) : "—"}
          </p>
          <div className="text-sm text-text-tertiary">
            <p>Bangumi 评分</p>
            <p className="mt-0.5">
              {rank ? `排名 #${rank} · ` : ""}
              {formatCount(distTotal)} 人评分
            </p>
          </div>
        </div>

        {/* 分布条 */}
        <div className="min-w-0 flex-1 space-y-1">
          {hasScore && distTotal > 0 ? (
            Array.from({ length: 10 }, (_, i) => 10 - i).map((star) => {
              const v = dist[String(star)] ?? 0;
              const pct = (v / distTotal) * 100;
              return (
                <div key={star} className="group/bar flex items-center gap-2">
                  <span className="w-4 shrink-0 text-end text-xs text-text-tertiary tabular-nums">
                    {star}
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-tertiary">
                    <div
                      className="h-full rounded-full bg-primary-60 transition-colors duration-short ease-curve-a group-hover/bar:bg-primary-100 motion-reduce:transition-none"
                      style={{ width: `${Math.max(pct, 1.5)}%` }}
                    />
                  </div>
                  {/* hover 提示：人数与占比 */}
                  <span className="pointer-events-none relative w-14 text-xs text-text-tertiary opacity-0 transition-opacity duration-short ease-curve-a group-hover/bar:opacity-100 motion-reduce:transition-none">
                    <span className="absolute end-0 -top-4 rounded-md border border-hairline-subtle bg-surface px-1.5 py-0.5 shadow-card whitespace-nowrap">
                      {formatCount(v)} · {pct.toFixed(1)}%
                    </span>
                  </span>
                </div>
              );
            })
          ) : (
            <p className="py-2 text-sm text-text-tertiary">暂无评分</p>
          )}
        </div>
      </div>

      {/* 收藏概览 */}
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-hairline pt-4">
        {COLLECTION_LABELS.map(([key, label]) => (
          <span key={key} className="text-xs text-text-tertiary">
            {label} <span className="text-text-secondary tabular-nums">{formatCount(coll[key] ?? 0)}</span>
          </span>
        ))}
        {total > 0 && (
          <span className="text-xs text-text-tertiary">
            评分总分 <span className="text-text-secondary tabular-nums">{formatCount(total)}</span>
          </span>
        )}
      </div>
    </section>
  );
}
