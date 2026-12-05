import { Suspense } from "react";
import Link from "next/link";
import { todayWeekday, WEEKDAY_CN } from "@/lib/format";
import {
  getSeasonRef,
  getSeasonSubjects,
  getRecentSubjects,
  getTodayOnAir,
  type SubjectCardData,
} from "@/lib/queries";
import SubjectCard from "@/components/SubjectCard";

const TABS = [
  { key: "today", label: "今日放送", href: "/" },
  { key: "season", label: "本季新番", href: "/?tab=season" },
  { key: "recent", label: "最近导入", href: "/?tab=recent" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
      {children}
    </div>
  );
}

/** 静态 shell：Tab 骨架（确定性，可预渲染） */
function HomeSkeleton() {
  return (
    <div className="px-4 py-5">
      <div className="h-7 w-32 animate-pulse rounded bg-neutral-200" />
      <nav className="my-4 flex gap-2 border-b border-neutral-200 pb-px">
        {TABS.map((t) => (
          <span key={t.key} className="rounded-t-lg px-3.5 py-2 text-sm text-neutral-400">
            {t.label}
          </span>
        ))}
      </nav>
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl border border-neutral-200 bg-white" />
        ))}
      </div>
    </div>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const tabParam = typeof sp.tab === "string" ? sp.tab : undefined;
  const active: TabKey =
    tabParam === "season" || tabParam === "recent" ? tabParam : "today";

  const ref = await getSeasonRef();

  let items: SubjectCardData[] = [];
  let heading: React.ReactNode = null;
  let fallbackNote = false;

  if (ref) {
    const seasonId = BigInt(ref.season.id);
    fallbackNote = !ref.isCurrent;
    if (active === "today") {
      const weekday = todayWeekday();
      const now = new Date();
      heading = (
        <>
          <h1 className="text-xl font-extrabold text-neutral-900">今日放送</h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            {now.getMonth() + 1}月{now.getDate()}日 · {WEEKDAY_CN[weekday - 1]}
            {fallbackNote && ` · 数据季度：${ref.season.label}`}
          </p>
        </>
      );
      items = await getTodayOnAir(weekday, seasonId);
    } else if (active === "season") {
      heading = (
        <>
          <h1 className="text-xl font-extrabold text-neutral-900">
            {ref.season.label}季新番
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">按评分排序</p>
        </>
      );
      items = await getSeasonSubjects(seasonId);
    } else {
      heading = (
        <>
          <h1 className="text-xl font-extrabold text-neutral-900">最近导入</h1>
          <p className="mt-0.5 text-sm text-neutral-500">按更新时间排序</p>
        </>
      );
      items = await getRecentSubjects();
    }
  }

  return (
    <div className="px-4 py-5">
      <header>
        {heading ?? (
          <>
            <h1 className="text-xl font-extrabold text-neutral-900">DimLens</h1>
            <p className="mt-0.5 text-sm text-neutral-500">
              暂无季度数据，请先在后台导入季度收集表
            </p>
          </>
        )}
      </header>

      {fallbackNote && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          当前季度暂无数据，已回退到 {ref?.season.label}，数据可能不是最新。
        </p>
      )}

      <nav className="my-4 flex gap-2 border-b border-neutral-200 pb-px">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`rounded-t-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              active === t.key
                ? "border-b-2 border-sky-500 font-bold text-sky-600"
                : "text-neutral-500 hover:bg-neutral-100"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {items.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((s) => (
            <SubjectCard key={s.id} s={s} />
          ))}
        </div>
      ) : (
        <EmptyState>
          {active === "today"
            ? "今天暂无放送条目"
            : active === "season"
              ? "本季暂无已发布条目"
              : "暂无导入记录"}
        </EmptyState>
      )}
    </div>
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent searchParams={props.searchParams} />
    </Suspense>
  );
}
