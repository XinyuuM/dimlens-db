// 公开页查询层：全部只读 published 可见性；React cache() 做单请求去重
import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { airTimeToBeijingMinutes, beijingNow, slugToQuarter } from "@/lib/format";
import { extractPlainText } from "@/lib/markdown";
import { CHANNEL_INFOBOX_KEYS } from "@/lib/stats-clean";

export const PUBLISHED = { dataStatus: "published" as const };

// ---------- 首页 · 今日放送 ----------

export type SeasonInfo = {
  year: number;
  quarter: number;
  label: string;
};

/** 季度排序键 */
export function seasonSortKey(s: { year: number; quarter: number }): number {
  return s.year * 4 + s.quarter;
}

/** 当季（按今天推导）；无数据时回退最近一个有 published 条目的季度 */
export const getTodaySubjects = cache(
  async (): Promise<{
    season: SeasonInfo;
    isFallback: boolean;
    subjects: Array<
      Prisma.SubjectGetPayload<{
        include: { franchiseMembers: { select: { seasonNo: true; partNo: true } } };
      }>
    >;
  }> => {
    const bj = beijingNow();

    let season = await prisma.season.findUnique({
      where: { year_quarter: { year: bj.year, quarter: bj.quarter } },
    });

    let isFallback = false;
    if (!season) {
      isFallback = true;
      const withData = await prisma.season.findFirst({
        where: { subjects: { some: PUBLISHED } },
        orderBy: [{ year: "desc" }, { quarter: "desc" }],
      });
      if (withData) season = withData;
    } else {
      const count = await prisma.subject.count({
        where: { ...PUBLISHED, seasonId: season.id },
      });
      if (count === 0) {
        isFallback = true;
        const withData = await prisma.season.findFirst({
          where: { subjects: { some: PUBLISHED } },
          orderBy: [{ year: "desc" }, { quarter: "desc" }],
        });
        if (withData) season = withData;
      }
    }

    const rows = season
      ? await prisma.subject.findMany({
          where: { ...PUBLISHED, seasonId: season.id, airWeekday: bj.weekday },
          include: {
            franchiseMembers: { select: { seasonNo: true, partNo: true }, take: 1 },
          },
        })
      : [];
    // 按北京时间展示排序（DB orderBy 只能按 JST TIME 列，深夜番 JST 00–01 点跨回前一日 23 点段）
    const subjects = rows.sort(
      (a, b) =>
        (airTimeToBeijingMinutes(a.airTime) ?? Number.POSITIVE_INFINITY) -
        (airTimeToBeijingMinutes(b.airTime) ?? Number.POSITIVE_INFINITY),
    );

    return {
      season: season
        ? { year: season.year, quarter: season.quarter, label: season.label }
        : { year: bj.year, quarter: bj.quarter, label: `${bj.year} 冬` },
      isFallback,
      subjects,
    };
  },
);

// ---------- 季度排期 ----------

export const getSeasonSchedule = cache(
  async (
    year: number,
    quarter: number,
  ): Promise<{
    season: SeasonInfo & { id: bigint };
    subjects: Array<
      Prisma.SubjectGetPayload<{
        include: { franchiseMembers: { select: { seasonNo: true; partNo: true } } };
      }>
    >;
  } | null> => {
    const season = await prisma.season.findUnique({
      where: { year_quarter: { year, quarter } },
    });
    if (!season) return null;

    const subjects = await prisma.subject.findMany({
      where: { ...PUBLISHED, seasonId: season.id },
      include: {
        franchiseMembers: { select: { seasonNo: true, partNo: true }, take: 1 },
      },
    });

    return {
      season: { id: season.id, year: season.year, quarter: season.quarter, label: season.label },
      subjects,
    };
  },
);

// ---------- 条目详情 ----------

export const getSubjectBase = cache(async (slug: string) => {
  const subject = await prisma.subject.findFirst({
    where: { slug, ...PUBLISHED },
    include: {
      season: { select: { year: true, quarter: true, label: true } },
      aliases: { select: { alias: true, lang: true } },
      tags: { orderBy: { count: "desc" }, take: 24 },
      infoboxes: { orderBy: { sort: "asc" } },
    },
  });
  return subject;
});

