import Link from "next/link";
import { CoverImage } from "./cover-image";
import { Badge, ScoreChip } from "./ui";
import { MEDIUM_LABEL, formatDateDash } from "@/lib/format";

type FranchiseInfo = { seasonNo: number | null; partNo: number } | undefined;

type CardSubject = {
  slug: string;
  name: string;
  nameCn: string | null;
  coverUrl: string | null;
  medium: string;
  date: Date | null;
  ratingScore: unknown;
  nsfw?: boolean;
};

/** 封面徽标组：第 N 季 / Part 2 / 形态 */
export function CardBadges({
  medium,
  franchise,
}: {
  medium: string;
  franchise?: FranchiseInfo;
}) {
  const badges: string[] = [];
  if (franchise?.seasonNo && franchise.seasonNo >= 2) badges.push(`第 ${franchise.seasonNo} 季`);
  if (franchise?.partNo && franchise.partNo >= 2) badges.push(`Part ${franchise.partNo}`);
  if (medium !== "tv" && MEDIUM_LABEL[medium]) badges.push(MEDIUM_LABEL[medium]);
  if (badges.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <Badge key={b}>{b}</Badge>
      ))}
    </div>
  );
}

/** 竖版条目卡（排期列表 / 搜索结果网格） */
export function SubjectCard({
  subject,
  franchise,
  priority,
  summaryLine,
  metaLine,
}: {
  subject: CardSubject;
  franchise?: FranchiseInfo;
  priority?: boolean;
  summaryLine?: string | null;
  /** 次行 meta（如「2026年10月4日 · 周日 00:30（北京时间）」）；缺省回退首播日期/未定档 */
  metaLine?: string | null;
}) {
  return (
    <article className="group flex flex-col">
      <Link
        href={`/anime/${subject.slug}`}
        className="relative block aspect-2/3 overflow-hidden rounded-lg border border-hairline bg-surface-tertiary"
      >
        <div className="absolute inset-0 transition-transform duration-medium ease-primary group-hover:scale-[1.03] motion-reduce:transition-none">
          <CoverImage
            src={subject.coverUrl}
            alt={subject.nameCn || subject.name}
            sizes="(max-width: 768px) 45vw, 220px"
            priority={priority}
          />
        </div>
        <div className="absolute start-2 top-2">
          <ScoreChip score={subject.ratingScore == null ? null : String(subject.ratingScore)} />
        </div>
        {subject.nsfw && (
          <div className="absolute end-2 top-2">
            <Badge tone="danger">R18</Badge>
          </div>
        )}
      </Link>
      <Link
        href={`/anime/${subject.slug}`}
        className="mt-2.5 line-clamp-2 text-sm leading-snug text-text-emphasis decoration-primary-44 underline-offset-2 hover:underline"
      >
        {subject.nameCn || subject.name}
      </Link>
      <CardBadges medium={subject.medium} franchise={franchise} />
      <p className="mt-1 text-xs text-text-tertiary">
        {metaLine || (subject.date ? formatDateDash(subject.date) : "未定档")}
      </p>
      {summaryLine && (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-text-tertiary">
          {summaryLine}
        </p>
      )}
    </article>
  );
}
