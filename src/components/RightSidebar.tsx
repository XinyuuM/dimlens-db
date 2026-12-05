import Link from "next/link";
import { getSeasonRef, getSeasonStats, getTopTags } from "@/lib/queries";

/** 右侧栏骨架占位（静态、确定性，用作预渲染 shell 的 Suspense fallback） */
export function SidebarFallback() {
  return (
    <aside
      aria-hidden="true"
      className="sticky top-0 hidden h-screen w-80 shrink-0 space-y-5 overflow-y-auto p-6 xl:block"
    >
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      ))}
    </aside>
  );
}

/** 右侧辅助栏（xl 以上显示）：本季概览 / 热门标签 / 数据来源 */
export async function RightSidebar() {
  const ref = await getSeasonRef().catch(() => null);
  const [stats, tags] = ref
    ? await Promise.all([
        getSeasonStats(BigInt(ref.season.id)).catch(() => null),
        getTopTags().catch(() => [] as { name: string; count: number }[]),
      ])
    : [null, []];

  return (
    <aside className="sticky top-0 hidden h-screen w-80 shrink-0 space-y-5 overflow-y-auto p-6 xl:block">
      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold text-neutral-900">本季概览</h2>
        {ref ? (
          <>
            <Link
              href={`/schedule/${ref.season.year}/${
                ["winter", "spring", "summer", "fall"][ref.season.quarter - 1]
              }`}
              className="text-base font-bold text-sky-600 hover:underline"
            >
              {ref.season.label}季新番
            </Link>
            {stats && (
              <dl className="mt-3 space-y-1 text-sm text-neutral-600">
                <div className="flex justify-between">
                  <dt>收录条目</dt>
                  <dd className="font-medium text-neutral-900">{stats.count}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>平均评分</dt>
                  <dd className="font-medium text-neutral-900">
                    {stats.avgScore == null ? "—" : stats.avgScore.toFixed(1)}
                  </dd>
                </div>
              </dl>
            )}
          </>
        ) : (
          <p className="text-sm text-neutral-500">暂无季度数据</p>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold text-neutral-900">热门标签</h2>
        {tags.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <li
                key={t.name}
                className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-600"
              >
                {t.name}
                <span className="ml-1 text-neutral-400">{t.count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">暂无热门标签</p>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold text-neutral-900">关于</h2>
        <p className="text-xs leading-5 text-neutral-500">
          DimLens 聚合番剧排期、评分与 PV，数据来源{" "}
          <a
            href="https://bgm.tv"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-600 hover:underline"
          >
            Bangumi
          </a>
          ，仅作外链播放与资料展示。
        </p>
      </section>
    </aside>
  );
}