/** 详情页重量模块（Suspense 流式加载） */
export const getSubjectExtras = cache(async (subjectId: bigint) => {
  const [characters, staffRows, studioRows, episodes, pvs, membership, relationsFrom, relationsTo, bangumiRef] =
    await Promise.all([
      // CAST：角色 + 声优
      prisma.subjectCharacter.findMany({
        where: { subjectId },
        orderBy: { sort: "asc" },
        include: {
          character: {
            include: {
              characterActors: {
                orderBy: { id: "asc" },
                include: { person: { select: { id: true, name: true } } },
              },
            },
          },
        },
      }),
      // STAFF（person）
      prisma.subjectPerson.findMany({
        where: { subjectId, person: { type: "person" } },
        orderBy: { sort: "asc" },
        include: { person: { select: { id: true, name: true } } },
      }),
      // STUDIO（company）
      prisma.subjectPerson.findMany({
        where: { subjectId, person: { type: "company" } },
        orderBy: { sort: "asc" },
        include: { person: { select: { id: true, name: true } } },
      }),
      prisma.episode.findMany({
        where: { subjectId },
        orderBy: [{ type: "asc" }, { sort: "asc" }],
      }),
      prisma.pv.findMany({
        where: { subjectId, status: "confirmed" },
        orderBy: [{ sequenceNo: "asc" }, { publishedAt: "asc" }],
      }),
      // 系列归属
      prisma.franchiseSubject.findFirst({
        where: { subjectId },
        include: {
          franchise: {
            include: {
              franchiseMembers: {
                include: {
                  subject: {
                    select: {
                      slug: true,
                      name: true,
                      nameCn: true,
                      coverUrl: true,
                      dataStatus: true,
                      date: true,
                    },
                  },
                },
                orderBy: [{ timelineOrder: "asc" }, { releaseOrder: "asc" }],
              },
            },
          },
        },
      }),
      // 关联：出边 + 入边
      prisma.subjectRelation.findMany({
        where: { subjectId },
        include: {
          relatedSubject: {
            select: { slug: true, name: true, nameCn: true, coverUrl: true, dataStatus: true },
          },
        },
        orderBy: { sort: "asc" },
      }),
      prisma.subjectRelation.findMany({
        where: { relatedSubjectId: subjectId },
        include: {
          subject: {
            select: { slug: true, name: true, nameCn: true, coverUrl: true, dataStatus: true },
          },
        },
        orderBy: { sort: "asc" },
      }),
      // Bangumi 外链（页脚署名）
      prisma.externalIdMap.findFirst({
        where: { entityType: "subject", entityId: subjectId, source: "bangumi" },
        select: { externalId: true },
      }),
    ]);

  return {
    characters,
    staffRows,
    studioRows,
    episodes,
    pvs,
    membership,
    relationsFrom,
    relationsTo,
    bangumiId: bangumiRef?.externalId ?? null,
  };
});

// ---------- 系列聚合 ----------

export const getFranchiseDetail = cache(async (slug: string) => {
  const franchise = await prisma.franchise.findUnique({
    where: { slug },
    include: { coverSubject: { select: { heroUrl: true, coverUrl: true } } },
  });
  if (!franchise) return null;

  const members = await prisma.franchiseSubject.findMany({
    where: { franchiseId: franchise.id, subject: PUBLISHED },
    include: {
      subject: {
        select: {
          slug: true,
          name: true,
          nameCn: true,
          coverUrl: true,
          date: true,
          ratingScore: true,
          medium: true,
        },
      },
    },
  });

  return { franchise, members };
});

// ---------- 搜索 ----------

export type SearchParams = {
  q: string;
  medium?: string;
  quarter?: string; // 2026-Q4
  sort?: "relevance" | "score" | "date";
  page: number;
};

