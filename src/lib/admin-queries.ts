import { prisma } from "@/lib/prisma";
import type { ImportRowStatus } from "@prisma/client";
import { MEDIUM_LABEL, PV_TYPE_LABEL } from "@/lib/format";
import { parseBangumiState, type BangumiState } from "@/lib/import/match";

// ============ 后台数据查询（全部走真实数据，动态渲染，不经缓存） ============

export type AdminStats = {
  subjectTotal: number;
  subjectPublished: number;
  subjectReviewing: number;
  seasonTotal: number;
  batchTotal: number;
  stagingTodo: number;
  stagingInvalid: number;
};

export async function getAdminStats(): Promise<AdminStats> {
  const [
    subjectTotal,
    subjectPublished,
    subjectReviewing,
    seasonTotal,
    batchTotal,
    stagingTodo,
    stagingInvalid,
  ] = await Promise.all([
    prisma.subject.count(),
    prisma.subject.count({ where: { dataStatus: "published" } }),
    prisma.subject.count({
      where: { dataStatus: { in: ["draft", "reviewing"] } },
    }),
    prisma.season.count(),
    prisma.importBatch.count(),
    prisma.importStaging.count({
      where: { status: { in: ["pending", "valid"] } },
    }),
    prisma.importStaging.count({ where: { status: "invalid" } }),
  ]);
  return {
    subjectTotal,
    subjectPublished,
    subjectReviewing,
    seasonTotal,
    batchTotal,
    stagingTodo,
    stagingInvalid,
  };
}

export type BatchRow = {
  id: string;
  seasonLabel: string | null;
  filename: string | null;
  source: string;
  status: string;
  totalRows: number;
  successRows: number;
  skippedRows: number;
  failedRows: number;
  operator: string | null;
  createdAt: string;
};

function toBatchRow(r: {
  id: bigint;
  season: { label: string } | null;
  filename: string | null;
  source: string;
  status: string;
  totalRows: number;
  successRows: number;
  skippedRows: number;
  failedRows: number;
  operator: string | null;
  createdAt: Date;
}): BatchRow {
  return {
    id: r.id.toString(),
    seasonLabel: r.season?.label ?? null,
    filename: r.filename,
    source: r.source,
    status: r.status,
    totalRows: r.totalRows,
    successRows: r.successRows,
    skippedRows: r.skippedRows,
    failedRows: r.failedRows,
    operator: r.operator,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function getBatches(take = 50): Promise<BatchRow[]> {
  const rows = await prisma.importBatch.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      season: { select: { label: true } },
      filename: true,
      source: true,
      status: true,
      totalRows: true,
      successRows: true,
      skippedRows: true,
      failedRows: true,
      operator: true,
      createdAt: true,
    },
  });
  return rows.map(toBatchRow);
}

/** 创建批次表单的季度下拉选项（新在前） */
export async function getSeasonOptions(): Promise<{
  id: string;
  label: string;
}[]> {
  const seasons = await prisma.season.findMany({
    orderBy: [{ year: "desc" }, { quarter: "desc" }],
    take: 80,
    select: { id: true, label: true },
  });
  return seasons.map((s) => ({ id: s.id.toString(), label: s.label }));
}

// ============ 批次详情页 ============

export type BatchDetail = {
  id: string;
  seasonLabel: string | null;
  filename: string | null;
  source: string;
  status: string;
  totalRows: number;
  successRows: number;
  skippedRows: number;
  failedRows: number;
  operator: string | null;
  createdAt: string;
};

export async function getBatchDetail(id: bigint): Promise<BatchDetail | null> {
  const b = await prisma.importBatch.findUnique({
    where: { id },
    select: {
      id: true,
      season: { select: { label: true } },
      filename: true,
      source: true,
      status: true,
      totalRows: true,
      successRows: true,
      skippedRows: true,
      failedRows: true,
      operator: true,
      createdAt: true,
    },
  });
  if (!b) return null;
  return {
    id: b.id.toString(),
    seasonLabel: b.season?.label ?? null,
    filename: b.filename,
    source: b.source,
    status: b.status,
    totalRows: b.totalRows,
    successRows: b.successRows,
    skippedRows: b.skippedRows,
    failedRows: b.failedRows,
    operator: b.operator,
    createdAt: b.createdAt.toISOString(),
  };
}

