// 后台查询层（§6.7）：不过滤 data_status，但列表必须带状态列
import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

// ---- 仪表盘（§8.2）----

export async function getDashboardStats() {
  const [stagingValid, pvCandidates, activeBatches, latestSyncs, recentChanges] =
    await Promise.all([
      prisma.importStaging.count({ where: { status: "valid" } }),
      prisma.pv.count({ where: { status: "candidate" } }),
      prisma.importBatch.count({ where: { status: { in: ["staged", "validating", "reviewing"] } } }),
      prisma.syncLog.findMany({ orderBy: { startedAt: "desc" }, take: 20 }),
      prisma.changeLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    ]);

  // 每任务取最新一条
  const seen = new Set<string>();
  const lastSyncs = latestSyncs.filter((s) => {
    if (seen.has(s.jobName)) return false;
    seen.add(s.jobName);
    return true;
  });

  // change_log 关联条目名（entity_type=subject 时）
  const subjectIds = recentChanges
    .filter((c) => c.entityType === "subject")
    .map((c) => c.entityId);
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({
        where: { id: { in: subjectIds } },
        select: { id: true, name: true, nameCn: true },
      })
    : [];
  const nameMap = new Map(subjects.map((s) => [s.id, s.nameCn || s.name]));

  return { stagingValid, pvCandidates, activeBatches, lastSyncs, recentChanges, nameMap };
}

// ---- 季度选项 ----

export function listSeasons() {
  return prisma.season.findMany({ orderBy: [{ year: "desc" }, { quarter: "desc" }] });
}

// ---- 导入批次（§8.3 / §8.4）----

const BATCH_STATUSES = [
  "created",
  "staged",
  "validating",
  "reviewing",
  "imported",
  "failed",
  "rolled_back",
] as const;