export type SearchSubjectRow = {
  id: bigint;
  slug: string;
  name: string;
  nameCn: string | null;
  summary: string | null;
  coverUrl: string | null;
  medium: string;
  date: Date | null;
  ratingScore: Prisma.Decimal | null;
};

export type SearchResult = {
  rows: Array<SearchSubjectRow & { weight: number }>;
  total: number;
  page: number;
  totalPages: number;
};

const PAGE_SIZE = 24;
const CANDIDATE_CAP = 1000;

function sanitizeFts(q: string): string {
  return q.replace(/[+\-~<>()*"@]/g, " ").trim();
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function searchSubjects(params: SearchParams): Promise<SearchResult> {
  const q = params.q.trim().slice(0, 64);
  if (!q) {
    return { rows: [], total: 0, page: 1, totalPages: 0 };
  }

  // 筛选 quarter → seasonId
  let seasonId: bigint | undefined;
  if (params.quarter) {
    const [y, qq] = params.quarter.split("-Q");
    const year = Number(y);
    const quarter = Number(qq);
    if (year && quarter) {
      const season = await prisma.season.findUnique({
        where: { year_quarter: { year, quarter } },
        select: { id: true },
      });
      if (season) seasonId = season.id;
    }
  }

  const like = `%${escapeLike(q)}%`;

  // 双路检索：中文/日文 LIKE（name、name_cn、别名）；英文/罗马字 FULLTEXT
  const [likeIds, aliasIds, ftIds] = await Promise.all([
    prisma.$queryRaw<Array<{ id: bigint }>>`
      SELECT id FROM subject
       WHERE data_status = 'published'
         AND (name LIKE ${like} ESCAPE '\\\\' OR name_cn LIKE ${like} ESCAPE '\\\\')
       LIMIT ${CANDIDATE_CAP}`,
    prisma.$queryRaw<Array<{ subject_id: bigint }>>`
      SELECT subject_id FROM subject_alias
       WHERE alias LIKE ${like} ESCAPE '\\\\'
       LIMIT ${CANDIDATE_CAP}`,
    prisma.$queryRaw<Array<{ id: bigint }>>`
      SELECT id FROM subject
       WHERE data_status = 'published'
         AND MATCH(name, name_cn, summary) AGAINST(${sanitizeFts(q)} IN BOOLEAN MODE)
       LIMIT ${CANDIDATE_CAP}`,
  ]);

  const idSet = new Set<bigint>();
  for (const r of likeIds) idSet.add(r.id);
  for (const r of aliasIds) idSet.add(r.subject_id);
  for (const r of ftIds) idSet.add(r.id);
  if (idSet.size === 0) return { rows: [], total: 0, page: 1, totalPages: 0 };

  const where: Prisma.SubjectWhereInput = {
    id: { in: [...idSet] },
    ...PUBLISHED,
    ...(params.medium ? { medium: params.medium as never } : {}),
    ...(seasonId ? { seasonId } : {}),
  };

  const rows = await prisma.subject.findMany({
    where,
    select: {
      id: true,
      slug: true,
      name: true,
      nameCn: true,
      summary: true,
      coverUrl: true,
      medium: true,
      date: true,
      ratingScore: true,
      aliases: { select: { alias: true } },
    },
  });

  // 权重：name_cn 全匹配 > name 全匹配 > name_cn 前缀 > name 前缀 > 别名 > summary
  const ql = q.toLowerCase();
  const weightOf = (r: (typeof rows)[number]): number => {
    const nameCn = (r.nameCn ?? "").toLowerCase();
    const name = r.name.toLowerCase();
    const aliasHit = r.aliases.some((a) => a.alias.toLowerCase().includes(ql));
    if (nameCn === ql) return 100;
    if (name === ql) return 90;
    if (nameCn.includes(ql)) return 70;
    if (name.includes(ql)) return 60;
    if (aliasHit) return 50;
    return 10; // 仅 FULLTEXT summary 命中
  };

  const ranked = rows.map((r) => ({ ...r, weight: weightOf(r) }));

  const sort = params.sort ?? "relevance";
  if (sort === "score") {
    ranked.sort(
      (a, b) =>
        Number(b.ratingScore ?? -1) - Number(a.ratingScore ?? -1) || b.weight - a.weight,
    );
  } else if (sort === "date") {
    ranked.sort(
      (a, b) =>
        (a.date?.getTime() ?? Number.MAX_SAFE_INTEGER) -
          (b.date?.getTime() ?? Number.MAX_SAFE_INTEGER) || b.weight - a.weight,
    );
  } else {
    ranked.sort((a, b) => b.weight - a.weight);
  }

  const total = ranked.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, params.page), totalPages); // 越界回落最后一页
  const rowsPage = ranked.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return { rows: rowsPage, total, page, totalPages };
}

export type SearchPostHit = {
  id: bigint;
  slug: string;
  title: string;
  publishedAt: Date | null;
  excerpt: string;
};

export type SearchContentResult = {
  research: SearchPostHit[];
  blog: SearchPostHit[];
  announcements: SearchPostHit[];
};

const POST_HIT_CAP = 20;

/** 正文摘要：优先截取关键词命中位置附近，未命中则取开头 */
function makeExcerpt(md: string, q: string, max = 120): string {
  const text = extractPlainText(md, 100000);
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text.length > max ? `${text.slice(0, max)}…` : text;
  const start = Math.max(0, idx - 30);
  const end = Math.min(text.length, start + max);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/** 全站搜索文章类内容：研究 / 博文 / 公告（标题或正文命中，标题命中优先） */
export async function searchContent(q: string): Promise<SearchContentResult> {
  const term = q.trim().slice(0, 64);
  if (!term) return { research: [], blog: [], announcements: [] };

  const where = {
    status: "published" as const,
    OR: [{ title: { contains: term } }, { contentMd: { contains: term } }],
  };
  const select = {
    id: true,
    slug: true,
    title: true,
    contentMd: true,
    publishedAt: true,
  };
  const orderBy = { publishedAt: "desc" as const };
  const ql = term.toLowerCase();

  const [research, blog, announcements] = await Promise.all([
    prisma.researchPost.findMany({ where, select, orderBy, take: POST_HIT_CAP }),
    prisma.blogPost.findMany({ where, select, orderBy, take: POST_HIT_CAP }),
    prisma.announcement.findMany({ where, select, orderBy, take: POST_HIT_CAP }),
  ]);

  const toHits = (rows: typeof research): SearchPostHit[] =>
    rows
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        publishedAt: r.publishedAt,
        excerpt: makeExcerpt(r.contentMd, term),
        titleHit: r.title.toLowerCase().includes(ql),
      }))
      .sort((a, b) => Number(b.titleHit) - Number(a.titleHit))
      .map(({ titleHit: _titleHit, ...hit }) => hit);

  return {
    research: toHits(research),
    blog: toHits(blog),
    announcements: toHits(announcements),
  };
}

