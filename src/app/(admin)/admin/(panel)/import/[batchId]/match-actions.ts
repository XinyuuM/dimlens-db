"use server";

// Bangumi 匹配与补全（M2②）：批次自动匹配 / 行级搜索确认 / 清除 / 重新补全
// 匹配状态写 import_staging.bangumi（JSON），score/note 同步到 match_score / match_note

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-auth";
import { bgmSearchSubjects } from "@/lib/bangumi";
import {
  matchById,
  matchBySearch,
  matchConfirm,
  refreshCompletion,
  parseBangumiState,
  scoreMatch,
  type BangumiState,
  type BgmCandidate,
  type EntryNormalized,
} from "@/lib/import/match";

const MAX_AUTO_PER_RUN = 40; // 单次自动匹配行数上限（API 限速，防超时）

async function requireAdmin() {
  const store = await cookies();
  if (!(await verifySessionToken(store.get(ADMIN_COOKIE)?.value))) {
    redirect("/admin/login");
  }
}

function revalidateBatch(batchId: bigint) {
  revalidatePath(`/admin/import/${batchId}`);
  revalidatePath("/admin/import");
  revalidatePath("/admin");
}

function parseId(raw: string): bigint | null {
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

function normalizedOf(row: { normalized: unknown }): EntryNormalized | null {
  if (typeof row.normalized !== "object" || row.normalized === null) return null;
  const n = row.normalized as Record<string, unknown>;
  return n.kind === "entry" ? (n as EntryNormalized) : null;
}

/** 加载可匹配的条目行（entry 且未入库） */
async function loadEntryRow(rowId: bigint) {
  const row = await prisma.importStaging.findUnique({
    where: { id: rowId },
    select: { id: true, batchId: true, status: true, normalized: true, bangumi: true },
  });
  if (!row || row.status === "imported") return null;
  const normalized = normalizedOf(row);
  if (!normalized) return null; // PV 行不参与条目匹配
  return { row, normalized };
}

async function applyOutcome(
  rowId: bigint,
  batchId: bigint,
  outcome: { state: BangumiState; note: string; score: number | null },
) {
  await prisma.importStaging.update({
    where: { id: rowId },
    data: {
      bangumi: outcome.state as Prisma.InputJsonValue,
      matchScore: outcome.score,
      matchNote: outcome.note.slice(0, 255),
    },
  });
  revalidateBatch(batchId);
}

// ---- 批次自动匹配 ----

export type AutoMatchState = { error?: string; ok?: string };

export async function autoMatchBatchAction(
  _prev: AutoMatchState,
  formData: FormData,
): Promise<AutoMatchState> {
  await requireAdmin();
  const batchId = parseId(String(formData.get("batchId") ?? ""));
  if (batchId === null) return { error: "批次不存在" };

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  if (!batch) return { error: "批次不存在" };
  if (batch.status === "imported") return { error: "批次已入库，暂存行只读" };

  const rows = await prisma.importStaging.findMany({
    where: { batchId, status: "valid" },
    select: { id: true, rowNo: true, normalized: true, bangumi: true },
    orderBy: { rowNo: "asc" },
  });
  const entryRows = rows.filter((r) => normalizedOf(r) !== null);
  if (entryRows.length === 0) return { error: "批次中没有有效条目行" };

  const targets = entryRows.filter((r) => parseBangumiState(r.bangumi)?.matched !== true);
  if (targets.length === 0) {
    return { ok: "全部条目行均已匹配，无需再次自动匹配" };
  }

  const run = targets.slice(0, MAX_AUTO_PER_RUN);
  let matchedId = 0;
  let matchedSearch = 0;
  let suggestions = 0;
  let unmatched = 0;
  let failed = 0;

  for (const t of run) {
    const normalized = normalizedOf(t)!;
    try {
      const bgmId = normalized.bangumi_id;
      const outcome = bgmId != null
        ? await matchById(bgmId, normalized)
        : await matchBySearch(normalized);
      if (outcome.state.matched) {
        if (outcome.state.by === "id") matchedId++;
        else matchedSearch++;
      } else if (outcome.state.suggestion) suggestions++;
      else unmatched++;
      await prisma.importStaging.update({
        where: { id: t.id },
        data: {
          bangumi: outcome.state as Prisma.InputJsonValue,
          matchScore: outcome.score,
          matchNote: outcome.note.slice(0, 255),
        },
      });
    } catch {
      failed++;
    }
  }

  // 进入复核阶段（状态机 staged → reviewing）
  if (["created", "staged", "validating"].includes(batch.status)) {
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status: "reviewing" },
    });
  }

  revalidateBatch(batchId);

  const remaining = targets.length - run.length;
  const parts = [
    matchedId > 0 && `ID 直接命中 ${matchedId}`,
    matchedSearch > 0 && `搜索自动命中 ${matchedSearch}`,
    suggestions > 0 && `建议候选 ${suggestions}`,
    unmatched > 0 && `未匹配 ${unmatched}`,
    failed > 0 && `请求失败 ${failed}`,
  ].filter(Boolean);
  let msg = `本次处理 ${run.length} 行：${parts.join("，") || "无变化"}`;
  if (remaining > 0) {
    msg += `；还有 ${remaining} 行未匹配，请再次点击继续。`;
  }
  return { ok: msg };
}

