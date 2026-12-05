// 批次确认入库（设计稿 4.x）：暂存行 → 核心表 subject / pv / 别名 / 外部 ID 映射。
// 幂等查重：条目按 bangumi ID → 原名+日期 → 中文名/别名；PV 按 (subject, source, videoId)。
// 合并遵循「只补空字段 + 跳过锁定字段（FieldOverride）」；全程单事务并写 change_log，
// 整批可通过 rollbackImported 一次性撤销（删除本批新建条目与 PV，行退回 valid）。

import { Prisma, PvSource, PvType, type SubjectMedium } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PV_TYPE_LABEL } from "@/lib/format";
import { parseBangumiState } from "./match";
import { normVideoLink } from "./validate";

type EntryNorm = {
  kind: "entry";
  name: string | null;
  name_cn?: string | null;
  aliases?: string[];
  cover_url?: string | null;
  hero_url?: string | null;
  date?: string | null;
  air_weekday?: number | null;
  air_time?: string | null;
  total_episodes?: number | null;
  medium?: string | null;
  studios?: string[];
  website?: string | null;
  bangumi_id?: number | null;
  pv_hint?: string | null;
};

type PvNorm = {
  kind: "pv";
  entry_name?: string | null;
  entry_name_cn?: string | null;
  bangumi_id?: number | null;
  type?: string | null;
  sequence_no?: number | null;
  label?: string | null;
  version?: string | null;
  source?: string | null;
  video_id?: string | null;
  url?: string | null;
  lang?: string | null;
  is_primary?: boolean;
};

export type PromoteResult = { ok: string } | { error: string };

/** HH:mm → 1970-01-01 UTC 承载的时间（与 TIME 列约定一致） */
function timeToDate(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, h, m));
}

/** 原名拉丁词 → slug（如 frieren），无拉丁词返回 null 由调用方兜底 */
function slugFromName(name: string): string | null {
  const tokens = name.toLowerCase().match(/[a-z0-9]+/g);
  if (!tokens || tokens.length === 0) return null;
  const slug = tokens.join("-").slice(0, 64).replace(/^-+|-+$/g, "");
  return slug || null;
}

/** 按暂存行状态重算批次统计（successRows = 有效 + 已入库） */
export async function recalcBatchStats(
  tx: Prisma.TransactionClient,
  batchId: bigint,
) {
  const groups = await tx.importStaging.groupBy({
    by: ["status"],
    where: { batchId },
    _count: { _all: true },
  });
  const count = (s: string) => groups.find((g) => g.status === s)?._count._all ?? 0;
  await tx.importBatch.update({
    where: { id: batchId },
    data: {
      totalRows: groups.reduce((sum, g) => sum + g._count._all, 0),
      successRows: count("valid") + count("imported"),
      skippedRows: count("skipped"),
      failedRows: count("invalid"),
    },
  });
}

// ============ PV 候选写入（提升与 hint 线索共用） ============

type PvCandidateDraft = {
  subjectId: bigint;
  type: PvType;
  source: PvSource;
  videoId: string;
  url: string | null;
  title: string;
  sequenceNo: number | null;
  label: string | null;
  version: string | null;
  lang: string | null;
  isPrimary: boolean;
  matchedBy: "auto" | "manual";
};

async function createPvCandidate(
  tx: Prisma.TransactionClient,
  draft: PvCandidateDraft,
  batchId: bigint,
  operator: string | null,
): Promise<boolean> {
  const dup = await tx.pv.findUnique({
    where: {
      subjectId_source_videoId: {
        subjectId: draft.subjectId,
        source: draft.source,
        videoId: draft.videoId,
      },
    },
    select: { id: true },
  });
  if (dup) return false;

  if (draft.isPrimary) {
    await tx.pv.updateMany({
      where: { subjectId: draft.subjectId, isPrimary: true },
      data: { isPrimary: false },
    });
  }
  const created = await tx.pv.create({
    data: {
      subjectId: draft.subjectId,
      title: draft.title,
      type: draft.type,
      sequenceNo: draft.sequenceNo,
      label: draft.label,
      version: draft.version,
      source: draft.source,
      videoId: draft.videoId,
      url: draft.url,
      lang: draft.lang ?? "ja",
      status: "candidate",
      matchedBy: draft.matchedBy,
      isPrimary: draft.isPrimary,
    },
    select: { id: true },
  });
  await tx.changeLog.create({
    data: {
      entityType: "pv",
      entityId: created.id,
      action: "promote",
      diff: {
        video_id: draft.videoId,
        type: draft.type,
        is_primary: draft.isPrimary,
      } as Prisma.InputJsonValue,
      batchId,
      operator,
    },
  });
  return true;
}