export async function listBatches(params: { status?: string; page?: number }) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = 20;
  const where: Prisma.ImportBatchWhereInput = {};
  if (params.status && (BATCH_STATUSES as readonly string[]).includes(params.status)) {
    where.status = params.status as (typeof BATCH_STATUSES)[number];
  }
  const [total, rows] = await Promise.all([
    prisma.importBatch.count({ where }),
    prisma.importBatch.findMany({
      where,
      include: { season: { select: { year: true, quarter: true, label: true } } },
      orderBy: { id: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { rows, total, page, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getBatchDetail(id: bigint) {
  const batch = await prisma.importBatch.findUnique({
    where: { id },
    include: { season: { select: { year: true, quarter: true, label: true } } },
  });
  if (!batch) return null;
  const rows = await prisma.importStaging.findMany({
    where: { batchId: id },
    orderBy: { rowNo: "asc" },
  });
  return { batch, rows };
}

// ---- 条目（§8.5 / §8.6）----

const SUBJECT_STATUSES = ["draft", "reviewing", "published", "hidden"] as const;
const MEDIUMS = ["tv", "movie", "ova", "ona", "special", "other"] as const;

export type AdminSubjectListParams = {
  q?: string;
  seasonId?: bigint;
  status?: string;
  medium?: string;
  page?: number;
};

export async function adminListSubjects(params: AdminSubjectListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = 20;
  const where: Prisma.SubjectWhereInput = {};
  if (params.q) {
    const q = params.q.trim();
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { nameCn: { contains: q } },
        { slug: { contains: q } },
      ];
    }
  }
  if (params.seasonId) where.seasonId = params.seasonId;
  if (params.status && (SUBJECT_STATUSES as readonly string[]).includes(params.status)) {
    where.dataStatus = params.status as (typeof SUBJECT_STATUSES)[number];
  }
  if (params.medium && (MEDIUMS as readonly string[]).includes(params.medium)) {
    where.medium = params.medium as (typeof MEDIUMS)[number];
  }

  const [total, rows] = await Promise.all([
    prisma.subject.count({ where }),
    prisma.subject.findMany({
      where,
      select: {
        id: true,
        slug: true,
        name: true,
        nameCn: true,
        coverUrl: true,
        medium: true,
        dataStatus: true,
        ratingScore: true,
        updatedAt: true,
        season: { select: { year: true, quarter: true, label: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { rows, total, page, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** 条目校对页全量数据（§8.6 六区块） */
export async function getSubjectAdmin(id: bigint) {
  const subject = await prisma.subject.findUnique({
    where: { id },
    include: {
      season: { select: { id: true, year: true, quarter: true, label: true } },
      aliases: { orderBy: { id: "asc" } },
      relationsFrom: {
        include: { relatedSubject: { select: { id: true, name: true, nameCn: true, slug: true } } },
        orderBy: { sort: "asc" },
      },
      relationsTo: {
        include: { subject: { select: { id: true, name: true, nameCn: true, slug: true } } },
        orderBy: { sort: "asc" },
      },
      franchiseMembers: {
        include: { franchise: { select: { id: true, slug: true, name: true } } },
      },
      pvs: {
        where: { status: { in: ["confirmed", "candidate"] } },
        orderBy: [{ type: "asc" }, { sequenceNo: "asc" }, { id: "asc" }],
      },
      episodes: {
        where: { type: { in: ["op", "ed"] } },
        select: { id: true, sort: true, ep: true, name: true, nameCn: true, type: true },
        orderBy: { sort: "asc" },
      },
      infoboxes: { orderBy: { sort: "asc" } },
    },
  });
  if (!subject) return null;

  const [overrides, changeLogs] = await Promise.all([
    prisma.fieldOverride.findMany({ where: { entityType: "subject", entityId: id } }),
    prisma.changeLog.findMany({
      where: { entityType: "subject", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return { subject, overrides, changeLogs };
}

/** 换绑 / 关系 / 封面选择的条目搜索（Action 内部调用） */
export function searchSubjectsAdmin(q: string, limit = 10) {
  const query = q.trim();
  if (!query) return Promise.resolve([]);
  return prisma.subject.findMany({
    where: {
      OR: [{ name: { contains: query } }, { nameCn: { contains: query } }],
    },
    select: { id: true, slug: true, name: true, nameCn: true, date: true, coverUrl: true },
    orderBy: [{ updatedAt: "desc" }],
    take: limit,
  });
}

// ---- 系列（§8.7）----

export function listFranchises() {
  return prisma.franchise.findMany({
    include: { _count: { select: { franchiseMembers: true } } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getFranchiseAdmin(id: bigint) {
  const franchise = await prisma.franchise.findUnique({
    where: { id },
    include: {
      coverSubject: { select: { id: true, name: true, nameCn: true, coverUrl: true } },
      franchiseMembers: {
        include: {
          subject: { select: { id: true, slug: true, name: true, nameCn: true, coverUrl: true, date: true } },
        },
        orderBy: { timelineOrder: "asc" },
      },
    },
  });
  return franchise;
}

// ---- PV 候选审核（§8.8）----

const PV_TYPES = ["pv", "teaser", "cm", "ncop", "nced", "interview", "special", "other"] as const;
const PV_STATUSES = ["candidate", "confirmed", "rejected"] as const;

export async function listPvQueue(params: { status?: string; type?: string; page?: number }) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = 50;
  const where: Prisma.PvWhereInput = {};
  if (params.status && (PV_STATUSES as readonly string[]).includes(params.status)) {
    where.status = params.status as (typeof PV_STATUSES)[number];
  } else {
    where.status = "candidate"; // 默认处理队列
  }
  if (params.type && (PV_TYPES as readonly string[]).includes(params.type)) {
    where.type = params.type as (typeof PV_TYPES)[number];
  }
  const [total, rows] = await Promise.all([
    prisma.pv.count({ where }),
    prisma.pv.findMany({
      where,
      include: {
        subject: {
          select: {
            id: true,
            slug: true,
            name: true,
            nameCn: true,
            episodes: { where: { type: { in: ["op", "ed"] } }, select: { id: true, type: true, sort: true, name: true } },
          },
        },
        episode: { select: { id: true, sort: true, ep: true, name: true, type: true } },
      },
      orderBy: [{ subjectId: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { rows, total, page, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

// ---- UP 主（§8.9）----

export function listUploaders() {
  return prisma.bilibiliUploader.findMany({ orderBy: { createdAt: "desc" } });
}

// ---- 同步状态（§8.11）----

const SYNC_JOBS = ["bangumi_rating", "bangumi_info", "calendar", "bilibili_pv"] as const;

export async function listSyncLogs(job?: string) {
  const where: Prisma.SyncLogWhereInput = {};
  if (job && (SYNC_JOBS as readonly string[]).includes(job)) {
    where.jobName = job;
  }
  return prisma.syncLog.findMany({ where, orderBy: { startedAt: "desc" }, take: 50 });
}

// ---- 公告管理（§8.10）----

export function listAnnouncementsAdmin() {
  return prisma.announcement.findMany({ orderBy: { updatedAt: "desc" } });
}

export function getAnnouncementAdmin(id: bigint) {
  return prisma.announcement.findUnique({ where: { id } });
}

// ---- 研究博文管理（§8.13）----

export function listResearchPostsAdmin() {
  return prisma.researchPost.findMany({ orderBy: { updatedAt: "desc" } });
}

export function getResearchPostAdmin(id: bigint) {
  return prisma.researchPost.findUnique({ where: { id } });
}

// ---- 博文管理（§8.14）----

export function listBlogPostsAdmin() {
  return prisma.blogPost.findMany({ orderBy: { updatedAt: "desc" } });
}

export function getBlogPostAdmin(id: bigint) {
  return prisma.blogPost.findUnique({ where: { id } });
}
