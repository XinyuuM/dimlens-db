import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { formatAirTimeCn, formatDate } from "@/lib/format";

// ============ 序列化类型（BigInt → string，可直接传给客户端组件） ============

export type SeasonRef = {
  id: string;
  year: number;
  quarter: number;
  label: string;
};

export type SeasonRefResult = {
  season: SeasonRef;
  /** false = 当前季度无数据，已回退到最近季度 */
  isCurrent: boolean;
};

export type SubjectCardData = {
  id: string;
  slug: string;
  name: string;
  nameCn: string | null;
  medium: string;
  coverUrl: string | null;
  ratingScore: number | null;
  ratingTotal: number;
  airWeekday: number | null;
  airTimeCn: string | null;
  date: string | null;
  totalEpisodes: number | null;
  platform: string | null;
};

export type SubjectDetailData = SubjectCardData & {
  summary: string | null;
  eps: number | null;
  heroUrl: string | null;
  ratingRank: number | null;
  ratingCount: Record<string, number> | null;
  collection: Record<string, number> | null;
  airTimezone: string;
  season: SeasonRef | null;
  episodes: {
    id: string;
    type: string;
    sort: number;
    ep: string | null;
    name: string | null;
    nameCn: string | null;
    airdate: string | null;
  }[];
  pvs: {
    id: string;
    title: string;
    type: string;
    label: string | null;
    sequenceNo: number | null;
    source: string;
    videoId: string;
    url: string | null;
    lang: string | null;
    isPrimary: boolean;
  }[];
  infoboxes: { key: string; value: unknown }[];
  staff: { relation: string; personName: string; isCompany: boolean }[];
  characters: { role: string; name: string; actors: string[] }[];
  relationsFrom: { relation: string; id: string; name: string; nameCn: string | null }[];
  relationsTo: { relation: string; id: string; name: string; nameCn: string | null }[];
  franchises: {
    id: string;
    slug: string;
    name: string;
    seasonNo: number | null;
    partNo: number;
    isMain: boolean;
  }[];
};

const PUBLISHED = { dataStatus: "published" as const };

// ============ 序列化 ============

function toSeasonRef(s: {
  id: bigint;
  year: number;
  quarter: number;
  label: string;
}): SeasonRef {
  return { id: s.id.toString(), year: s.year, quarter: s.quarter, label: s.label };
}

function toCard(s: {
  id: bigint;
  slug: string;
  name: string;
  nameCn: string | null;
  medium: string;
  coverUrl: string | null;
  ratingScore: unknown;
  ratingTotal: number;
  airWeekday: number | null;
  airTime: Date | null;
  airTimezone: string;
  date: Date | null;
  totalEpisodes: number | null;
  platform: string | null;
}): SubjectCardData {
  return {
    id: s.id.toString(),
    slug: s.slug,
    name: s.name,
    nameCn: s.nameCn,
    medium: s.medium,
    coverUrl: s.coverUrl,
    ratingScore: s.ratingScore == null ? null : Number(s.ratingScore),
    ratingTotal: s.ratingTotal,
    airWeekday: s.airWeekday,
    airTimeCn: formatAirTimeCn(s.airTime, s.airTimezone),
    date: formatDate(s.date),
    totalEpisodes: s.totalEpisodes,
    platform: s.platform,
  };
}

// ============ 季度 ============

/**
 * 当前季度（按今天日期落在 start/end 之间）；当季无数据时回退到最近的季度，
 * 页面据此提示「数据可能不是最新」。
 */
export async function getSeasonRef(): Promise<SeasonRefResult | null> {
  // 当前季度与今天日期相关：显式请求时渲染（调用方需置于 <Suspense> 内）
  await io();
  const now = new Date();
  const current = await prisma.season.findFirst({
    where: { startDate: { lte: now }, endDate: { gte: now } },
  });
  if (current) return { season: toSeasonRef(current), isCurrent: true };
  const latest = await prisma.season.findFirst({
    orderBy: [{ year: "desc" }, { quarter: "desc" }],
  });
  return latest ? { season: toSeasonRef(latest), isCurrent: false } : null;
}

export async function getSeasonBySlug(
  year: number,
  quarter: number,
): Promise<SeasonRef | null> {
  "use cache";
  const season = await prisma.season.findUnique({
    where: { year_quarter: { year, quarter } },
  });
  return season ? toSeasonRef(season) : null;
}

/** 详情页标题（use cache：generateMetadata 预渲染需要可缓存数据源） */
export async function getSubjectTitle(id: string): Promise<string | null> {
  "use cache";
  let bigId: bigint;
  try {
    bigId = BigInt(id);
  } catch {
    return null;
  }
  const s = await prisma.subject.findFirst({
    where: { id: bigId, ...PUBLISHED },
    select: { name: true, nameCn: true },
  });
  return s ? (s.nameCn ?? s.name) : null;
}

// ============ 条目列表 ============

/** 今日放送：当季 + 放送星期 = 今天，按放送时间排序 */
export async function getTodayOnAir(
  weekday: number,
  seasonId: bigint,
): Promise<SubjectCardData[]> {
  const rows = await prisma.subject.findMany({
    where: { ...PUBLISHED, seasonId, airWeekday: weekday },
    orderBy: [{ airTime: "asc" }, { ratingScore: "desc" }],
  });
  return rows.map(toCard);
}

/** 季度全部已发布条目，按评分降序（空分在后） */
export async function getSeasonSubjects(seasonId: bigint): Promise<SubjectCardData[]> {
  const rows = await prisma.subject.findMany({
    where: { ...PUBLISHED, seasonId },
  });
  return rows
    .map(toCard)
    .sort((a, b) => (b.ratingScore ?? -1) - (a.ratingScore ?? -1));
}

