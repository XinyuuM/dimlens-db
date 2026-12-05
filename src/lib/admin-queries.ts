import { prisma } from "@/lib/prisma";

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
