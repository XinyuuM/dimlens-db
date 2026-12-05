import Link from "next/link";
import type { Metadata } from "next";
import { getTodaySubjects } from "@/lib/queries/public";
import { TodayCard } from "@/components/today-card";
import { EmptyState } from "@/components/ui";
import { quarterToSlug } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "今日放送",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const { season, isFallback, subjects } = await getTodaySubjects();
  const bjDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(new Date());
  const seasonHref = `/schedule/${season.year}/${quarterToSlug(season.quarter)}`;

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <div className="mb-6">
        <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          今日放送
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">{bjDate} · 按北京时间排序</p>
      </div>

      {isFallback && (
        <div className="mb-6 rounded-md bg-primary-2 px-4 py-3 text-sm text-text-secondary">
          当前季度暂无数据，以下为 {season.year} 年第 {season.quarter} 季的放送信息。
        </div>
      )}

      {subjects.length === 0 ? (
        <EmptyState
          title="今天没有检索到放送条目"
          hint="也许今天恰好没有更新，或数据仍在整理中。"
          action={{ href: seasonHref, label: `查看 ${season.year} 第 ${season.quarter} 季排期` }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {subjects.map((s, i) => (
              <TodayCard key={s.id} subject={s} priority={i < 4} />
            ))}
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <p className="text-sm text-text-tertiary">
              共 {subjects.length} 部今日更新 · 时间为北京时间
            </p>
            <Link
              href={seasonHref}
              className="rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
            >
              查看完整周历 →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
