"use server";

// PV 候选审核页 server actions：批量确认 / 拒绝 / 恢复候选 / 设主 PV / NCOP·NCED 关联话数 / 手动添加 BV

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma, PvSource, PvType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-auth";
import { parseBilibiliLink, biliGetVideo } from "@/lib/bilibili";
import { PV_TYPE_LABEL } from "@/lib/format";

async function requireAdmin() {
  const store = await cookies();
  if (!(await verifySessionToken(store.get(ADMIN_COOKIE)?.value))) {
    redirect("/admin/login");
  }
}

function revalidatePv() {
  revalidatePath("/admin/pv");
  revalidatePath("/admin");
}

/** 解析勾选的 PV ID 列表（非法值忽略） */
function parsePvIds(formData: FormData): bigint[] {
  const raw = formData.getAll("pvIds");
  const ids: bigint[] = [];
  for (const v of raw) {
    try {
      ids.push(BigInt(String(v)));
    } catch {
      // 忽略非法 ID
    }
  }
  return ids;
}

async function parsePvId(formData: FormData): Promise<bigint | null> {
  try {
    return BigInt(String(formData.get("pvId") ?? ""));
  } catch {
    return null;
  }
}

/** 批量确认：仅候选可确认 */
export async function confirmPvsAction(formData: FormData) {
  await requireAdmin();
  const ids = parsePvIds(formData);
  if (ids.length === 0) return;
  await prisma.pv.updateMany({
    where: { id: { in: ids }, status: "candidate" },
    data: { status: "confirmed" },
  });
  revalidatePv();
}

/** 批量拒绝：仅候选可拒绝 */
export async function rejectPvsAction(formData: FormData) {
  await requireAdmin();
  const ids = parsePvIds(formData);
  if (ids.length === 0) return;
  await prisma.pv.updateMany({
    where: { id: { in: ids }, status: "candidate" },
    data: { status: "rejected" },
  });
  revalidatePv();
}

/** 恢复候选（仅已拒绝） */
export async function restorePvAction(formData: FormData) {
  await requireAdmin();
  const id = await parsePvId(formData);
  if (id === null) return;
  await prisma.pv.updateMany({
    where: { id, status: "rejected" },
    data: { status: "candidate" },
  });
  revalidatePv();
}

/** 设 / 取消主 PV（仅 pv / teaser；设主时清掉同条目其他主 PV） */
export async function setPrimaryPvAction(formData: FormData) {
  await requireAdmin();
  const id = await parsePvId(formData);
  if (id === null) return;
  const pv = await prisma.pv.findUnique({
    where: { id },
    select: { subjectId: true, type: true, isPrimary: true },
  });
  if (!pv || (pv.type !== "pv" && pv.type !== "teaser")) return;

  if (pv.isPrimary) {
    await prisma.pv.update({ where: { id }, data: { isPrimary: false } });
  } else {
    await prisma.$transaction([
      prisma.pv.updateMany({
        where: { subjectId: pv.subjectId, isPrimary: true },
        data: { isPrimary: false },
      }),
      prisma.pv.update({ where: { id }, data: { isPrimary: true } }),
    ]);
  }
  revalidatePv();
}

/** NCOP / NCED 关联话数（episodeId 为空 = 解除关联） */
export async function linkEpisodeAction(formData: FormData) {
  await requireAdmin();
  const id = await parsePvId(formData);
  if (id === null) return;
  const episodeRaw = String(formData.get("episodeId") ?? "");
  let episodeId: bigint | null = null;
  if (episodeRaw) {
    try {
      episodeId = BigInt(episodeRaw);
    } catch {
      return;
    }
  }

  const pv = await prisma.pv.findUnique({
    where: { id },
    select: { subjectId: true, type: true },
  });
  if (!pv || (pv.type !== "ncop" && pv.type !== "nced")) return;

  if (episodeId !== null) {
    const episode = await prisma.episode.findUnique({
      where: { id: episodeId },
      select: { subjectId: true },
    });
    if (!episode || episode.subjectId !== pv.subjectId) return; // 跨条目关联一律拒绝
  }
  await prisma.pv.update({ where: { id }, data: { episodeId } });
  revalidatePv();
}

export type AddPvState = { ok?: string; error?: string };

/** 手动添加 BV 号候选：解析链接 → 拉取视频信息 → 写入候选 */
export async function addPvAction(
  _prev: AddPvState,
  formData: FormData,
): Promise<AddPvState> {
  await requireAdmin();

  let subjectId: bigint;
  try {
    subjectId = BigInt(String(formData.get("subjectId") ?? ""));
  } catch {
    return { error: "请选择条目" };
  }
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true },
  });
  if (!subject) return { error: "条目不存在" };

  const link = String(formData.get("link") ?? "");
  if (!link.trim()) return { error: "请填写 B 站链接或 BV 号" };
  const parsed = await parseBilibiliLink(link);
  if (!parsed) return { error: `无法识别的 B 站链接或 BV 号：${link}` };

  let video;
  try {
    video = await biliGetVideo(parsed.videoId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "B 站视频信息获取失败" };
  }

  const type = String(formData.get("type") ?? "pv") as PvType;
  if (!(type in PV_TYPE_LABEL)) return { error: "未知的 PV 类型" };
  const seqRaw = String(formData.get("sequenceNo") ?? "").trim();
  const sequenceNo = seqRaw ? Number(seqRaw) : null;
  if (sequenceNo != null && (!Number.isInteger(sequenceNo) || sequenceNo < 1 || sequenceNo > 99)) {
    return { error: "序号需为 1-99 的整数" };
  }
  const label = String(formData.get("label") ?? "").trim() || null;
  const lang = String(formData.get("lang") ?? "ja").trim() || "ja";
  const wantPrimary = String(formData.get("isPrimary") ?? "") === "on";
  const isPrimary = wantPrimary && (type === "pv" || type === "teaser");

  const dup = await prisma.pv.findUnique({
    where: {
      subjectId_source_videoId: {
        subjectId,
        source: "bilibili" as PvSource,
        videoId: video.bvid,
      },
    },
    select: { id: true },
  });
  if (dup) return { error: `该视频已存在（${video.bvid}）` };

  const title = label || video.title;
  await prisma.$transaction(async (tx) => {
    if (isPrimary) {
      await tx.pv.updateMany({
        where: { subjectId, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    const created = await tx.pv.create({
      data: {
        subjectId,
        title: title.slice(0, 255),
        type,
        sequenceNo,
        label,
        source: "bilibili",
        videoId: video.bvid,
        url: `https://www.bilibili.com/video/${video.bvid}`,
        uploaderMid: video.uploaderMid != null ? BigInt(video.uploaderMid) : null,
        uploaderName: video.uploaderName,
        lang,
        status: "candidate",
        matchedBy: "manual",
        isPrimary,
        publishedAt: video.publishedAt,
        duration: video.durationSec,
      },
      select: { id: true },
    });
    await tx.changeLog.create({
      data: {
        entityType: "pv",
        entityId: created.id,
        action: "promote",
        diff: {
          video_id: video.bvid,
          type,
          by: "manual-add",
        } as Prisma.InputJsonValue,
        operator: null,
      },
    });
  });

  revalidatePv();
  return { ok: `已添加候选：${video.title}（${video.bvid}）` };
}
