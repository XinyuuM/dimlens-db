"use server";

// 导入批次 Action（§8.3 / §8.4 / §9.1 状态机）：
// created --上传--> staged --校验--> reviewing --提升--> imported --发布--> 公开
// 任意失败 → failed；imported → 回滚（危险）→ rolled_back
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";
import { quarterWord } from "@/lib/format";
import { romanizeSlug, slugHasLetter } from "@/lib/slug";
import {
  MAX_FILE_BYTES,
  parseCsv,
  parsePvCsv,
  parseXlsx,
  validateNormalized,
  type NormalizedRow,
  type PvHint,
} from "./sheet";

type Msg = ActionResult<string>;

// ---------- 工具 ----------

/** Json 列只接受纯 JSON 值：剥离 Date 等非可序列化对象 */
function jsonSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function timeToDate(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date((h * 60 + m) * 60000);
}

function dateOrIso(v: unknown): Date | null {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(`${v.slice(0, 10)}T00:00:00Z`);
  if (v instanceof Date) return v;
  return null;
}

/** 冲突时追加 -2/-3… 后缀保证 slug 唯一 */
async function ensureUniqueSlug(
  tx: { subject: { findMany: (args: object) => Promise<{ slug: string }[]> } },
  base: string,
): Promise<string> {
  const clean = base || "subject";
  const rows = await tx.subject.findMany({
    where: { slug: { startsWith: clean } },
    select: { slug: true },
  });
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(clean)) return clean;
  let i = 2;
  while (taken.has(`${clean}-${i}`)) i += 1;
  return `${clean}-${i}`;
}

/** normalized → subject 可更新字段（仅收集表提供的字段） */
function buildPatch(n: NormalizedRow): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  if (n.name) p.name = n.name;
  if (n.name_cn) p.nameCn = n.name_cn;
  if (n.summary) p.summary = n.summary;
  if (n.cover_url) p.coverUrl = n.cover_url;
  if (n.hero_url) p.heroUrl = n.hero_url;
  if (n.eps != null) p.eps = n.eps;
  if (n.total_episodes != null) p.totalEpisodes = n.total_episodes;
  if (n.date) p.date = new Date(`${n.date}T00:00:00Z`);
  if (n.platform) p.platform = n.platform.slice(0, 255);
  if (n.air_weekday != null) p.airWeekday = n.air_weekday;
  if (n.air_time) p.airTime = timeToDate(n.air_time);
  return p;
}

const PATCH_FIELD_MAP: Record<string, (v: unknown) => unknown> = {
  name: (v) => String(v),
  nameCn: (v) => String(v),
  summary: (v) => String(v),
  coverUrl: (v) => String(v),
  heroUrl: (v) => String(v),
  eps: (v) => Number(v),
  totalEpisodes: (v) => Number(v),
  platform: (v) => String(v),
  airWeekday: (v) => Number(v),
  date: (v) => dateOrIso(v),
  airTime: (v) => {
    if (typeof v === "string" && /^\d{1,2}:\d{2}/.test(v)) return timeToDate(v.slice(0, 5));
    if (typeof v === "number") return new Date(v);
    return null;
  },
};

/** 更新前快照（回滚用）：仅收集表可覆盖字段 */
function snapshotBefore(subject: Record<string, unknown>): Record<string, unknown> {
  const keys = ["name", "nameCn", "summary", "coverUrl", "heroUrl", "eps", "totalEpisodes", "platform", "airWeekday", "date", "airTime"];
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = subject[k];
    if (v !== undefined) out[k] = v instanceof Date ? v.toISOString() : v;
  }
  return out;
}

/** 首播日期 → 放送季度：冬 1–3 / 春 4–6 / 夏 7–9 / 秋 10–12 月；
 *  12 月首播归入次年 Q1（冬番按放送年度标记，2026-12-31 → 2027 冬），与 2019–2025 历史条目一致 */
function seasonOfDate(dateStr: string): { year: number; quarter: number } | null {
  const [y, m] = dateStr.split("-").map(Number);
  if (!y || !m) return null;
  if (m === 12) return { year: y + 1, quarter: 1 };
  return { year: y, quarter: m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4 };
}

