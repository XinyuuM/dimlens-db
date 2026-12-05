"use server";

// PV 审核 Action（§8.8）：确认（可绑 OP/ED 话）/ 拒绝 / 撤销回候选；写 change_log + 失效前台详情页
// 行内小操作约定为 void 返回（§6.4）：反馈靠 revalidate 后列表归位
import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";

/** 公共：校验 + 状态迁移 + 留痕 + 失效缓存 */
async function reviewPv(
  pvIdRaw: string,
  to: "confirmed" | "rejected" | "candidate",
  episodeIdRaw?: string,
): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;

  if (!/^\d+$/.test(pvIdRaw)) return;
  const pvId = BigInt(pvIdRaw);
  const pv = await prisma.pv.findUnique({
    where: { id: pvId },
    select: { status: true, subjectId: true, title: true, subject: { select: { slug: true } } },
  });
  if (!pv) return;

  const legal: Record<string, string[]> = {
    confirmed: ["candidate"],
    rejected: ["candidate"],
    candidate: ["confirmed", "rejected"], // 撤销回候选
  };
  if (!legal[to].includes(pv.status)) return;

  let episodeId: bigint | null = null;
  if (to === "confirmed" && episodeIdRaw && /^\d+$/.test(episodeIdRaw)) {
    const ep = await prisma.episode.findUnique({
      where: { id: BigInt(episodeIdRaw) },
      select: { subjectId: true, type: true },
    });
    if (!ep || ep.subjectId !== pv.subjectId) return;
    episodeId = BigInt(episodeIdRaw);
  }

  await prisma.pv.update({ where: { id: pvId }, data: { status: to, episodeId, matchedBy: "manual" } });
  await writeChangeLog(prisma, {
    entityType: "pv",
    entityId: pvId,
    action: "update",
    diff: { status: [pv.status, to], title: pv.title },
  });

  revalidatePath("/admin/pv");
  revalidatePath("/admin");
  revalidatePath(`/anime/${pv.subject.slug}`);
}

export async function confirmPvAction(formData: FormData): Promise<void> {
  await reviewPv(String(formData.get("pvId") ?? ""), "confirmed", String(formData.get("episodeId") ?? ""));
}

export async function rejectPvAction(formData: FormData): Promise<void> {
  await reviewPv(String(formData.get("pvId") ?? ""), "rejected");
}

export async function revokePvAction(formData: FormData): Promise<void> {
  await reviewPv(String(formData.get("pvId") ?? ""), "candidate");
}