// ---- 行级搜索（客户端异步调用） ----

export type SearchCandidates = {
  error?: string;
  keyword?: string;
  candidates?: BgmCandidate[];
};

export async function searchBangumiAction(
  rowId: string,
  keyword?: string,
): Promise<SearchCandidates> {
  await requireAdmin();
  const id = parseId(rowId);
  if (id === null) return { error: "行不存在" };
  const loaded = await loadEntryRow(id);
  if (!loaded) return { error: "行不存在或不可匹配" };

  const { normalized } = loaded;
  const keywords = keyword?.trim()
    ? [keyword.trim()]
    : [normalized.name, normalized.name_cn].filter((x): x is string => Boolean(x && x.trim()));
  if (keywords.length === 0) return { error: "没有可搜索的名称" };

  const byId = new Map<number, BgmCandidate>();
  let requestFailed = false;
  for (const kw of keywords) {
    try {
      const list = await bgmSearchSubjects(kw, 10);
      for (const s of list) {
        if (byId.has(s.id)) continue;
        byId.set(s.id, {
          id: s.id,
          name: s.name,
          name_cn: s.name_cn ?? null,
          image: s.images?.small || s.images?.medium || s.images?.common || null,
          date: s.date ?? null,
          eps: s.eps ?? s.total_episodes ?? null,
          score: scoreMatch(normalized, s),
        });
      }
    } catch {
      requestFailed = true;
    }
    if (requestFailed) break;
  }

  if (requestFailed && byId.size === 0) {
    return { error: "Bangumi 搜索请求失败，请稍后重试" };
  }
  const candidates = [...byId.values()].sort((a, b) => b.score - a.score).slice(0, 10);
  return { keyword: keywords[0], candidates };
}

// ---- 行级确认 / 清除 / 重新补全 ----

export type ConfirmMatchState = { error?: string; ok?: string };

export async function confirmMatchAction(
  _prev: ConfirmMatchState,
  formData: FormData,
): Promise<ConfirmMatchState> {
  await requireAdmin();
  const rowId = parseId(String(formData.get("rowId") ?? ""));
  const bgmIdRaw = String(formData.get("bgmId") ?? "").trim();
  const bgmId = Number(bgmIdRaw);
  const by = formData.get("by") === "search" ? "search" : "manual";
  const scoreRaw = formData.get("score");
  const score = scoreRaw != null && scoreRaw !== "" ? Number(scoreRaw) : null;

  if (rowId === null) return { error: "行不存在" };
  if (!Number.isInteger(bgmId) || bgmId <= 0) return { error: "Bangumi ID 无效" };

  const loaded = await loadEntryRow(rowId);
  if (!loaded) return { error: "行不存在或不可匹配" };

  try {
    const outcome = await matchConfirm(bgmId, loaded.normalized, by, score);
    if (!outcome.state.matched) return { error: outcome.state.error ?? "匹配失败" };
    await applyOutcome(rowId, loaded.row.batchId, outcome);
    return {
      ok: `已匹配「${outcome.state.bgm_name_cn || outcome.state.bgm_name}」(#${bgmId})，补全 ${Object.keys(outcome.state.fills ?? {}).length} 个字段`,
    };
  } catch (e) {
    return {
      error: `匹配失败：${e instanceof Error ? e.message : "Bangumi 请求异常"}`,
    };
  }
}

export async function clearMatchAction(formData: FormData) {
  await requireAdmin();
  const rowId = parseId(String(formData.get("rowId") ?? ""));
  if (rowId === null) return;
  const row = await prisma.importStaging.findUnique({
    where: { id: rowId },
    select: { batchId: true, status: true },
  });
  if (!row || row.status === "imported") return;

  await prisma.importStaging.update({
    where: { id: rowId },
    data: { bangumi: Prisma.DbNull, matchScore: null, matchNote: null },
  });
  revalidateBatch(row.batchId);
}

export async function refreshCompletionAction(formData: FormData) {
  await requireAdmin();
  const rowId = parseId(String(formData.get("rowId") ?? ""));
  if (rowId === null) return;
  const row = await prisma.importStaging.findUnique({
    where: { id: rowId },
    select: { batchId: true, status: true, normalized: true, bangumi: true, matchNote: true },
  });
  if (!row || row.status === "imported") return;
  const normalized = normalizedOf(row);
  const state = parseBangumiState(row.bangumi);
  if (!normalized || !state?.matched) return;

  try {
    const outcome = await refreshCompletion(state, normalized, row.matchNote);
    if (!outcome) return;
    await prisma.importStaging.update({
      where: { id: rowId },
      data: {
        bangumi: outcome.state as Prisma.InputJsonValue,
        matchScore: outcome.score,
        matchNote: outcome.note.slice(0, 255),
      },
    });
    revalidateBatch(row.batchId);
  } catch {
    // Bangumi 请求失败：保留原状态，下次重试
  }
}