export type StagingRowView = {
  id: string;
  rowNo: number;
  kind: "entry" | "pv";
  status: string;
  title: string;
  subtitle: string | null;
  extra: string | null;
  errors: string[];
  warnings: string[];
  raw: unknown;
  normalized: unknown;
  bangumi: BangumiState | null;
  matchNote: string | null;
};

export const STAGING_ROW_STATUSES = [
  "pending",
  "valid",
  "invalid",
  "imported",
  "skipped",
] as const;

function readNotes(value: unknown): { errors: string[]; warnings: string[] } {
  const asList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  if (typeof value !== "object" || value === null) return { errors: [], warnings: [] };
  const o = value as Record<string, unknown>;
  return { errors: asList(o.errors), warnings: asList(o.warnings) };
}

function toStagingRowView(r: {
  id: bigint;
  rowNo: number;
  rawRow: unknown;
  normalized: unknown;
  status: string;
  errors: unknown;
  bangumi: unknown;
  matchNote: string | null;
}): StagingRowView {
  const n = (r.normalized ?? {}) as Record<string, unknown>;
  const raw = (r.rawRow ?? {}) as Record<string, unknown>;
  const rec = (raw.record ?? {}) as Record<string, unknown>;
  const kind = n.kind === "pv" ? "pv" : "entry";

  let title = "—";
  let subtitle: string | null = null;
  let extra: string | null = null;
  if (kind === "entry") {
    title = String(n.name ?? rec["原名"] ?? "—");
    subtitle = (n.name_cn as string) ?? (rec["中文名"] as string) ?? null;
    const medium = typeof n.medium === "string" ? MEDIUM_LABEL[n.medium] : null;
    const episodes =
      typeof n.total_episodes === "number" ? `${n.total_episodes} 话` : null;
    extra =
      [medium, typeof n.date === "string" ? n.date : null, episodes]
        .filter(Boolean)
        .join(" · ") || null;
  } else {
    title = String(n.entry_name ?? rec["条目原名"] ?? "—");
    subtitle = (n.entry_name_cn as string) ?? (rec["条目中文名"] as string) ?? null;
    const pvType = typeof n.type === "string" ? PV_TYPE_LABEL[n.type] : null;
    extra =
      [
        pvType,
        typeof n.video_id === "string" ? n.video_id : null,
        n.is_primary === true ? "主 PV" : null,
      ]
        .filter(Boolean)
        .join(" · ") || null;
  }

  return {
    id: r.id.toString(),
    rowNo: r.rowNo,
    kind,
    status: r.status,
    title,
    subtitle,
    extra,
    ...readNotes(r.errors),
    raw: r.rawRow,
    normalized: r.normalized,
    bangumi: parseBangumiState(r.bangumi),
    matchNote: r.matchNote,
  };
}

/** 批次暂存行列表（可按状态筛选） */
export async function getStagingRows(
  batchId: bigint,
  status?: string,
): Promise<StagingRowView[]> {
  const rows = await prisma.importStaging.findMany({
    where: {
      batchId,
      ...(status
        ? { status: status as ImportRowStatus }
        : {}),
    },
    orderBy: { rowNo: "asc" },
    take: 500,
    select: {
      id: true,
      rowNo: true,
      rawRow: true,
      normalized: true,
      status: true,
      errors: true,
      bangumi: true,
      matchNote: true,
    },
  });
  return rows.map(toStagingRowView);
}

// ============ Bangumi 匹配统计 ============

export type BatchMatchStats = {
  entryTotal: number; // 有效条目行总数
  matched: number; // 已匹配
  suggestions: number; // 有建议候选待确认
  unmatched: number; // 未匹配（含无候选 / 失败）
};

/** 批次 Bangumi 匹配进度（仅统计有效条目行） */
export async function getBatchMatchStats(batchId: bigint): Promise<BatchMatchStats> {
  const rows = await prisma.importStaging.findMany({
    where: { batchId, status: "valid" },
    select: { normalized: true, bangumi: true },
    take: 500,
  });
  const stats: BatchMatchStats = { entryTotal: 0, matched: 0, suggestions: 0, unmatched: 0 };
  for (const r of rows) {
    const n = r.normalized as Record<string, unknown> | null;
    if (!n || n.kind !== "entry") continue;
    stats.entryTotal++;
    const state = parseBangumiState(r.bangumi);
    if (state?.matched) stats.matched++;
    else if (state?.suggestion) stats.suggestions++;
    else stats.unmatched++;
  }
  return stats;
}
