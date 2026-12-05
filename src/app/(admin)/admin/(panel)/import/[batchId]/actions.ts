"use server";

// 批次详情页 server actions：上传解析入库 / 重新校验 / 行跳过 / 回滚批次
// AI 写入合同：批次 + 行号唯一幂等；保留 raw_row；校验合法才置 valid（设计稿 4.12）

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-auth";
import { parseFiles, type InputFile } from "@/lib/import/parse";
import { promoteBatch, rollbackImported, recalcBatchStats } from "@/lib/import/promote";
import {
  buildStagingRows,
  revalidateRows,
  rawRowPayload,
  type StagingRowDraft,
} from "@/lib/import/validate";

type RowNotes = { errors: string[]; warnings: string[]; computed: "valid" | "invalid" };

async function requireAdmin() {
  const store = await cookies();
  if (!(await verifySessionToken(store.get(ADMIN_COOKIE)?.value))) {
    redirect("/admin/login");
  }
}

async function parseBatchId(formData: FormData): Promise<bigint | null> {
  const raw = String(formData.get("batchId") ?? "");
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

function revalidateBatch(batchId: bigint) {
  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  revalidatePath("/admin/pv");
}

function rowNotes(d: StagingRowDraft): RowNotes {
  return { errors: d.errors, warnings: d.warnings, computed: d.status };
}

export type PromoteState = { ok?: string; error?: string };

/** 确认入库：暂存行 → 核心表（单事务，可整体回滚） */
export async function promoteBatchAction(
  _prev: PromoteState,
  formData: FormData,
): Promise<PromoteState> {
  await requireAdmin();
  const batchId = await parseBatchId(formData);
  if (batchId === null) return { error: "批次不存在" };
  const result = await promoteBatch(batchId);
  if ("error" in result) return { error: result.error };
  revalidateBatch(batchId);
  return { ok: result.ok };
}

export type UploadState = { error?: string; ok?: string };

/** 上传收集表 → 解析 → 归一化校验 → 幂等写入 import_staging → 回写批次统计 */
export async function uploadStagingAction(
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  await requireAdmin();
  const batchId = await parseBatchId(formData);
  if (batchId === null) return { error: "批次不存在" };

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true, filename: true, season: { select: { year: true, quarter: true } } },
  });
  if (!batch) return { error: "批次不存在" };
  if (batch.status === "imported") return { error: "批次已入库，不能再上传文件" };

  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "请选择收集表文件（xlsx 或 CSV）" };
  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  if (totalBytes > 10 * 1024 * 1024) return { error: "文件总大小超过 10MB 上限" };

  const inputs: InputFile[] = await Promise.all(
    files.map(async (f) => ({ name: f.name, buffer: Buffer.from(await f.arrayBuffer()) })),
  );

  let tables;
  try {
    tables = await parseFiles(inputs);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "解析失败" };
  }
  if (!tables.entries) {
    return {
      error:
        "缺少「条目」表：xlsx 需包含「条目」Sheet；CSV 需上传表头含「原名」的文件（PV清单为另一个文件或 Sheet）",
    };
  }

  const batchSeason = batch.season
    ? { year: batch.season.year, quarter: batch.season.quarter }
    : null;
  let drafts: StagingRowDraft[];
  try {
    drafts = buildStagingRows(tables, batchSeason);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "数据行构建失败" };
  }
  if (drafts.length === 0) return { error: "未读取到任何数据行" };

  const filename = files.map((f) => f.name).join(" + ");

  try {
    await prisma.$transaction(async (tx) => {
      // 幂等覆盖：按 (batch, rowNo) upsert；清理本次未覆盖的多余行
      await tx.importStaging.deleteMany({
        where: { batchId, rowNo: { gt: drafts.length } },
      });
      for (const d of drafts) {
        const data = {
          rawRow: rawRowPayload(d.kind, filename, d.record) as Prisma.InputJsonValue,
          normalized: (d.normalized as Prisma.InputJsonValue) ?? Prisma.DbNull,
          status: d.status,
          errors: rowNotes(d),
          subjectId: null,
          matchScore: null,
          matchNote: null,
        };
        await tx.importStaging.upsert({
          where: { batchId_rowNo: { batchId, rowNo: d.rowNo } },
          update: data,
          create: { batchId, rowNo: d.rowNo, ...data },
        });
      }
      await tx.importBatch.update({
        where: { id: batchId },
        data: {
          status: "staged",
          filename: batch.filename ?? filename,
          totalRows: drafts.length,
          successRows: drafts.filter((d) => d.status === "valid").length,
          failedRows: drafts.filter((d) => d.status === "invalid").length,
          skippedRows: 0,
        },
      });
    });
  } catch (e) {
    return {
      error: `写入暂存表失败：${e instanceof Error ? e.message : "未知错误"}`,
    };
  }

  revalidateBatch(batchId);
  const valid = drafts.filter((d) => d.status === "valid").length;
  return {
    ok: `已写入 ${drafts.length} 行：有效 ${valid}，失败 ${drafts.length - valid}`,
  };
}