/** 按日期解析季度：seed 2020–2035 缺失时补建 */
async function resolveSeason(
  tx: Prisma.TransactionClient,
  dateStr: string,
): Promise<bigint | null> {
  const season = seasonOfDate(dateStr);
  if (!season) return null;
  const { year: y, quarter } = season;
  const found = await tx.season.findUnique({ where: { year_quarter: { year: y, quarter } } });
  if (found) return found.id;
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const endDate = new Date(Date.UTC(y, endMonth, 0));
  const created = await tx.season.create({
    data: {
      year: y,
      quarter,
      label: `${y}年${quarterWord(quarter)}季`,
      startDate: new Date(Date.UTC(y, startMonth - 1, 1)),
      endDate,
    },
  });
  return created.id;
}

// ---------- 批次创建（§8.3）----------

// 「YYYY 季」标签与季度起止日期推导（quarter: 1冬 2春 3夏 4秋）
const QUARTER_NAME = ["", "冬", "春", "夏", "秋"] as const;

export async function createBatchAction(
  _prev: Msg | null,
  formData: FormData,
): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const yearRaw = String(formData.get("year") ?? "");
  const quarterRaw = String(formData.get("quarter") ?? "");
  const source = String(formData.get("source") ?? "ai");
  const filename = String(formData.get("filename") ?? "").trim() || null;

  const fieldErrors: Record<string, string> = {};
  const year = Number(yearRaw);
  const quarter = Number(quarterRaw);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    fieldErrors.year = "年份须为 2000–2100 的整数";
  }
  if (![1, 2, 3, 4].includes(quarter)) {
    fieldErrors.quarter = "请选择季度";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return actionErr("validation", "表单校验未通过", fieldErrors);
  }
  if (!["ai", "manual", "mixed"].includes(source)) {
    return actionErr("validation", "来源无效");
  }

  // 季度不存在时自动创建（label「YYYY 季」+ 该季首尾日期），不再依赖 seed 预置
  const label = `${year} ${QUARTER_NAME[quarter]}`;
  const startDate = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
  const endDate = new Date(Date.UTC(year, quarter * 3, 0));
  const season = await prisma.season.upsert({
    where: { year_quarter: { year, quarter } },
    update: {},
    create: { year, quarter, label, startDate, endDate },
  });

  const batch = await prisma.importBatch.create({
    data: {
      seasonId: season.id,
      source: source as "ai" | "manual" | "mixed",
      filename,
      status: "created",
      operator: "admin",
    },
  });
  await writeChangeLog(prisma, {
    entityType: "import_batch",
    entityId: batch.id,
    action: "create",
    diff: { season: season.label, source },
  });
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  redirect(`/admin/import/${batch.id}`);
}

// ---------- 上传收集表（§8.4 幂等上传）----------