// ---------- 公告 ----------

export const getPublishedAnnouncements = cache(async () => {
  return prisma.announcement.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
  });
});

export const getPublishedAnnouncement = cache(async (slug: string) => {
  return prisma.announcement.findFirst({
    where: { slug, status: "published" },
  });
});

/** 最新已发布公告（首页区块 / 全站横条）：不含正文，按发布时间新→旧 */
export const getLatestAnnouncements = cache(async (take = 3) => {
  return prisma.announcement.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, publishedAt: true },
    take,
  });
});

// ---------- 研究博文（§7.7） ----------

export const getPublishedResearchPosts = cache(async () => {
  return prisma.researchPost.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
  });
});

// 首页「研究」区块（OpenAI 最新动态行样式，方形封面卡）
export const getLatestResearchPosts = cache(async (take = 4) => {
  return prisma.researchPost.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, coverUrl: true, publishedAt: true },
    take,
  });
});

// 首页顶部大 banner：最新一篇已发布研究博文（含正文用于估算阅读时长）
export const getFeaturedResearchPost = cache(async () => {
  return prisma.researchPost.findFirst({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, contentMd: true, coverUrl: true, publishedAt: true },
  });
});

export const getPublishedResearchPost = cache(async (slug: string) => {
  return prisma.researchPost.findFirst({
    where: { slug, status: "published" },
  });
});