/** 重新校验：按已存 raw_row 重算全部行（保留人工「跳过」标记） */
export async function validateBatchAction(formData: FormData) {
  await requireAdmin();
  const batchId = await parseBatchId(formData);
  if (batchId === null) return;

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true, season: { select: { year: true, quarter: true } } },
  });
  if (!batch || batch.status === "imported") return;

  const existing = await prisma.importStaging.findMany({
    where: { batchId },
    orderBy: { rowNo: "asc" },
    select: { rowNo: true, rawRow: true, status: true },
  });
  if (existing.length === 0) return;

  const batchSeason = batch.season
    ? { year: batch.season.year, quarter: batch.season.quarter }
    : null;
  const drafts = revalidateRows(
    existing.map((r) => ({ rowNo: r.rowNo, raw: r.rawRow })),
    batchSeason,
  );
  const skippedRows = new Set(
    existing.filter((r) => r.status === "skipped").map((r) => r.rowNo),
  );

  await prisma.$transaction(async (tx) => {
    for (const d of drafts) {
      await tx.importStaging.update({
        where: { batchId_rowNo: { batchId, rowNo: d.rowNo } },
        data: {
          normalized: (d.normalized as Prisma.InputJsonValue) ?? Prisma.DbNull,
          status: skippedRows.has(d.rowNo) ? "skipped" : d.status,
          errors: rowNotes(d),
        },
      });
    }
    await tx.importBatch.update({
      where: { id: batchId },
      data: { status: "staged" },
    });
    await recalcBatchStats(tx, batchId);
  });

  revalidateBatch(batchId);
}

/** 行级「忽略 / 恢复」：忽略只改状态；恢复取回校验结果（computed） */
export async function setRowSkipAction(formData: FormData) {
  await requireAdmin();
  const batchId = await parseBatchId(formData);
  const rowIdRaw = String(formData.get("rowId") ?? "");
  let rowId: bigint;
  try {
    rowId = BigInt(rowIdRaw);
  } catch {
    return;
  }
  if (batchId === null) return;

  const row = await prisma.importStaging.findUnique({ where: { id: rowId } });
  if (!row || row.batchId !== batchId || row.status === "imported") return;

  if (row.status !== "skipped") {
    await prisma.importStaging.update({
      where: { id: rowId },
      data: { status: "skipped" },
    });
  } else {
    const notes = row.errors;
    const computed =
      typeof notes === "object" && notes !== null
        ? (notes as Record<string, unknown>).computed
        : undefined;
    const status = computed === "invalid" ? "invalid" : "valid";
    await prisma.importStaging.update({
      where: { id: rowId },
      data: { status },
    });
  }
  await prisma.$transaction(async (tx) => {
    await recalcBatchStats(tx, batchId);
  });

  revalidateBatch(batchId);
}

/** 回滚批次：暂存态清空暂存行；已入库批次删除本批新建条目与 PV 并退回 valid */
export async function rollbackBatchAction(formData: FormData) {
  await requireAdmin();
  const batchId = await parseBatchId(formData);
  if (batchId === null) return;

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  if (!batch) return;

  if (batch.status === "imported") {
    const result = await rollbackImported(batchId);
    if ("error" in result) return;
    revalidateBatch(batchId);
    return;
  }

  await prisma.$transaction([
    prisma.importStaging.deleteMany({ where: { batchId } }),
    prisma.importBatch.update({
      where: { id: batchId },
      data: {
        status: "rolled_back",
        totalRows: 0,
        successRows: 0,
        skippedRows: 0,
        failedRows: 0,
        finishedAt: null,
      },
    }),
  ]);

  revalidateBatch(batchId);
}