export async function uploadSheetAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchIdRaw = String(formData.get("batchId") ?? "");
  if (!/^\d+$/.test(batchIdRaw)) return actionErr("validation", "批次无效");
  const batchId = BigInt(batchIdRaw);

  const sheet = formData.get("sheet");
  const pvCsv = formData.get("pvCsv");
  if (!(sheet instanceof File) || sheet.size === 0) {
    return actionErr("validation", "请选择收集表文件（.xlsx 或条目 .csv）", { sheet: "必填" });
  }
  if (sheet.size > MAX_FILE_BYTES) return actionErr("validation", "文件超过 10MB 上限");
  const pvCsvFile = pvCsv instanceof File && pvCsv.size > 0 ? pvCsv : null;
  if (pvCsvFile && pvCsvFile.size > MAX_FILE_BYTES) return actionErr("validation", "PV 清单超过 10MB 上限");

  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (!["created", "staged", "reviewing"].includes(batch.status)) {
    return actionErr("conflict", `当前状态（${batch.status}）不允许上传，仅 created / staged / reviewing 可重传`);
  }

  // 解析主收集表
  const buf = Buffer.from(await sheet.arrayBuffer());
  const isXlsx = /\.xlsx$/i.test(sheet.name);
  const isCsv = /\.csv$/i.test(sheet.name);
  if (!isXlsx && !isCsv) return actionErr("validation", "仅支持 .xlsx 或 .csv");
  const parsed = isXlsx ? parseXlsx(buf) : parseCsv(buf);
  if (!parsed.ok) return actionErr("validation", parsed.message);

  // PV 清单 CSV（可选）：hints 并入宿主行，无法归属 → 孤儿行
  const orphanErrors: string[] = [];
  if (pvCsvFile) {
    const pv = parsePvCsv(Buffer.from(await pvCsvFile.arrayBuffer()));
    orphanErrors.push(...pv.orphans);
    for (const hint of pv.hints) {
      const h = hint as PvHint & { _host?: string; _bgm?: number };
      const hostRow = parsed.rows.find(
        (r) =>
          r.normalized &&
          ((h._host && r.normalized.name === h._host) ||
            (h._bgm != null && r.normalized.bangumi_id === h._bgm)),
      );
      if (hostRow?.normalized) {
        hostRow.normalized.pv_hints.push({
          title: h.title,
          type: h.type,
          video_id: h.video_id,
          source: h.source,
          url: h.url,
          label: h.label,
          sequence_no: h.sequence_no,
        });
      } else {
        parsed.rows.push({ rowNo: 0, raw: { PV: h.title }, normalized: null });
      }
    }
  }

  // 重新编号孤儿行（追加到尾部）
  let orphanNo = 100000;
  for (const r of parsed.rows) {
    if (r.rowNo === 0) {
      r.rowNo = orphanNo;
      orphanNo += 1;
    }
  }

  await prisma.$transaction(async (tx) => {
    // 幂等：整批重建（(batch_id, row_no) 覆盖语义，且不残留旧行）
    await tx.importStaging.deleteMany({ where: { batchId } });
    await tx.importStaging.createMany({
      data: parsed.rows.map((r) => ({
        batchId,
        rowNo: r.rowNo,
        rawRow: jsonSafe(r.raw) as Prisma.InputJsonValue,
        normalized: r.normalized ? (jsonSafe(r.normalized) as Prisma.InputJsonValue) : Prisma.JsonNull,
        status: "pending" as const,
        errors: r.normalized ? undefined : [{ code: "pv_orphan", message: "PV 行无法归属到任何条目行" }],
      })),
    });
    await tx.importBatch.update({
      where: { id: batchId },
      data: {
        status: "staged",
        filename: sheet.name,
        totalRows: parsed.rows.length,
        successRows: 0,
        skippedRows: 0,
        failedRows: orphanErrors.length + parsed.rows.filter((r) => !r.normalized).length,
        stats: {
          uploadedAt: new Date().toISOString(),
          rows: parsed.rows.length,
          pvHints: parsed.rows.reduce((acc, r) => acc + (r.normalized?.pv_hints.length ?? 0), 0),
          orphans: orphanErrors.length,
        },
        operator: "admin",
      },
    });
    await writeChangeLog(tx, {
      entityType: "import_batch",
      entityId: batchId,
      action: "update",
      diff: { op: "upload", filename: sheet.name, rows: parsed.rows.length },
      batchId,
    });
  });

  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  return actionOk(`已上传 ${parsed.rows.length} 行，批次进入 staged 状态`);
}

// ---------- 校验（staged → reviewing）----------

export async function validateBatchAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchId = BigInt(String(formData.get("batchId") ?? "0"));
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (!["staged", "reviewing"].includes(batch.status)) {
    return actionErr("conflict", "仅 staged / reviewing 状态可执行校验");
  }

  const rows = await prisma.importStaging.findMany({ where: { batchId } });
  let invalid = 0;
  const updates: {
    id: bigint;
    status: "valid" | "invalid";
    errors?: { code: string; message: string }[] | null;
  }[] = [];
  for (const row of rows) {
    if (row.status === "skipped" || row.status === "imported") continue;
    const n = row.normalized as unknown as NormalizedRow | null;
    const errors = n ? validateNormalized(n) : [{ code: "pv_orphan", message: "PV 行无法归属到任何条目行" }];
    if (errors.length > 0) {
      invalid += 1;
      updates.push({ id: row.id, status: "invalid", errors });
    } else {
      updates.push({ id: row.id, status: "valid", errors: null });
    }
  }
  await prisma.$transaction([
    ...updates.map((u) =>
      prisma.importStaging.update({
        where: { id: u.id },
        data: { status: u.status, errors: u.errors ?? undefined },
      }),
    ),
    prisma.importBatch.update({
      where: { id: batchId },
      data: {
        status: "reviewing",
        successRows: rows.length - invalid,
        failedRows: invalid,
        stats: jsonSafe({ ...(batch.stats as object), validatedAt: new Date().toISOString(), invalid }),
      },
    }),
    prisma.changeLog.create({
      data: {
        entityType: "import_batch",
        entityId: batchId,
        action: "update",
        diff: { op: "validate", invalid, total: rows.length },
        batchId,
        operator: "admin",
      },
    }),
  ]);

  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  return actionOk(`校验完成：${rows.length - invalid} 行有效、${invalid} 行无效`);
}

