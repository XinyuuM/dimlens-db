import Link from "next/link";
import { CoverImage } from "./cover-image";
import { CardBadges } from "./subject-card";
import { ScoreChip } from "./ui";
import { formatAirTimeLabel } from "@/lib/format";

/** 首页今日放送横排卡 */
export function TodayCard({
  subject,
  priority,
}: {
  subject: {
    slug: string;
    name: string;
    nameCn: string | null;
    coverUrl: string | null;
    airTime: Date | null;
    airWeekday: number | null;
    ratingScore: unknown;
    nsfw?: boolean;
    franchiseMembers?: Array<{ seasonNo: number | null; partNo: number }>;
  };
  priority?: boolean;
}) {
  const franchise = subject.franchiseMembers?.[0];
  const time = formatAirTimeLabel(subject.airTime);

  return (
    <Link
      href={`/anime/${subject.slug}`}
      className="group flex gap-4 rounded-xl border border-hairline bg-surface p-3 transition-colors duration-short ease-curve-a hover:bg-primary-2 motion-reduce:transition-none"
    >
      <div className="relative aspect-2/3 w-22 shrink-0 overflow-hidden rounded-md border border-hairline bg-surface-tertiary">
        <CoverImage
          src={subject.coverUrl}
          alt={subject.nameCn || subject.name}
          sizes="88px"
          priority={priority}
        />
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-[15px] font-medium leading-snug text-text-emphasis">
            {subject.nameCn || subject.name}
          </h3>
          <ScoreChip score={subject.ratingScore == null ? null : String(subject.ratingScore)} />
        </div>
        <p className="mt-1.5 text-sm text-text-secondary">{time ?? "时间未定"}</p>
        <div className="mt-2">
          <CardBadges
            medium={String((subject as { medium?: string }).medium ?? "tv")}
            franchise={franchise}
          />
        </div>
      </div>
    </Link>
  );
}
