import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFranchiseDetail } from "@/lib/queries/public";
import { CoverImage } from "@/components/cover-image";
import { ScoreChip, EmptyState } from "@/components/ui";
import { ENTRY_TYPE_LABEL, formatDateDash, formatScore } from "@/lib/format";

// 偏差说明：文档 §7.4 要求 ?order= URL 状态 + ISR 1800，两者在 App Router 冲突
// （读 searchParams 即退出静态渲染）。与排期页一致，选择保留 URL 状态 → force-dynamic。
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ order?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getFranchiseDetail(slug);
  if (!data) return {};
  return {
    title: `${data.franchise.name}系列`,
    description: data.franchise.description?.slice(0, 150) ?? undefined,
    alternates: { canonical: `/series/${slug}` },
  };
}

export default async function FranchisePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const order = sp.order === "release" ? "release" : "timeline";

  const data = await getFranchiseDetail(slug);
  if (!data) notFound();
  const { franchise, members } = data;

  const sortKey = (m: (typeof members)[number]) =>
    order === "release" ? m.releaseOrder : m.timelineOrder;
  const sorted = [...members].sort((a, b) => sortKey(a) - sortKey(b));

  // 主线 = is_main 且非衍生；其余（含 spinoff）为分支
  const main = sorted.filter((m) => m.isMain && m.entryType !== "spinoff");
  const branch = sorted.filter((m) => !(m.isMain && m.entryType !== "spinoff"));

  const coverSrc = franchise.coverSubject?.heroUrl || franchise.coverSubject?.coverUrl;
  const orderHref = (o: string) => (o === "timeline" ? "?" : `?order=${o}`);

  return (
    <article>
      {/* 封面区 */}
      {coverSrc && (
        <div className="container-media">
          <div className="relative h-[280px] max-md:h-[200px]">
            <CoverImage src={coverSrc} alt={franchise.name} sizes="100vw" priority />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-[var(--oai-bg-primary)] to-transparent" />
          </div>
        </div>
      )}

      <div className="container-gutter py-8 max-md:py-5">
        <header>
          <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2.25rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
            {franchise.name}
          </h1>
          <p className="mt-2 text-sm text-text-tertiary">
            共 {members.length} 部 · 主线 {main.length} 部
          </p>
          {franchise.description && (
            <p className="mt-3 max-w-160 text-[15px] leading-relaxed text-text-secondary">
              {franchise.description}
            </p>
          )}
        </header>

        {/* 顺序切换 Tabs */}
        <div className="mb-8 mt-6 flex gap-1" role="tablist" aria-label="排序方式">
          {[
            { key: "timeline", label: "时间线顺序" },
            { key: "release", label: "放送顺序" },
          ].map((t) => {
            const active = t.key === order;
            return (
              <Link
                key={t.key}
                href={orderHref(t.key)}
                role="tab"
                aria-selected={active}
                scroll={false}
                className={`h-8 rounded-full px-3.5 text-sm leading-8 transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
                  active
                    ? "bg-primary-100 font-medium text-secondary-100"
                    : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>

        {members.length === 0 ? (
          <EmptyState title="暂无公开作品" hint="该系列的条目仍在整理或未发布。" />
        ) : (
          <>
            {/* 主线时间线 */}
            <ol className="relative flex flex-col">
              {main.map((m, i) => (
                <li key={m.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {/* 时间线：竖线 + 圆点 */}
                  <div className="flex w-28 shrink-0 flex-col items-end max-md:w-20">
                    <span className="whitespace-nowrap text-xs font-medium text-text-secondary">
                      {m.seasonNo ? `第 ${m.seasonNo} 季` : ENTRY_TYPE_LABEL[m.entryType] ?? m.entryType}
                      {m.seasonNo && m.partNo >= 2 ? ` Part ${m.partNo}` : ""}
                    </span>
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary-60" />
                    {i < main.length - 1 && (
                      <span className="mt-1 w-px flex-1 bg-hairline" aria-hidden />
                    )}
                  </div>
                  <MemberCard member={m} />
                </li>
              ))}
            </ol>

            {/* 分支作品折叠 */}
            {branch.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm text-text-secondary select-none hover:text-text-emphasis">
                  其他关联作品（{branch.length}）
                </summary>
                <div className="mt-4 flex flex-col gap-4">
                  {branch.map((m) => (
                    <div key={m.id} className="flex items-center gap-3">
                      <span className="w-20 shrink-0 text-xs text-text-tertiary">
                        {ENTRY_TYPE_LABEL[m.entryType] ?? m.entryType}
                      </span>
                      <MemberCard member={m} compact />
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </article>
  );
}

type Member = {
  subject: {
    slug: string;
    name: string;
    nameCn: string | null;
    coverUrl: string | null;
    date: Date | null;
    ratingScore: unknown;
    medium: string;
  } | null;
  seasonNo: number | null;
  partNo: number;
  entryType: string;
};

function MemberCard({ member, compact }: { member: Member; compact?: boolean }) {
  if (!member.subject) return null;
  const s = member.subject;
  return (
    <Link
      href={`/anime/${s.slug}`}
      className="group flex min-w-0 flex-1 gap-3 rounded-lg border border-hairline bg-surface p-2.5 transition-colors duration-short ease-curve-a hover:bg-primary-2 motion-reduce:transition-none"
    >
      <div className="relative aspect-2/3 w-12 shrink-0 overflow-hidden rounded border border-hairline bg-surface-tertiary">
        <CoverImage src={s.coverUrl} alt={s.nameCn || s.name} sizes="48px" />
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="line-clamp-1 text-sm font-medium text-text-emphasis">
          {s.nameCn || s.name}
        </p>
        <p className="mt-0.5 line-clamp-1 text-xs text-text-tertiary">
          {s.date ? formatDateDash(s.date) : "未定档"}
          {!compact && ` · ${ENTRY_TYPE_LABEL[s.medium] ?? s.medium}`}
        </p>
      </div>
      {!compact && (
        <div className="flex items-center">
          <ScoreChip score={formatScore(s.ratingScore as number | null)} />
        </div>
      )}
    </Link>
  );
}