// ---------- 自动匹配（§8.4 Bangumi ID > 原名+日期 > 原名 > 别名）----------

export async function autoMatchBatchAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchId = BigInt(String(formData.get("batchId") ?? "0"));
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (batch.status !== "reviewing" && batch.status !== "staged") {
    return actionErr("conflict", "仅 staged / reviewing 状态可执行自动匹配");
  }

  const rows = await prisma.importStaging.findMany({
    where: { batchId, status: "valid", subjectId: null },
  });

  let matched = 0;
  const txOps: ReturnType<typeof prisma.importStaging.update>[] = [];
  for (const row of rows) {
    const n = row.normalized as unknown as NormalizedRow | null;
    if (!n) continue;

    let subject: { id: bigint; name: string } | null = null;
    let score = "0";
    let note = "";

    // 1. Bangumi ID 精确命中
    if (n.bangumi_id != null) {
      const ext = await prisma.externalIdMap.findFirst({
        where: { source: "bangumi", entityType: "subject", externalId: String(n.bangumi_id) },
        select: { entityId: true },
      });
      if (ext) {
        const s = await prisma.subject.findUnique({
          where: { id: ext.entityId },
          select: { id: true, name: true },
        });
        if (s) {
          subject = s;
          score = "1.000";
          note = "Bangumi ID 精确命中";
        }
      }
    }

    // 2. 原名 + 首播日期
    if (!subject && n.name && n.date) {
      const d = new Date(`${n.date}T00:00:00Z`);
      const s = await prisma.subject.findFirst({
        where: {
          OR: [{ name: n.name }, { nameCn: n.name }],
          date: { gte: new Date(d.getTime() - 7 * 86400000), lte: new Date(d.getTime() + 7 * 86400000) },
        },
        select: { id: true, name: true },
      });
      if (s) {
        subject = s;
        score = "0.900";
        note = "原名命中且日期 ±7 天内";
      }
    }

    // 3. 仅原名
    if (!subject && n.name) {
      const s = await prisma.subject.findFirst({
        where: { OR: [{ name: n.name }, { nameCn: n.name }] },
        select: { id: true, name: true },
      });
      if (s) {
        subject = s;
        score = "0.700";
        note = "原名命中（未校验日期）";
      }
    }

    // 4. 别名
    if (!subject && n.aliases.length > 0) {
      const aliasRow = await prisma.subjectAlias.findFirst({
        where: { alias: { in: n.aliases } },
        select: { subject: { select: { id: true, name: true } } },
      });
      if (aliasRow) {
        subject = aliasRow.subject;
        score = "0.600";
        note = "别名命中";
      }
    }

    if (subject) {
      matched += 1;
      txOps.push(
        prisma.importStaging.update({
          where: { id: row.id },
          data: { subjectId: subject.id, matchScore: score, matchNote: note },
        }),
      );
    }
  }

  await prisma.$transaction([
    ...txOps,
    prisma.importBatch.update({
      where: { id: batchId },
      data: { status: "reviewing", stats: jsonSafe({ ...(batch.stats as object), autoMatched: matched, autoMatchedAt: new Date().toISOString() }) },
    }),
    prisma.changeLog.create({
      data: {
        entityType: "import_batch",
        entityId: batchId,
        action: "update",
        diff: { op: "auto_match", matched, candidates: rows.length },
        batchId,
        operator: "admin",
      },
    }),
  ]);

  revalidatePath(`/admin/import/${batchId}`);
  return actionOk(`自动匹配完成：${matched}/${rows.length} 行命中建议`);
}

// ---------- 行级复核操作 ----------