// ---------- 博文（§7.8） ----------

export const getPublishedBlogPosts = cache(async () => {
  return prisma.blogPost.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
  });
});

// 首页「博文」区块（与研究区块同行样式，方形封面卡）
export const getLatestBlogPosts = cache(async (take = 4) => {
  return prisma.blogPost.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, coverUrl: true, publishedAt: true },
    take,
  });
});

export const getPublishedBlogPost = cache(async (slug: string) => {
  return prisma.blogPost.findFirst({
    where: { slug, status: "published" },
  });
});

// ---------- sitemap ----------

export async function getSitemapEntries() {
  const [seasons, subjects, franchises, announcements, researchPosts, blogPosts] = await Promise.all([
    prisma.season.findMany({ select: { year: true, quarter: true } }),
    prisma.subject.findMany({ where: PUBLISHED, select: { slug: true, updatedAt: true } }),
    prisma.franchise.findMany({ select: { slug: true, updatedAt: true } }),
    prisma.announcement.findMany({
      where: { status: "published" },
      select: { slug: true, updatedAt: true },
    }),
    prisma.researchPost.findMany({
      where: { status: "published" },
      select: { slug: true, updatedAt: true },
    }),
    prisma.blogPost.findMany({
      where: { status: "published" },
      select: { slug: true, updatedAt: true },
    }),
  ]);
  return { seasons, subjects, franchises, announcements, researchPosts, blogPosts };
}

// 辅助：从 URL 参数解析年份/季度（仅格式校验，年份放行 1990–2100；
// 存在性由 getSeasonSchedule 查库判定，查不到 → 页面 notFound）
export function isPlausibleQuarterYear(y: number): boolean {
  return Number.isInteger(y) && y >= 1990 && y <= 2100;
}

export function parseQuarterParams(year: string, quarterSlug: string): { year: number; quarter: number } | null {
  const y = Number(year);
  const q = slugToQuarter(quarterSlug);
  if (!isPlausibleQuarterYear(y) || !q) return null;
  return { year: y, quarter: q };
}

/** 前台选择器选项：有 published 条目的季度，按新→旧聚合为「年份 → 季度数组」 */
export type SeasonOption = { year: number; quarters: number[] };

export const listSeasonOptions = cache(async (): Promise<SeasonOption[]> => {
  const seasons = await prisma.season.findMany({
    where: { subjects: { some: PUBLISHED } },
    select: { year: true, quarter: true },
    orderBy: [{ year: "desc" }, { quarter: "desc" }],
  });
  const byYear = new Map<number, number[]>();
  for (const s of seasons) {
    const arr = byYear.get(s.year);
    if (arr) arr.push(s.quarter);
    else byYear.set(s.year, [s.quarter]);
  }
  return [...byYear.entries()].map(([year, quarters]) => ({ year, quarters }));
});

// ---------- 统计页（/stats） ----------

/** 统计页原始行：只取聚合所需的最小字段；清洗在 buildStatsData 中进行 */
export type StatsRow = {
  season: { year: number; quarter: number; label: string } | null;
  medium: string;
  nsfw: boolean;
  platform: string | null;
  tags: Array<{ name: string }>;
  infoboxes: Array<{ key: string; value: unknown }>;
};

export const getStatsRows = cache(async (): Promise<StatsRow[]> => {
  return prisma.subject.findMany({
    where: PUBLISHED,
    select: {
      season: { select: { year: true, quarter: true, label: true } },
      medium: true,
      nsfw: true,
      platform: true,
      tags: { select: { name: true } },
      infoboxes: { where: { key: { in: [...CHANNEL_INFOBOX_KEYS] } }, select: { key: true, value: true } },
    },
  });
});
