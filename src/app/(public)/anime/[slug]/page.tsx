import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getSubjectBase, getSubjectExtras, PUBLISHED } from "@/lib/queries/public";
import { RatingPanel } from "@/components/rating-panel";
import { SummaryText } from "@/components/summary-text";
import {
  InfoboxList,
  TagCloud,
  StaffList,
  StudioList,
  RelationGroups,
} from "@/components/detail-sections";
import { CastList } from "@/components/cast-list";
import { PvPlayer, type PvItem } from "@/components/pv-player";
import { EpisodeTable } from "@/components/episode-table";
import { HeroMedia } from "@/components/hero-media";
import { Badge, SectionTitle } from "@/components/ui";
import { MEDIUM_LABEL, formatAirMeta, formatAirTimeLabel, WEEKDAY_CN } from "@/lib/format";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

// 构建时预渲染已发布条目 + 按需 ISR 增量（§6 缓存策略）
export async function generateStaticParams() {
  const rows = await prisma.subject.findMany({
    where: PUBLISHED,
    select: { slug: true },
    take: 500,
  });
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const subject = await getSubjectBase(slug);
  if (!subject) return {};
  const title = subject.nameCn || subject.name;
  const image = subject.heroUrl || subject.coverUrl;
  return {
    title,
    description: subject.summary?.slice(0, 150) ?? undefined,
    alternates: { canonical: `/anime/${slug}` },
    openGraph: {
      title,
      type: "video.tv_show",
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function SubjectPage({ params }: Props) {
  const { slug } = await params;

  const subject = await getSubjectBase(slug);
  if (!subject) notFound();

  const title = subject.nameCn || subject.name;
  const heroSrc = subject.heroUrl || subject.coverUrl;
  const aliasText = subject.aliases
    .map((a) => a.alias)
    .filter((a) => a !== subject.name && a !== subject.nameCn)
    .slice(0, 6)
    .join(" · ");

  // 季度迁移史（跨季续播：条目跟随最新放送期调整归属）
  const seasonMoves = Array.isArray(subject.seasonHistory)
    ? (subject.seasonHistory as unknown as { fromLabel?: string; toLabel?: string; at?: string }[])
    : [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: subject.name,
    ...(subject.nameCn && subject.nameCn !== subject.name ? { alternateName: subject.nameCn } : {}),
    ...(subject.summary ? { description: subject.summary.slice(0, 300) } : {}),
    ...(subject.date ? { startDate: formatDateDashIso(subject.date) } : {}),
    ...(subject.totalEpisodes ? { numberOfEpisodes: subject.totalEpisodes } : {}),
    ...(heroSrc ? { image: heroSrc } : {}),
    url: `/anime/${subject.slug}`,
  };

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* 1 · 头图区（媒体区 ≤1728px；竖版封面用模糊背板 + 居中海报卡） */}
      <div className="container-media">
        {heroSrc ? (
          <HeroMedia src={heroSrc} alt={title} />
        ) : (
          <div className="h-[240px] w-full bg-surface-tertiary md:h-[400px]" />
        )}
      </div>

      <div className="container-gutter">
        {/* 2 · 标题块 */}
        <header className="py-8 max-md:py-5">
          <div className="flex flex-wrap items-center gap-2">
            {subject.nsfw && <Badge tone="danger">R18</Badge>}
            <Badge>{MEDIUM_LABEL[subject.medium] ?? subject.medium}</Badge>
            {subject.totalEpisodes != null && <Badge>{subject.totalEpisodes} 话</Badge>}
          </div>
          <h1 className="mt-3 text-[clamp(1.5rem,1.2rem+1.4vw,2.25rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
            {title}
          </h1>
          {subject.nameCn !== subject.name && (
            <p className="mt-1.5 text-sm text-text-secondary">{subject.name}</p>
          )}
          {aliasText && <p className="mt-1 text-sm text-text-tertiary">{aliasText}</p>}
          <p className="mt-3 text-sm text-text-tertiary">
            {[
              formatAirMeta(subject),
              subject.platform,
              subject.season
                ? `${subject.season.year} 年第 ${subject.season.quarter} 季`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "资料整理中"}
          </p>
          {formatAirTimeLabel(subject.airTime) && subject.airWeekday && (
            <p className="mt-1 text-sm text-text-tertiary">
              每周{WEEKDAY_CN[subject.airWeekday]?.slice(1)} {formatAirTimeLabel(subject.airTime)}
            </p>
          )}
          {/* 季度迁移史：跨季续播条目随最新放送期调整归属 */}
          {seasonMoves.length > 0 && (
            <div className="mt-3 space-y-1 rounded-sm border border-hairline bg-surface px-3 py-2">
              {seasonMoves.map((m, i) => (
                <p key={i} className="text-xs leading-relaxed text-text-tertiary">
                  本条目原属「{m.fromLabel ?? "未定季度"}」，于 {m.at?.slice(0, 10) ?? "—"} 随放送更新调整至「
                  {m.toLabel ?? subject.season?.label ?? "当前季度"}」
                </p>
              ))}
            </div>
          )}
        </header>

        {/* 3 · 评分区 */}
        <section className="mb-10">
          <RatingPanel
            score={subject.ratingScore == null ? null : String(subject.ratingScore)}
            total={subject.ratingTotal}
            rank={subject.ratingRank ?? null}
            count={subject.ratingCount}
            collection={subject.collection}
          />
        </section>

        {/* 4 · 简介 */}
        <section className="mb-10">
          <SectionTitle>简介</SectionTitle>
          {subject.summary ? (
            <SummaryText text={subject.summary} />
          ) : (
            <p className="text-sm text-text-tertiary">暂无简介</p>
          )}
        </section>

        {/* 5 · 元数据 + 标签 */}
        <section className="mb-10">
          <SectionTitle>元数据</SectionTitle>
          <div className="flex flex-col gap-5 lg:flex-row lg:gap-8">
            <div className="min-w-0 flex-1">
              <InfoboxList
                rows={subject.infoboxes.map((r) => ({ id: Number(r.id), key: r.key, value: r.value }))}
              />
            </div>
            <div className="lg:w-64 lg:shrink-0">
              <TagCloud
                tags={subject.tags.map((t) => ({ id: Number(t.id), name: t.name, count: t.count }))}
              />
            </div>
          </div>
        </section>

        {/* 6–11 · 重量模块（Suspense 流式） */}
        <Suspense fallback={<ExtrasFallback />}>
          <DetailExtras subjectId={subject.id} />
        </Suspense>

        {/* 12 · 页脚署名 */}
        <DetailFooter subjectId={subject.id} slug={subject.slug} />
      </div>
    </article>
  );
}

function formatDateDashIso(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(d);
}

// ---------- 重量模块 ----------

async function DetailExtras({ subjectId }: { subjectId: bigint }) {
  const extras = await getSubjectExtras(subjectId);

  const pvItems: PvItem[] = extras.pvs.map((p) => ({
    id: Number(p.id),
    title: p.title,
    type: p.type,
    sequenceNo: p.sequenceNo ?? null,
    label: p.label ?? null,
    source: p.source,
    videoId: p.videoId,
    url: p.url ?? null,
    isPrimary: p.isPrimary,
  }));

  // 系列相邻导航：主线 published 成员按 timelineOrder
  const franchise = extras.membership?.franchise ?? null;
  const mainline =
    franchise?.franchiseMembers.filter(
      (m) => m.isMain && m.entryType !== "spinoff" && m.subject?.dataStatus === "published",
    ) ?? [];
  const myIdx = mainline.findIndex((m) => m.subjectId === subjectId);
  const prevEntry = myIdx > 0 ? mainline[myIdx - 1] : null;
  const nextEntry = myIdx >= 0 && myIdx < mainline.length - 1 ? mainline[myIdx + 1] : null;
  const myMember = extras.membership;

  return (
    <>
      {/* 6 · CAST */}
      <section className="mb-10">
        <SectionTitle>声优 / CAST</SectionTitle>
        <CastList
          rows={extras.characters.map((c) => ({
            id: Number(c.id),
            role: c.role,
            character: {
              id: Number(c.character.id),
              name: c.character.name,
              actors: c.character.characterActors.map((a) => ({
                person: { id: Number(a.person.id), name: a.person.name },
              })),
            },
          }))}
        />
      </section>

      {/* 7 · STAFF / STUDIO */}
      <section className="mb-10">
        <SectionTitle>制作阵容</SectionTitle>
        <div className="flex flex-col gap-5">
          <StaffList
            rows={extras.staffRows.map((r) => ({
              id: Number(r.id),
              relation: r.relation,
              person: { id: Number(r.person.id), name: r.person.name },
            }))}
          />
          <StudioList
            rows={extras.studioRows.map((r) => ({
              id: Number(r.id),
              relation: r.relation,
              person: { id: Number(r.person.id), name: r.person.name },
            }))}
          />
        </div>
      </section>

      {/* 8 · PV 区 */}
      <section className="mb-10">
        <SectionTitle>PV 与预告</SectionTitle>
        <PvPlayer items={pvItems} />
      </section>

      {/* 9 · 章节 */}
      <section className="mb-10">
        <SectionTitle>章节</SectionTitle>
        <EpisodeTable
          episodes={extras.episodes.map((e) => ({
            id: Number(e.id),
            type: e.type,
            sort: String(e.sort),
            name: e.name,
            nameCn: e.nameCn,
            airdate: e.airdate,
            duration: e.duration ?? null,
          }))}
        />
      </section>

      {/* 10 · 系列导航 */}
      {franchise && (
        <section className="mb-10">
          <SectionTitle
            action={
              <Link
                href={`/series/${franchise.slug}`}
                className="text-sm text-text-secondary underline decoration-primary-44 underline-offset-2 transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
              >
                系列总览 →
              </Link>
            }
          >
            {franchise.name}
          </SectionTitle>
          <div className="flex flex-wrap items-center gap-3">
            {myMember?.seasonNo && (
              <Badge>
                第 {myMember.seasonNo} 季
                {myMember.partNo >= 2 ? ` Part ${myMember.partNo}` : ""}
              </Badge>
            )}
            <div className="flex flex-1 items-center justify-between gap-3">
              {prevEntry?.subject ? (
                <Link
                  href={`/anime/${prevEntry.subject.slug}`}
                  className="min-w-0 rounded-full border border-hairline px-3.5 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
                >
                  ← 上一部：{prevEntry.subject.nameCn || prevEntry.subject.name}
                </Link>
              ) : (
                <span />
              )}
              {nextEntry?.subject ? (
                <Link
                  href={`/anime/${nextEntry.subject.slug}`}
                  className="min-w-0 rounded-full border border-hairline px-3.5 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
                >
                  下一部：{nextEntry.subject.nameCn || nextEntry.subject.name} →
                </Link>
              ) : (
                <span />
              )}
            </div>
          </div>
        </section>
      )}

      {/* 11 · 关联条目 */}
      {(extras.relationsFrom.length > 0 || extras.relationsTo.length > 0) && (
        <section className="mb-10">
          <SectionTitle>关联条目</SectionTitle>
          <RelationGroups
            from={extras.relationsFrom.map((r) => ({
              id: Number(r.id),
              relation: r.relation,
              relationGroup: r.relationGroup,
              subject: r.relatedSubject,
            }))}
            to={extras.relationsTo.map((r) => ({
              id: Number(r.id),
              relation: r.relation,
              relationGroup: r.relationGroup,
              subject: r.subject,
            }))}
          />
        </section>
      )}
    </>
  );
}

function ExtrasFallback() {
  return (
    <div className="flex flex-col gap-10" aria-hidden>
      {[520, 360, 420].map((h, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="skeleton h-5 w-32 rounded" />
          <div className="skeleton rounded-lg" style={{ height: h }} />
        </div>
      ))}
    </div>
  );
}

// ---------- 页脚署名（轻查询，不进 Suspense） ----------

async function DetailFooter({ subjectId, slug }: { subjectId: bigint; slug: string }) {
  const ref = await prisma.externalIdMap.findFirst({
    where: { entityType: "subject", entityId: subjectId, source: "bangumi" },
    select: { externalId: true },
  });

  return (
    <footer className="mt-4 border-t border-hairline py-6 text-xs text-text-tertiary">
      <p>
        数据来源：
        {ref ? (
          <a
            href={`https://bgm.tv/subject/${ref.externalId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-primary-44 underline-offset-2 hover:text-text-secondary"
          >
            Bangumi
          </a>
        ) : (
          "Bangumi"
        )}
      </p>
      <p className="mt-1">
        页面地址：/anime/{slug} · 放送时间已换算为北京时间
      </p>
    </footer>
  );
}