function revalidateBatch(batchId: bigint) {
  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin");
}

export async function confirmRowMatchAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const rowId = BigInt(String(formData.get("stagingId") ?? "0"));
  const subjectIdRaw = String(formData.get("subjectId") ?? "");
  const row = await prisma.importStaging.findUnique({ where: { id: rowId } });
  if (!row || row.status === "imported") return;

  if (/^\d+$/.test(subjectIdRaw)) {
    await prisma.importStaging.update({
      where: { id: rowId },
      data: {
        subjectId: BigInt(subjectIdRaw),
        matchScore: "1.000", // 人工指定 = 最高置信，promote 时不做低分拦截
        matchNote: `${row.matchNote ?? "人工指定"}（人工确认）`.slice(0, 255),
      },
    });
  } else {
    // 仅确认现有建议
    await prisma.importStaging.update({
      where: { id: rowId },
      data: { matchScore: "1.000", matchNote: `${row.matchNote ?? "确认建议"}（人工确认）`.slice(0, 255) },
    });
  }
  revalidateBatch(row.batchId);
}

export async function markRowNewAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const rowId = BigInt(String(formData.get("stagingId") ?? "0"));
  const row = await prisma.importStaging.findUnique({ where: { id: rowId } });
  if (!row || row.status === "imported") return;
  await prisma.importStaging.update({
    where: { id: rowId },
    data: { subjectId: null, matchScore: null, matchNote: "人工标记：新建条目" },
  });
  revalidateBatch(row.batchId);
}

export async function skipRowAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const rowId = BigInt(String(formData.get("stagingId") ?? "0"));
  const row = await prisma.importStaging.findUnique({ where: { id: rowId } });
  if (!row || row.status === "imported") return;
  await prisma.importStaging.update({
    where: { id: rowId },
    data: { status: row.status === "skipped" ? "valid" : "skipped" },
  });
  revalidateBatch(row.batchId);
}

// ---------- 提升入库（§9.1 七步）----------

