import Link from "next/link";
import type { Metadata } from "next";
import { getLatestAnnouncements, getTodaySubjects } from "@/lib/queries/public";
import { TodayCard } from "@/components/today-card";
import { EmptyState } from "@/components/ui";
import { formatDateCn, quarterToSlug } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "今日放送",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const [{ season, isFallback, subjects }, notices] = await Promise.all([
    getTodaySubjects(),
    getLatestAnnouncements(3),
  ]);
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

      {notices.length > 0 && (
        <section aria-label="最新公告" className="mt-12">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-medium text-text-emphasis">公告</h2>
            <Link
              href="/announcements"
              className="text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
            >
              全部公告 →
            </Link>
          </div>
          <ul className="mt-4 flex flex-col">
            {notices.map((a) => (
              <li key={a.id} className="border-b border-hairline py-3 first:pt-0 last:border-b-0">
                <Link
                  href={`/announcements/${a.slug}`}
                  className="group flex items-baseline gap-3"
                >
                  <span className="shrink-0 text-xs text-text-tertiary">
                    {formatDateCn(a.publishedAt)}
                  </span>
                  <span className="min-w-0 truncate text-sm text-text-secondary transition-colors duration-short ease-curve-a group-hover:text-text-emphasis motion-reduce:transition-none">
                    {a.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
