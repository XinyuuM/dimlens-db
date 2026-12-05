import Link from "next/link";
import type { SubjectCardData } from "@/lib/queries";
import { MEDIUM_LABEL, WEEKDAY_CN } from "@/lib/format";

/** 封面占位：无图时用首字渐变块 */
export function CoverPlaceholder({ name }: { name: string }) {
  return (
    <div className="flex aspect-[2/3] w-full items-center justify-center bg-gradient-to-br from-sky-100 to-indigo-100 text-2xl font-bold text-sky-400">
      {name.slice(0, 1)}
    </div>
  );
}

export function RatingBadge({ score }: { score: number | null }) {
  if (score == null) return null;
  return (
    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-600">
      ★ {score.toFixed(1)}
    </span>
  );
}

export function AirMeta({ s }: { s: SubjectCardData }) {
  if (s.airWeekday != null || s.airTimeCn) {
    const weekday = s.airWeekday != null ? WEEKDAY_CN[s.airWeekday - 1] : null;
    return (
      <>
        {weekday && <span>{weekday}</span>}
        {s.airTimeCn && <span>{s.airTimeCn}</span>}
      </>
    );
  }
  if (s.date) return <span>{s.date} 开播</span>;
  return <span>未定档</span>;
}

/** 信息流条目卡片：海报 + 名称 + 放送信息 + 评分 */
export default function SubjectCard({ s }: { s: SubjectCardData }) {
  const title = s.nameCn ?? s.name;
  return (
    <Link
      href={`/anime/${s.id}`}
      className="flex gap-3 rounded-xl border border-neutral-200 bg-white p-3 transition-shadow hover:shadow-md"
    >
      <div className="w-20 shrink-0 overflow-hidden rounded-lg">
        {s.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.coverUrl} alt={title} className="aspect-[2/3] w-full object-cover" loading="lazy" />
        ) : (
          <CoverPlaceholder name={title} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-sm font-bold text-neutral-900">{title}</h3>
          <RatingBadge score={s.ratingScore} />
        </div>
        {s.nameCn && (
          <p className="truncate text-xs text-neutral-500">{s.name}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500">
          <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-600">
            {MEDIUM_LABEL[s.medium] ?? s.medium}
          </span>
          <AirMeta s={s} />
        </div>
      </div>
    </Link>
  );
}