export async function promoteBatchAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchId = BigInt(String(formData.get("batchId") ?? "0"));
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (batch.status !== "reviewing") return actionErr("conflict", "仅 reviewing 状态可提升入库");

  const rows = await prisma.importStaging.findMany({ where: { batchId, status: "valid" } });
  const rowSubjectIds = rows.map((r) => r.subjectId).filter((v): v is bigint => v != null);
  const locked = new Set(
    (
      await prisma.fieldOverride.findMany({
        where: { entityType: "subject", entityId: { in: rowSubjectIds }, isLocked: true },
        select: { entityId: true, fieldName: true },
      })
    ).map((o) => `${o.entityId}:${o.fieldName}`),
  );

  const failedRowIds: bigint[] = [];
  const promotedSubjectIds: string[] = [];
  let inserted = 0;
  let updated = 0;
  let skippedLowScore = 0;

  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      const n = row.normalized as unknown as NormalizedRow | null;
      if (!n) continue;
      try {
        const patch = buildPatch(n);
        let subjectId: bigint;

        if (row.subjectId) {
          // ---- 低分拦截：仅原名/别名命中（<0.9）疑似同系列不同放送期，不自动更新，转人工 ----
          const score = row.matchScore == null ? null : Number(row.matchScore);
          if (score != null && score < 0.9) {
            skippedLowScore += 1;
            await tx.importStaging.update({
              where: { id: row.id },
              data: {
                status: "skipped",
                errors: [
                  {
                    code: "low_score_skipped",
                    message: `匹配分 ${score.toFixed(3)} < 0.9：疑似同系列不同放送期，已跳过待人工确认`,
                  },
                ],
              },
            });
            continue;
          }

          // ---- update 分支：仅覆盖未锁定且值变化的字段 ----
          const subject = await tx.subject.findUnique({ where: { id: row.subjectId } });
          if (!subject) throw new Error("绑定的条目不存在");
          subjectId = subject.id;
          const before = snapshotBefore(subject as unknown as Record<string, unknown>);
          const after: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(patch)) {
            if (locked.has(`${subject.id}:${k}`)) continue;
            const cur = (subject as unknown as Record<string, unknown>)[k];
            const same =
              cur instanceof Date && v instanceof Date
                ? cur.getTime() === v.getTime()
                : (cur ?? null) === v || String(cur ?? "") === String(v ?? "");
            if (!same) {
              after[k] = v instanceof Date ? v.toISOString() : v;
            }
          }

          // ---- 跨季迁移：条目跟随最新放送期（date 同步为最新开播日，旧季度页不再显示）----
          // 季度按首播日期推导：12 月首播归次年 Q1，1 月新番不会被拖回上一年秋
          if (n.date) {
            const targetSeasonId = await resolveSeason(tx, n.date);
            if (targetSeasonId && targetSeasonId !== subject.seasonId) {
              const [fromSeason, toSeason] = await Promise.all([
                subject.seasonId
                  ? tx.season.findUnique({ where: { id: subject.seasonId }, select: { label: true } })
                  : Promise.resolve(null),
                tx.season.findUnique({ where: { id: targetSeasonId }, select: { label: true } }),
              ]);
              const history = Array.isArray(subject.seasonHistory)
                ? [...(subject.seasonHistory as unknown[])]
                : [];
              history.push({
                from: subject.seasonId ? subject.seasonId.toString() : null,
                to: targetSeasonId.toString(),
                fromLabel: fromSeason?.label ?? null,
                toLabel: toSeason?.label ?? null,
                at: new Date().toISOString(),
                batch: batchId.toString(),
              });
              after.seasonId = targetSeasonId.toString();
              after.seasonHistory = history;
            }
          }

          if (Object.keys(after).length > 0) {
            await tx.subject.update({
              where: { id: subject.id },
              data: jsonSafe(after) as never,
            });
          }
          // 更新分支不写外部 ID 映射：绑定条目的 ID 归属已定，收集表 ID 可能是系列/另一期的 ID
          await attachDerived(tx, subject.id, n, false);
          await writeChangeLog(tx, {
            entityType: "subject",
            entityId: subject.id,
            action: "promote",
            diff: { mode: "update", before: jsonSafe(before), after: jsonSafe(after), pvIds: [] },
            batchId,
          });
          updated += 1;
        } else {
          // ---- insert 分支：新建 draft 条目 ----
          // §9.5 slug：原名罗马字优先；纯中/日文或只剩数字时回退数字 ID（插入后用自增 id 回写）
          const romaji = romanizeSlug(n.name);
          const useRomaji = slugHasLetter(romaji);
          const pendingSlug = useRomaji
            ? await ensureUniqueSlug(tx, romaji)
            : `__pending_${crypto.randomUUID().slice(0, 8)}`;
          // 季度归属以批次目标季度为准（12 月首播的 1 月新番与按日期推导一致，同归次年 Q1）；未绑定季度的批次再按行日期推导
          const seasonId = batch.seasonId ?? (n.date ? await resolveSeason(tx, n.date) : null);
          const subject = await tx.subject.create({
            data: {
              slug: pendingSlug,
              medium: (n.medium || "other") as "tv" | "movie" | "ova" | "ona" | "special" | "other",
              name: n.name,
              nameCn: n.name_cn,
              summary: n.summary,
              date: n.date ? new Date(`${n.date}T00:00:00Z`) : null,
              platform: n.platform?.slice(0, 255),
              eps: n.eps,
              totalEpisodes: n.total_episodes,
              coverUrl: n.cover_url,
              heroUrl: n.hero_url,
              seasonId,
              airWeekday: n.air_weekday,
              airTime: n.air_time ? timeToDate(n.air_time) : null,
              dataStatus: "draft",
            },
          });
          let slug = pendingSlug;
          if (!useRomaji) {
            slug = await ensureUniqueSlug(tx, subject.id.toString()); // "84"；被人工占用时追加 -2
            await tx.subject.update({ where: { id: subject.id }, data: { slug } });
          }
          subjectId = subject.id;
          await attachDerived(tx, subject.id, n);
          await writeChangeLog(tx, {
            entityType: "subject",
            entityId: subject.id,
            action: "promote",
            diff: { mode: "insert", slug, name: n.name, subjectId: subject.id.toString(), pvIds: [] },
            batchId,
          });
          inserted += 1;
        }
        promotedSubjectIds.push(subjectId.toString());
        await tx.importStaging.update({
          where: { id: row.id },
          data: { status: "imported", subjectId, errors: Prisma.JsonNull },
        });
      } catch (e) {
        // 冲突：行回 valid + errors 记录，不阻塞其他行
        failedRowIds.push(row.id);
        await tx.importStaging.update({
          where: { id: row.id },
          data: {
            errors: [{ code: "promote_failed", message: e instanceof Error ? e.message : "提升失败" }],
          },
        });
      }
    }

    await tx.importBatch.update({
      where: { id: batchId },
      data: {
        status: failedRowIds.length > 0 ? "failed" : "imported",
        finishedAt: new Date(),
        successRows: inserted + updated,
        skippedRows: skippedLowScore,
        failedRows: failedRowIds.length,
        stats: jsonSafe({
          ...(batch.stats as object),
          promotedAt: new Date().toISOString(),
          inserted,
          updated,
          failedRowNos: failedRowIds.length,
        }),
      },
    });
    await writeChangeLog(tx, {
      entityType: "import_batch",
      entityId: batchId,
      action: "promote",
      diff: { inserted, updated, skippedLowScore, failed: failedRowIds.length },
      batchId,
    });
    // 整批逐行处理远超默认 5s 交互事务超时，放宽上限
  }, { timeout: 120_000, maxWait: 10_000 });

  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  revalidatePath("/admin/subjects");
  return failedRowIds.length > 0
    ? actionErr("conflict", `提升完成但有 ${failedRowIds.length} 行失败，批次标记为 failed`)
    : actionOk(
        skippedLowScore > 0
          ? `提升完成：新建 ${inserted} 条、更新 ${updated} 条；另有 ${skippedLowScore} 行低分匹配已跳过（疑似跨季同名系列，需人工确认）`
          : `提升完成：新建 ${inserted} 条、更新 ${updated} 条`,
      );
}