// ============ 确认入库 ============

export async function promoteBatch(
  batchId: bigint,
  operator?: string | null,
): Promise<PromoteResult> {
  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { id: true, status: true, seasonId: true, operator: true },
  });
  if (!batch) return { error: "批次不存在" };
  if (batch.status === "imported") return { error: "批次已入库，无需重复操作" };

  const rows = await prisma.importStaging.findMany({
    where: { batchId, status: "valid" },
    orderBy: { rowNo: "asc" },
    select: { id: true, rowNo: true, normalized: true, bangumi: true },
  });
  if (rows.length === 0) return { error: "没有可入库的有效行" };

  const op = operator ?? batch.operator ?? null;

  // 批内内存映射：先处理的条目行供后续 PV 行 / 合并查重复用
  const bgmToSubject = new Map<number, bigint>();
  const nameToSubject = new Map<string, bigint>();
  const cnToSubject = new Map<string, bigint>();
  const primaryClaimed = new Set<bigint>(); // 本批已声明主 PV 的条目（先到先得）

  let createdSubjects = 0;
  let mergedSubjects = 0;
  let createdPvs = 0;
  const unresolvedPv: string[] = [];

  try {
    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        const n = row.normalized as Record<string, unknown> | null;
        if (!n || typeof n.kind !== "string") continue;
        const bangumi = parseBangumiState(row.bangumi);
        const fills = (bangumi?.fills ?? null) as Record<string, unknown> | null;

        if (n.kind === "entry") {
          const entry = n as unknown as EntryNorm;
          const bgmId =
            bangumi?.matched && bangumi.bgm_id != null ? bangumi.bgm_id : (entry.bangumi_id ?? null);

          // ---- 查重定位已有条目 ----
          let existingId: bigint | null = null;
          if (bgmId != null) {
            if (bgmToSubject.has(bgmId)) {
              existingId = bgmToSubject.get(bgmId)!;
            } else {
              const map = await tx.externalIdMap.findUnique({
                where: {
                  source_entityType_externalId: {
                    source: "bangumi",
                    entityType: "subject",
                    externalId: String(bgmId),
                  },
                },
                select: { entityId: true },
              });
              if (map) existingId = map.entityId;
            }
          }
          if (!existingId && entry.name) {
            if (nameToSubject.has(entry.name)) {
              existingId = nameToSubject.get(entry.name)!;
            } else {
              const dateStr = entry.date ?? null;
              const candidates = await tx.subject.findMany({
                where: { OR: [{ name: entry.name }, { nameCn: entry.name }] },
                select: { id: true, date: true },
                take: 5,
              });
              const byDate = dateStr
                ? candidates.find(
                    (c) => c.date && c.date.toISOString().slice(0, 10) === dateStr,
                  )
                : undefined;
              if (byDate) existingId = byDate.id;
              else if (candidates.length === 1) existingId = candidates[0].id;
            }
          }
          if (!existingId && entry.name_cn) {
            if (cnToSubject.has(entry.name_cn)) {
              existingId = cnToSubject.get(entry.name_cn)!;
            } else {
              const byAlias = await tx.subjectAlias.findFirst({
                where: { alias: entry.name_cn },
                select: { subjectId: true },
              });
              if (byAlias) existingId = byAlias.subjectId;
            }
          }

          if (existingId) {
            // ---- 合并路径：只补空 + 跳过锁定字段 ----
            const subject = await tx.subject.findUnique({
              where: { id: existingId },
              select: {
                nameCn: true, date: true, airWeekday: true, airTime: true,
                totalEpisodes: true, coverUrl: true, heroUrl: true, summary: true,
                ratingScore: true, ratingTotal: true, ratingRank: true,
                ratingCount: true, collection: true,
              },
            });
            if (!subject) continue;
            const locked = new Set(
              (
                await tx.fieldOverride.findMany({
                  where: { entityType: "subject", entityId: existingId, isLocked: true },
                  select: { fieldName: true },
                })
              ).map((o) => o.fieldName),
            );

            const data: Prisma.SubjectUpdateInput = {};
            const filled: string[] = [];
            const tryFill = (field: string, value: unknown) => {
              if (value == null || value === "" || locked.has(field)) return;
              if ((subject as Record<string, unknown>)[field] != null) return;
              (data as Record<string, unknown>)[field] = value;
              filled.push(field);
            };
            if (entry.name_cn ?? fills?.name_cn) tryFill("nameCn", entry.name_cn ?? fills?.name_cn);
            const dateStr = entry.date ?? (fills?.date as string | undefined) ?? null;
            if (dateStr) tryFill("date", new Date(`${dateStr}T00:00:00Z`));
            const airWeekday = entry.air_weekday ?? (fills?.air_weekday as number | undefined) ?? null;
            if (airWeekday != null) tryFill("airWeekday", airWeekday);
            if (entry.air_time) tryFill("airTime", timeToDate(entry.air_time));
            const totalEpisodes =
              entry.total_episodes ?? (fills?.total_episodes as number | undefined) ?? null;
            if (totalEpisodes != null) tryFill("totalEpisodes", totalEpisodes);
            if (entry.cover_url ?? fills?.cover_url) tryFill("coverUrl", entry.cover_url ?? fills?.cover_url);
            if (entry.hero_url) tryFill("heroUrl", entry.hero_url);
            if (fills?.summary) tryFill("summary", fills.summary);
            if (fills?.rating_score != null) tryFill("ratingScore", Number(fills.rating_score));
            if (fills?.rating_total != null) tryFill("ratingTotal", Number(fills.rating_total));
            if (fills?.rating_rank != null) tryFill("ratingRank", Number(fills.rating_rank));
            if (fills?.rating_count) tryFill("ratingCount", fills.rating_count as Prisma.InputJsonValue);
            if (fills?.collection) tryFill("collection", fills.collection as Prisma.InputJsonValue);
            if (Object.keys(data).length > 0) {
              await tx.subject.update({ where: { id: existingId }, data });
            }

            // 补缺失别名（去重 vs 原名/中文名）
            const wantAliases = (entry.aliases ?? []).filter(
              (a) => a && a !== entry.name && a !== entry.name_cn,
            );
            if (wantAliases.length > 0) {
              const existingAliases = new Set(
                (
                  await tx.subjectAlias.findMany({
                    where: { subjectId: existingId },
                    select: { alias: true },
                  })
                ).map((a) => a.alias),
              );
              const missing = [...new Set(wantAliases)].filter((a) => !existingAliases.has(a));
              if (missing.length > 0) {
                await tx.subjectAlias.createMany({
                  data: missing.map((alias) => ({ subjectId: existingId!, alias, source: "import" })),
                });
              }
            }

            // 外部 ID 映射补缺
            if (bgmId != null) {
              await tx.externalIdMap.upsert({
                where: {
                  source_entityType_externalId: {
                    source: "bangumi",
                    entityType: "subject",
                    externalId: String(bgmId),
                  },
                },
                update: {},
                create: {
                  source: "bangumi",
                  entityType: "subject",
                  externalId: String(bgmId),
                  entityId: existingId,
                },
              });
            }

            // 官方网站 infobox 补缺
            const website = entry.website ?? (fills?.website as string | undefined) ?? null;
            if (website) {
              const hasBox = await tx.subjectInfobox.findUnique({
                where: { subjectId_key: { subjectId: existingId, key: "官方网站" } },
                select: { id: true },
              });
              if (!hasBox) {
                await tx.subjectInfobox.create({
                  data: { subjectId: existingId, key: "官方网站", value: website },
                });
              }
            }

            // 制作公司补缺（无任何「动画制作」关联时）
            const studios =
              entry.studios && entry.studios.length > 0 ? entry.studios : (fills?.studios as string[] | undefined) ?? [];
            const hasStudioLink = await tx.subjectPerson.findFirst({
              where: { subjectId: existingId, relation: "动画制作" },
              select: { id: true },
            });
            if (!hasStudioLink) {
              for (const [i, studio] of studios.entries()) {
                let person = await tx.person.findFirst({
                  where: { name: studio, type: "company" },
                  select: { id: true },
                });
                if (!person) {
                  person = await tx.person.create({
                    data: { name: studio, type: "company" },
                    select: { id: true },
                  });
                }
                await tx.subjectPerson.create({
                  data: {
                    subjectId: existingId,
                    personId: person.id,
                    relation: "动画制作",
                    sort: i,
                  },
                });
              }
            }

            await tx.changeLog.create({
              data: {
                entityType: "subject",
                entityId: existingId,
                action: "update",
                diff: {
                  merge: true,
                  filled,
                  bgm_id: bgmId,
                } as Prisma.InputJsonValue,
                batchId,
                operator: op,
              },
            });
            await tx.importStaging.update({
              where: { id: row.id },
              data: { status: "imported", subjectId: existingId },
            });
            mergedSubjects++;
          } else {
            // ---- 新建路径 ----
            const placeholder = `import-${batchId}-${row.rowNo}`;
            const dateStr = entry.date ?? (fills?.date as string | undefined) ?? null;
            const created = await tx.subject.create({
              data: {
                slug: placeholder,
                medium: (entry.medium as SubjectMedium) ?? "tv",
                name: entry.name ?? `未命名-${batchId}-${row.rowNo}`,
                nameCn: entry.name_cn ?? (fills?.name_cn as string | undefined) ?? null,
                date: dateStr ? new Date(`${dateStr}T00:00:00Z`) : null,
                airWeekday: entry.air_weekday ?? (fills?.air_weekday as number | undefined) ?? null,
                airTime: entry.air_time ? timeToDate(entry.air_time) : null,
                totalEpisodes:
                  entry.total_episodes ?? (fills?.total_episodes as number | undefined) ?? null,
                coverUrl: entry.cover_url ?? (fills?.cover_url as string | undefined) ?? null,
                heroUrl: entry.hero_url ?? null,
                summary: (fills?.summary as string | undefined) ?? null,
                ratingScore: fills?.rating_score != null ? Number(fills.rating_score) : null,
                ratingTotal: fills?.rating_total != null ? Number(fills.rating_total) : undefined,
                ratingRank: fills?.rating_rank != null ? Number(fills.rating_rank) : null,
                ratingCount: (fills?.rating_count as Prisma.InputJsonValue) ?? undefined,
                collection: (fills?.collection as Prisma.InputJsonValue) ?? undefined,
                seasonId: batch.seasonId,
                dataStatus: "reviewing",
              },
              select: { id: true },
            });

            // slug 终稿：拉丁词拼接，冲突追加 -{id}
            const base = slugFromName(entry.name ?? "") ?? `subject-${created.id}`;
            let slug = base;
            const clash = await tx.subject.findUnique({
              where: { slug: base },
              select: { id: true },
            });
            if (clash && clash.id !== created.id) slug = `${base}-${created.id}`;
            await tx.subject.update({ where: { id: created.id }, data: { slug } });

            // 别名（去重 vs 原名/中文名）
            const aliases = [...new Set(entry.aliases ?? [])].filter(
              (a) => a && a !== entry.name && a !== entry.name_cn,
            );
            if (aliases.length > 0) {
              await tx.subjectAlias.createMany({
                data: aliases.map((alias) => ({
                  subjectId: created.id,
                  alias,
                  source: "import",
                })),
              });
            }

            if (entry.website) {
              await tx.subjectInfobox.create({
                data: { subjectId: created.id, key: "官方网站", value: entry.website },
              });
            }

            for (const [i, studio] of (entry.studios ?? []).entries()) {
              let person = await tx.person.findFirst({
                where: { name: studio, type: "company" },
                select: { id: true },
              });
              if (!person) {
                person = await tx.person.create({
                  data: { name: studio, type: "company" },
                  select: { id: true },
                });
              }
              await tx.subjectPerson.create({
                data: {
                  subjectId: created.id,
                  personId: person.id,
                  relation: "动画制作",
                  sort: i,
                },
              });
            }

            if (bgmId != null) {
              await tx.externalIdMap.create({
                data: {
                  source: "bangumi",
                  entityType: "subject",
                  externalId: String(bgmId),
                  entityId: created.id,
                },
              });
            }

            await tx.changeLog.create({
              data: {
                entityType: "subject",
                entityId: created.id,
                action: "create",
                diff: { name: entry.name, bgm_id: bgmId, slug } as Prisma.InputJsonValue,
                batchId,
                operator: op,
              },
            });
            await tx.importStaging.update({
              where: { id: row.id },
              data: { status: "imported", subjectId: created.id },
            });

            // 内存索引
            if (bgmId != null) bgmToSubject.set(bgmId, created.id);
            if (entry.name) nameToSubject.set(entry.name, created.id);
            if (entry.name_cn) cnToSubject.set(entry.name_cn, created.id);
            createdSubjects++;

            // PV 线索 → PV 候选（不拉网络，审核页确认）
            if (entry.pv_hint) {
              const video = normVideoLink(entry.pv_hint);
              if (video) {
                const okPv = await createPvCandidate(
                  tx,
                  {
                    subjectId: created.id,
                    type: "pv",
                    source: video.source,
                    videoId: video.videoId,
                    url: video.url,
                    title: "PV",
                    sequenceNo: null,
                    label: null,
                    version: null,
                    lang: "ja",
                    isPrimary: false,
                    matchedBy: "auto",
                  },
                  batchId,
                  op,
                );
                if (okPv) createdPvs++;
              }
            }
          }
        } else if (n.kind === "pv") {
          const pv = n as unknown as PvNorm;
          const type = (pv.type ?? "pv") as PvType;

          // ---- 定位目标条目：bangumi 映射（含内存）→ 条目名匹配 ----
          let subjectId: bigint | null = null;
          if (pv.bangumi_id != null) {
            if (bgmToSubject.has(pv.bangumi_id)) {
              subjectId = bgmToSubject.get(pv.bangumi_id)!;
            } else {
              const map = await tx.externalIdMap.findUnique({
                where: {
                  source_entityType_externalId: {
                    source: "bangumi",
                    entityType: "subject",
                    externalId: String(pv.bangumi_id),
                  },
                },
                select: { entityId: true },
              });
              if (map) subjectId = map.entityId;
            }
          }
          const resolveName = async (name: string): Promise<bigint | null> => {
            if (nameToSubject.has(name)) return nameToSubject.get(name)!;
            if (cnToSubject.has(name)) return cnToSubject.get(name)!;
            const hit = await tx.subject.findFirst({
              where: { OR: [{ name }, { nameCn: name }] },
              select: { id: true },
            });
            if (hit) return hit.id;
            const byAlias = await tx.subjectAlias.findFirst({
              where: { alias: name },
              select: { subjectId: true },
            });
            return byAlias?.subjectId ?? null;
          };
          if (!subjectId && pv.entry_name) subjectId = await resolveName(pv.entry_name);
          if (!subjectId && pv.entry_name_cn) subjectId = await resolveName(pv.entry_name_cn);

          if (!subjectId) {
            unresolvedPv.push(`#${row.rowNo} ${pv.entry_name ?? pv.entry_name_cn ?? "未知条目"}`);
            continue; // 行保持 valid，待修正后重新提升
          }

          const wantPrimary = Boolean(pv.is_primary);
          const isPrimary =
            wantPrimary &&
            (type === "pv" || type === "teaser") &&
            !primaryClaimed.has(subjectId);
          if (isPrimary) primaryClaimed.add(subjectId);

          const seq = pv.sequence_no ?? null;
          const title =
            pv.label ||
            `${PV_TYPE_LABEL[type] ?? type}${seq != null ? ` ${seq}` : ""}`;
          const okPv = await createPvCandidate(
            tx,
            {
              subjectId,
              type,
              source: (pv.source ?? "bilibili") as PvSource,
              videoId: pv.video_id ?? "",
              url: pv.url ?? null,
              title,
              sequenceNo: seq,
              label: pv.label ?? null,
              version: pv.version ?? null,
              lang: pv.lang ?? "ja",
              isPrimary,
              matchedBy: "manual",
            },
            batchId,
            op,
          );
          if (okPv) createdPvs++;
          await tx.importStaging.update({
            where: { id: row.id },
            data: { status: "imported", subjectId },
          });
        }
      }

      await tx.importBatch.update({
        where: { id: batchId },
        data: { status: "imported", finishedAt: new Date() },
      });
      await recalcBatchStats(tx, batchId);
    }, { timeout: 30_000, maxWait: 10_000 });
  } catch (e) {
    return {
      error: `入库失败（已整体回滚，可重试）：${e instanceof Error ? e.message : "未知错误"}`,
    };
  }

  let msg = `已入库：新建 ${createdSubjects} 个条目，合并更新 ${mergedSubjects} 个，新增 PV 候选 ${createdPvs} 条`;
  if (unresolvedPv.length > 0) {
    msg += `；${unresolvedPv.length} 条 PV 行未匹配到条目（${unresolvedPv.slice(0, 3).join("、")}），已保留待处理`;
  }
  return { ok: msg };
}