/** 最近导入（首页第三 Tab） */
export async function getRecentSubjects(take = 24): Promise<SubjectCardData[]> {
  const rows = await prisma.subject.findMany({
    where: PUBLISHED,
    orderBy: { updatedAt: "desc" },
    take,
  });
  return rows.map(toCard);
}

export async function getSeasonStats(seasonId: bigint): Promise<{
  count: number;
  avgScore: number | null;
}> {
  const [count, agg] = await Promise.all([
    prisma.subject.count({ where: { ...PUBLISHED, seasonId } }),
    prisma.subject.aggregate({
      where: { ...PUBLISHED, seasonId, ratingScore: { not: null } },
      _avg: { ratingScore: true },
    }),
  ]);
  return {
    count,
    avgScore: agg._avg.ratingScore == null ? null : Number(agg._avg.ratingScore),
  };
}

export async function getTopTags(take = 12): Promise<{ name: string; count: number }[]> {
  const rows = await prisma.subjectTag.groupBy({
    by: ["name"],
    _sum: { count: true },
    orderBy: [{ _sum: { count: "desc" } }],
    take,
  });
  return rows.map((r) => ({ name: r.name, count: r._sum.count ?? 0 }));
}

// ============ 条目详情 ============

export async function getSubjectDetail(
  id: bigint,
): Promise<SubjectDetailData | null> {
  const s = await prisma.subject.findFirst({
    where: { id, ...PUBLISHED },
    include: {
      season: { select: { id: true, year: true, quarter: true, label: true } },
      infoboxes: { orderBy: { sort: "asc" } },
      episodes: { orderBy: [{ type: "asc" }, { sort: "asc" }] },
      pvs: {
        where: { status: "confirmed" },
        orderBy: [{ type: "asc" }, { sequenceNo: "asc" }],
      },
      subjectPersons: {
        include: { person: { select: { name: true, type: true } } },
        orderBy: { sort: "asc" },
      },
      subjectCharacters: {
        include: { character: { select: { name: true } } },
        orderBy: { sort: "asc" },
      },
      relationsFrom: {
        include: { relatedSubject: { select: { id: true, name: true, nameCn: true } } },
        orderBy: { sort: "asc" },
      },
      relationsTo: {
        include: { subject: { select: { id: true, name: true, nameCn: true } } },
        orderBy: { sort: "asc" },
      },
      franchiseMembers: {
        include: { franchise: { select: { id: true, slug: true, name: true } } },
      },
    },
  });
  if (!s) return null;

  // 声优：按角色聚合
  const actorRows = await prisma.characterActor.findMany({
    where: { subjectId: id },
    include: { person: { select: { name: true } } },
  });
  const actorsByCharacter = new Map<string, string[]>();
  for (const row of actorRows) {
    const key = row.characterId.toString();
    const list = actorsByCharacter.get(key) ?? [];
    list.push(row.person.name);
    actorsByCharacter.set(key, list);
  }

  return {
    ...toCard(s),
    summary: s.summary,
    eps: s.eps,
    heroUrl: s.heroUrl,
    ratingRank: s.ratingRank,
    ratingCount: asCountRecord(s.ratingCount),
    collection: asCountRecord(s.collection),
    airTimezone: s.airTimezone,
    season: s.season ? toSeasonRef(s.season) : null,
    episodes: s.episodes.map((e) => ({
      id: e.id.toString(),
      type: e.type,
      sort: Number(e.sort),
      ep: e.ep == null ? null : String(Number(e.ep)),
      name: e.name,
      nameCn: e.nameCn,
      airdate: formatDate(e.airdate),
    })),
    pvs: s.pvs.map((p) => ({
      id: p.id.toString(),
      title: p.title,
      type: p.type,
      label: p.label,
      sequenceNo: p.sequenceNo,
      source: p.source,
      videoId: p.videoId,
      url: p.url,
      lang: p.lang,
      isPrimary: p.isPrimary,
    })),
    infoboxes: s.infoboxes.map((i) => ({ key: i.key, value: i.value })),
    staff: s.subjectPersons.map((sp) => ({
      relation: sp.relation,
      personName: sp.person.name,
      isCompany: sp.person.type === "company",
    })),
    characters: s.subjectCharacters.map((sc) => ({
      role: sc.role,
      name: sc.character.name,
      actors: actorsByCharacter.get(sc.characterId.toString()) ?? [],
    })),
    relationsFrom: s.relationsFrom.map((r) => ({
      relation: r.relation,
      id: r.relatedSubject.id.toString(),
      name: r.relatedSubject.name,
      nameCn: r.relatedSubject.nameCn,
    })),
    relationsTo: s.relationsTo.map((r) => ({
      relation: r.relation,
      id: r.subject.id.toString(),
      name: r.subject.name,
      nameCn: r.subject.nameCn,
    })),
    franchises: s.franchiseMembers.map((m) => ({
      id: m.franchise.id.toString(),
      slug: m.franchise.slug,
      name: m.franchise.name,
      seasonNo: m.seasonNo,
      partNo: m.partNo,
      isMain: m.isMain,
    })),
  };
}

/** Bangumi JSON（{"7": 123, ...} 或数组形态）统一为 Record<string, number> */
function asCountRecord(json: unknown): Record<string, number> | null {
  if (json == null || typeof json !== "object") return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(json as Record<string, unknown>)) {
    if (typeof v === "number") out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}