/** 别名 / Bangumi 外部 ID / 制作公司 / PV hints 挂到条目（insert 与 update 共用） */
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function attachDerived(tx: Tx, subjectId: bigint, n: NormalizedRow, bindExternal = true): Promise<number[]> {
  const pvIds: number[] = [];

  if (n.aliases.length > 0) {
    await tx.subjectAlias.createMany({
      data: n.aliases.map((a) => ({ subjectId, alias: a.slice(0, 191), source: "import" as const })),
      skipDuplicates: true,
    });
  }

  // 外部 ID 仅在新建条目时绑定：更新分支绑定的条目 ID 归属已定，
  // 收集表 ID 可能是同系列另一期/总条目的 ID，强绑会污染后续匹配
  if (bindExternal && n.bangumi_id != null) {
    await tx.externalIdMap.upsert({
      where: {
        source_entityType_externalId: {
          source: "bangumi",
          entityType: "subject",
          externalId: String(n.bangumi_id),
        },
      },
      create: { source: "bangumi", entityType: "subject", externalId: String(n.bangumi_id), entityId: subjectId },
      update: { entityId: subjectId },
    });
  }

  if (n.studio) {
    let person = await tx.person.findFirst({ where: { name: n.studio, type: "company" } });
    if (!person) person = await tx.person.create({ data: { name: n.studio, type: "company" } });
    await tx.subjectPerson.upsert({
      where: {
        subjectId_personId_relation: { subjectId, personId: person.id, relation: "studio" },
      },
      create: { subjectId, personId: person.id, relation: "studio" },
      update: {},
    });
  }

  for (const hint of n.pv_hints) {
    const exists = await tx.pv.findFirst({
      where: { subjectId, source: hint.source, videoId: hint.video_id },
      select: { id: true },
    });
    if (!exists) {
      const pv = await tx.pv.create({
        data: {
          subjectId,
          type: hint.type as "pv" | "teaser" | "cm" | "ncop" | "nced" | "interview" | "special" | "other",
          title: hint.title.slice(0, 255),
          source: hint.source,
          videoId: hint.video_id,
          url: hint.url,
          label: hint.label,
          sequenceNo: hint.sequence_no,
          status: "confirmed",
          matchedBy: "manual",
        },
      });
      pvIds.push(Number(pv.id));
    }
  }

  return pvIds;
}

// ---------- 发布（imported → 公开）----------