// ============ 入库回滚 ============

/** 撤销已入库批次：删除本批新建的条目与 PV 候选，暂存行退回 valid，批次 → rolled_back */
export async function rollbackImported(
  batchId: bigint,
  operator?: string | null,
): Promise<PromoteResult> {
  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { id: true, status: true, operator: true },
  });
  if (!batch) return { error: "批次不存在" };
  if (batch.status !== "imported") return { error: "批次尚未入库，请使用「回滚批次（清空暂存）」" };

  const logs = await prisma.changeLog.findMany({
    where: { batchId, action: { in: ["create", "promote"] } },
    select: { entityType: true, entityId: true, action: true },
  });
  const subjectIds = logs
    .filter((l) => l.entityType === "subject" && l.action === "create")
    .map((l) => l.entityId);
  const pvIds = logs
    .filter((l) => l.entityType === "pv" && l.action === "promote")
    .map((l) => l.entityId);

  try {
    await prisma.$transaction(async (tx) => {
      // PV 在前：合并条目不删（subject 未删时也清理其本批 PV）；新建条目级联带走 PV
      if (pvIds.length > 0) {
        await tx.pv.deleteMany({ where: { id: { in: pvIds } } });
      }
      if (subjectIds.length > 0) {
        await tx.subject.deleteMany({ where: { id: { in: subjectIds } } });
      }
      await tx.importStaging.updateMany({
        where: { batchId, status: "imported" },
        data: { status: "valid", subjectId: null },
      });
      await tx.importBatch.update({
        where: { id: batchId },
        data: { status: "rolled_back", finishedAt: null },
      });
      await tx.changeLog.create({
        data: {
          entityType: "batch",
          entityId: batchId,
          action: "rollback",
          diff: {
            subjects: subjectIds.length,
            pvs: pvIds.length,
          } as Prisma.InputJsonValue,
          batchId,
          operator: operator ?? batch.operator ?? null,
        },
      });
      await recalcBatchStats(tx, batchId);
    }, { timeout: 30_000, maxWait: 10_000 });
  } catch (e) {
    return {
      error: `回滚失败：${e instanceof Error ? e.message : "未知错误"}`,
    };
  }
  return {
    ok: `已回滚入库：删除 ${subjectIds.length} 个新建条目、${pvIds.length} 条 PV，暂存行已恢复`,
  };
}
