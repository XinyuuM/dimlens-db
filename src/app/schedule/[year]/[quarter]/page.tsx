import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  QUARTER_BY_SLUG,
  QUARTER_NAME_CN,
  quarterToSlug,
  seasonPath,
  shiftSeason,
  type QuarterSlug,
} from "@/lib/format";
import { getSeasonBySlug, getSeasonSubjects, type SubjectCardData } from "@/lib/queries";

function DayColumn({
  title,
  count,
  subjects,
}: {
  title: string;
  count: number;
  subjects: SubjectCardData[];
}) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-3">
      <h2 className="mb-2 flex items-baseline justify-between text-sm font-bold text-neutral-900">
        {title}
        <span className="text-xs font-normal text-neutral-400">{count} 部</span>
      </h2>
      {subjects.length > 0 ? (
        <ul className="space-y-2.5">
          {subjects.map((s) => (
            <li key={s.id}>
              <Link href={`/anime/${s.id}`} className="group flex items-center gap-2">
                <div className="w-9 shrink-0 overflow-hidden rounded">
                  {s.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.coverUrl}
                      alt={s.name}
                      className="aspect-[2/3] w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex aspect-[2/3] w-full items-center justify-center bg-gradient-to-br from-sky-100 to-indigo-100 text-xs font-bold text-sky-400">
                      {(s.nameCn ?? s.name).slice(0, 1)}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-800 group-hover:text-sky-600">
                    {s.nameCn ?? s.name}
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {s.airTimeCn ?? s.date ?? "未定档"}
                    {s.ratingScore != null && ` · ★ ${s.ratingScore.toFixed(1)}`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-neutral-400">—</p>
      )}
    </section>
  );
}

function SeasonSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="h-40 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      ))}
    </div>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/schedule/[year]/[quarter]">): Promise<Metadata> {
  const { year, quarter } = await params;
  const y = Number(year);
  const q = QUARTER_BY_SLUG[quarter as QuarterSlug];
  if (!Number.isInteger(y) || !q) return { title: "季度排期" };
  const season = await getSeasonBySlug(y, q);
  return { title: season ? `${season.year} 年 ${QUARTER_NAME_CN[season.quarter]}季新番表` : "季度排期" };
}

async function SeasonContent({ year, quarter }: { year: string; quarter: string }) {
  const y = Number(year);
  const q = QUARTER_BY_SLUG[quarter as QuarterSlug];
  if (!Number.isInteger(y) || !q) notFound();

  const season = await getSeasonBySlug(y, q);
  if (!season) notFound();

  const subjects = await getSeasonSubjects(BigInt(season.id));

  // 按放送星期分组（1-7），未定档单独一组
  const byDay = new Map<number, SubjectCardData[]>();
  const unscheduled: SubjectCardData[] = [];
  for (const s of subjects) {
    if (s.airWeekday != null) {
      const list = byDay.get(s.airWeekday) ?? [];
      list.push(s);
      byDay.set(s.airWeekday, list);
    } else {
      unscheduled.push(s);
    }
  }

  const prev = shiftSeason(y, q, -1);
  const next = shiftSeason(y, q, 1);

  return (
    <div className="px-4 py-5">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-neutral-900">
          {season.year} 年 {QUARTER_NAME_CN[season.quarter]}季新番表
        </h1>
        <nav className="flex items-center gap-1 text-sm">
          <Link
            href={seasonPath(prev.year, prev.quarter)}
            className="rounded-full px-2.5 py-1 text-neutral-500 hover:bg-neutral-100"
          >
            ← 上一季
          </Link>
          <Link
            href={seasonPath(next.year, next.quarter)}
            className="rounded-full px-2.5 py-1 text-neutral-500 hover:bg-neutral-100"
          >
            下一季 →
          </Link>
        </nav>
      </header>
      <p className="mt-1 text-sm text-neutral-500">
        共 {subjects.length} 部 · 季度链接：/{season.year}/{quarterToSlug(season.quarter)}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const list = byDay.get(d) ?? [];
          const label = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][d - 1];
          return <DayColumn key={d} title={label} count={list.length} subjects={list} />;
        })}
        <DayColumn title="未定档" count={unscheduled.length} subjects={unscheduled} />
      </div>
    </div>
  );
}

export default function SeasonSchedulePage({
  params,
}: PageProps<"/schedule/[year]/[quarter]">) {
  return (
    <Suspense fallback={<SeasonSkeleton />}>
      <SeasonContentWithParams params={params} />
    </Suspense>
  );
}

async function SeasonContentWithParams({
  params,
}: {
  params: PageProps<"/schedule/[year]/[quarter]">["params"];
}) {
  const { year, quarter } = await params;
  return <SeasonContent year={year} quarter={quarter} />;
}