export async function publishBatchAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchId = BigInt(String(formData.get("batchId") ?? "0"));
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (batch.status !== "imported") return actionErr("conflict", "仅 imported 状态可发布");

  const changes = await prisma.changeLog.findMany({
    where: { batchId, action: "promote", entityType: "subject" },
  });
  const subjectIds: bigint[] = [];
  for (const c of changes) {
    const d = c.diff as { subjectId?: string } | null;
    if (d?.subjectId && /^\d+$/.test(d.subjectId)) subjectIds.push(BigInt(d.subjectId));
  }
  const targets = await prisma.subject.findMany({
    where: { id: { in: subjectIds }, dataStatus: "draft" },
    select: { id: true, slug: true },
  });
  if (targets.length === 0) return actionErr("validation", "没有待发布的草稿条目");

  await prisma.$transaction([
    prisma.subject.updateMany({
      where: { id: { in: targets.map((t) => t.id) } },
      data: { dataStatus: "published" },
    }),
    prisma.changeLog.createMany({
      data: targets.map((t) => ({
        entityType: "subject",
        entityId: t.id,
        action: "update" as const,
        diff: { dataStatus: ["draft", "published"] },
        batchId,
        operator: "admin",
      })),
    }),
  ]);

  // 失效公开页缓存
  for (const t of targets) revalidatePath(`/anime/${t.slug}`);
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/subjects");
  revalidatePath(`/admin/import/${batchId}`);
  return actionOk(`已发布 ${targets.length} 条条目`);
}

// ---------- 回滚（危险）----------

export async function rollbackBatchAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const batchId = BigInt(String(formData.get("batchId") ?? "0"));
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) return actionErr("not_found", "批次不存在");
  if (!["imported", "failed"].includes(batch.status)) {
    return actionErr("conflict", "仅 imported / failed 状态可回滚");
  }

  const changes = await prisma.changeLog.findMany({
    where: { batchId, action: "promote", entityType: "subject" },
  });
  let deleted = 0;
  let restored = 0;
  let pvDeleted = 0;

  await prisma.$transaction(async (tx) => {
    for (const c of changes) {
      const d = c.diff as
        | { mode?: string; subjectId?: string; before?: Record<string, unknown>; pvIds?: number[] }
        | null;
      if (!d) continue;
      if (d.pvIds?.length) {
        const r = await tx.pv.deleteMany({ where: { id: { in: d.pvIds } } });
        pvDeleted += r.count;
      }
      if (!d.subjectId || !/^\d+$/.test(d.subjectId)) continue;
      const subjectId = BigInt(d.subjectId);

      if (d.mode === "insert") {
        const exists = await tx.subject.findUnique({ where: { id: subjectId }, select: { id: true } });
        if (exists) {
          await tx.subject.delete({ where: { id: subjectId } }); // 级联清理关联行
          deleted += 1;
        }
      } else if (d.mode === "update" && d.before) {
        const data: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(d.before)) {
          const conv = PATCH_FIELD_MAP[k];
          if (conv) {
            const val = conv(v);
            if (val !== null || k === "airTime" || k === "date") data[k] = val;
          }
        }
        if (Object.keys(data).length > 0) {
          await tx.subject.update({ where: { id: subjectId }, data: jsonSafe(data) as never });
          restored += 1;
        }
      }
    }

    await tx.importBatch.update({
      where: { id: batchId },
      data: {
        status: "rolled_back",
        finishedAt: new Date(),
        stats: jsonSafe({ ...(batch.stats as object), rolledBackAt: new Date().toISOString(), deleted, restored, pvDeleted }),
      },
    });
    // 行回 valid，允许修复后重新提升
    await tx.importStaging.updateMany({
      where: { batchId, status: "imported" },
      data: { status: "valid" },
    });
    await writeChangeLog(tx, {
      entityType: "import_batch",
      entityId: batchId,
      action: "rollback",
      diff: { deleted, restored, pvDeleted },
      batchId,
    });
    // 同 promote：整批逐行处理需放宽交互事务超时
  }, { timeout: 120_000, maxWait: 10_000 });

  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
  revalidatePath("/admin/subjects");
  return actionOk(`已回滚：删除新建 ${deleted} 条、恢复更新 ${restored} 条、移除 PV ${pvDeleted} 条`);
}
