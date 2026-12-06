import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSeasonSchedule, isPlausibleQuarterYear, listSeasonOptions, parseQuarterParams } from "@/lib/queries/public";
import { SeasonPicker } from "@/components/season-picker";
import { SortSelect } from "@/components/sort-select";
import { SubjectCard } from "@/components/subject-card";
import { TodayCard } from "@/components/today-card";
import { CoverImage } from "@/components/cover-image";
import { EmptyState, PageHeader } from "@/components/ui";
import {
  WEEKDAY_CN,
  airTimeToBeijingMinutes,
  beijingNow,
  formatAirMeta,
  formatDateCn,
  formatAirTimeBJ,
  quarterWord,
  quarterToSlug,
} from "@/lib/format";

// 视图/排序为 URL 状态（?view/?sort），页面必须读取 searchParams → 动态 SSR（§6 缓存策略偏差项）
export const dynamic = "force-dynamic";

const VIEWS = [
  { key: "week", label: "周历" },
  { key: "list", label: "列表" },
  { key: "calendar", label: "日历" },
] as const;

type Props = {
  params: Promise<{ year: string; quarter: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function str(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" ? v : undefined;
}

/** 展示排序键：按北京时间分钟（深夜番 JST 00–01 点跨回前一日 23 点段，沉到列尾），null 沉底 */
function timeKey(d: { airTime: Date | null }): number {
  return airTimeToBeijingMinutes(d.airTime) ?? Number.POSITIVE_INFINITY;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year, quarter } = await params;
  const q = parseQuarterParams(year, quarter);
  if (!q) return {};
  return {
    title: `${q.year} ${quarterWord(q.quarter)}新番排期`,
    alternates: { canonical: `/schedule/${q.year}/${quarterToSlug(q.quarter)}` },
  };
}

export default async function SeasonSchedulePage({ params, searchParams }: Props) {
  const { year, quarter } = await params;
  const q = parseQuarterParams(year, quarter);
  if (!q) notFound();

  const sp = await searchParams;
  const view = ["week", "list", "calendar"].includes(str(sp.view) ?? "") ? (str(sp.view) as string) : "week";
  const sort = ["weekday", "date", "score"].includes(str(sp.sort) ?? "") ? (str(sp.sort) as string) : "weekday";

  const data = await getSeasonSchedule(q.year, q.quarter);
  if (!data) notFound();
  const { subjects } = data;
  const seasonOptions = await listSeasonOptions();

  const bj = beijingNow();
  const today = new Date(Date.UTC(bj.year, bj.month - 1, bj.day));

  // 未定档（无星期列可归的条目）单独折叠
  const scheduled = subjects.filter((s) => s.airWeekday != null);
  const untimed = subjects.filter((s) => s.airWeekday == null);

  // 视图链接构造：保留 sort；必须给绝对路径（href="" 会带上当前 query，导致无法从 list/calendar 切回周历）
  const viewHref = (v: string) => {
    const p = new URLSearchParams();
    if (v !== "week") p.set("view", v);
    if (sort !== "weekday") p.set("sort", sort);
    const qs = p.toString();
    return `/schedule/${year}/${quarter}${qs ? `?${qs}` : ""}`;
  };

  // list 视图排序
  const sorted =
    sort === "score"
      ? [...subjects].sort(
          (a, b) => Number(b.ratingScore ?? -1) - Number(a.ratingScore ?? -1),
        )
      : sort === "date"
        ? [...subjects].sort(
            (a, b) =>
              (a.date?.getTime() ?? Number.MAX_SAFE_INTEGER) -
              (b.date?.getTime() ?? Number.MAX_SAFE_INTEGER),
          )
        : [...subjects].sort(
            (a, b) =>
              (a.airWeekday ?? 99) - (b.airWeekday ?? 99) || timeKey(a) - timeKey(b),
          );

  // calendar 视图：今天起未来 7 天
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * 86400000));
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);

  // 相邻季导航（空态引导）
  const prevQ = q.quarter === 1 ? { year: q.year - 1, quarter: 4 } : { year: q.year, quarter: q.quarter - 1 };
  const inRange = isPlausibleQuarterYear;

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <PageHeader
        title={`${q.year} ${quarterWord(q.quarter)}新番`}
        caption={`共 ${subjects.length} 部 · 时间均为北京时间`}
      >
        <SeasonPicker year={q.year} quarter={q.quarter} options={seasonOptions} />
      </PageHeader>

      {/* 视图切换 + 排序 */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1" role="tablist" aria-label="视图切换">
          {VIEWS.map((v) => {
            const active = v.key === view;
            return (
              <Link
                key={v.key}
                href={viewHref(v.key)}
                role="tab"
                aria-selected={active}
                scroll={false}
                className={`h-8 rounded-full px-3.5 text-sm leading-8 transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
                  active
                    ? "bg-primary-100 font-medium text-secondary-100"
                    : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
                }`}
              >
                {v.label}
              </Link>
            );
          })}
        </div>
        {view === "list" && <SortSelect value={sort} />}
      </div>

      {subjects.length === 0 ? (
        <EmptyState
          title={`${q.year} 年第 ${q.quarter} 季暂无数据`}
          action={
            inRange(prevQ.year)
              ? { href: `/schedule/${prevQ.year}/${quarterToSlug(prevQ.quarter)}`, label: `← ${prevQ.year} ${quarterWord(prevQ.quarter)}` }
              : undefined
          }
        />
      ) : view === "week" ? (
        <WeekView scheduled={scheduled} today={bj.weekday} />
      ) : view === "calendar" ? (
        <CalendarView days={days} dayKey={dayKey} subjects={subjects} />
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {sorted.map((s, i) => (
            <SubjectCard
              key={s.id}
              subject={s}
              franchise={s.franchiseMembers[0]}
              priority={i < 5}
              metaLine={formatAirMeta(s)}
            />
          ))}
        </div>
      )}

      {/* 未定档折叠 */}
      {untimed.length > 0 && (
        <details className="mt-10">
          <summary className="cursor-pointer text-sm text-text-secondary select-none hover:text-text-emphasis">
            未定档（{untimed.length}）
          </summary>
          <div className="mt-4 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {untimed.map((s) => (
              <SubjectCard key={s.id} subject={s} franchise={s.franchiseMembers[0]} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

// ---------- 周历视图 ----------

type WeekSubject = {
  id: bigint;
  slug: string;
  name: string;
  nameCn: string | null;
  coverUrl: string | null;
  airTime: Date | null;
  airWeekday: number | null;
  ratingScore: unknown;
};

function WeekView({
  scheduled,
  today,
}: {
  scheduled: Array<
    WeekSubject & { franchiseMembers: Array<{ seasonNo: number | null; partNo: number }> }
  >;
  today: number;
}) {
  const byDay = (w: number) =>
    scheduled.filter((s) => s.airWeekday === w).sort((a, b) => timeKey(a) - timeKey(b));

  return (
    <>
      {/* 窄屏：按日折叠列表 */}
      <div className="flex flex-col gap-6 md:hidden">
        {[1, 2, 3, 4, 5, 6, 7].map((w) => {
          const items = byDay(w);
          if (items.length === 0) return null;
          return (
            <section key={w}>
              <p
                className={`mb-2 text-xs font-medium ${w === today ? "text-text-emphasis" : "text-text-tertiary"}`}
              >
                {WEEKDAY_CN[w]}
                {w === today && " · 今日"}
              </p>
              <div className="flex flex-col gap-2">
                {items.map((s) => (
                  <TodayCard key={s.id} subject={s} />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* 桌面：七列 WeekGrid */}
      <div className="hidden gap-2 md:grid md:grid-cols-7">
        {[1, 2, 3, 4, 5, 6, 7].map((w) => {
          const items = byDay(w);
          const isToday = w === today;
          return (
            <section key={w} className="min-w-0">
              <p
                className={`mb-2 rounded-md px-2 py-1.5 text-center text-xs font-medium ${
                  isToday ? "bg-primary-2 text-text-emphasis" : "text-text-tertiary"
                }`}
              >
                {WEEKDAY_CN[w]}
                {isToday && <span className="ms-1">· 今日</span>}
              </p>
              <div className="flex flex-col gap-2">
                {items.map((s) => (
                  <WeekCellCard key={s.id} subject={s} />
                ))}
                {items.length === 0 && (
                  <p className="px-1 py-2 text-center text-xs text-text-tertiary">—</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function WeekCellCard({ subject }: { subject: WeekSubject }) {
  const time = formatAirTimeBJ(subject.airTime);
  return (
    <Link
      href={`/anime/${subject.slug}`}
      className="group flex gap-2 rounded-md p-1.5 transition-colors duration-short ease-curve-a hover:bg-primary-2 motion-reduce:transition-none"
    >
      <div className="relative aspect-2/3 w-16 shrink-0 overflow-hidden rounded border border-hairline bg-surface-tertiary">
        <CoverImage
          src={subject.coverUrl}
          alt={subject.nameCn || subject.name}
          sizes="64px"
        />
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="line-clamp-2 text-xs leading-snug text-text-emphasis">
          {subject.nameCn || subject.name}
        </p>
        <p className="mt-1 text-xs tabular-nums text-text-tertiary">{time ?? "时间未定"}</p>
      </div>
    </Link>
  );
}

// ---------- 日历视图（未来 7 天） ----------

function CalendarView({
  days,
  dayKey,
  subjects,
}: {
  days: Date[];
  dayKey: (d: Date) => string;
  subjects: Array<{
    id: bigint;
    slug: string;
    name: string;
    nameCn: string | null;
    coverUrl: string | null;
    airTime: Date | null;
    airWeekday: number | null;
    ratingScore: unknown;
    nsfw: boolean;
    medium: string;
    date: Date | null;
    franchiseMembers: Array<{ seasonNo: number | null; partNo: number }>;
  }>;
}) {
  return (
    <div className="flex flex-col gap-8">
      {days.map((d, i) => {
        const key = dayKey(d);
        const items = subjects
          .filter((s) => s.date && dayKey(s.date) === key)
          .sort((a, b) => timeKey(a) - timeKey(b));
        return (
          <section key={key}>
            <p className="mb-3 text-xs text-text-tertiary">
              {formatDateCn(d)}
              {i === 0 && " · 今天"}
            </p>
            {items.length === 0 ? (
              <p className="text-sm text-text-tertiary">无放送条目</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {items.map((s) => (
                  <TodayCard key={s.id} subject={s} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
