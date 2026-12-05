"use server";

// UP 主管理 Action（§8.9）：增删、启停、重置游标；抓取由独立脚本执行，Web 只改配置与游标
import { revalidatePath } from "next/cache";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";

type Msg = ActionResult<string>;

export async function addUploaderAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const midRaw = String(formData.get("mid") ?? "").trim();
  if (!/^\d{1,20}$/.test(midRaw)) return actionErr("validation", "mid 必须是数字", { mid: "数字" });
  const mid = BigInt(midRaw);
  const name = String(formData.get("name") ?? "").trim() || null;

  const exists = await prisma.bilibiliUploader.findUnique({ where: { mid } });
  if (exists) return actionErr("conflict", `mid ${mid} 已存在`, { mid: "已存在" });

  await prisma.bilibiliUploader.create({ data: { mid, name, enabled: true } });
  await writeChangeLog(prisma, {
    entityType: "uploader",
    entityId: BigInt(0), // 表无实体 ID 语义，用 mid
    action: "create",
    diff: { mid, name },
  });

  revalidatePath("/admin/uploaders");
  revalidatePath("/admin");
  return actionOk("已添加 UP 主");
}

export async function removeUploaderAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const id = BigInt(String(formData.get("uploaderId") ?? "0"));
  const uploader = await prisma.bilibiliUploader.delete({ where: { id } }).catch(() => null);
  if (uploader) {
    await writeChangeLog(prisma, {
      entityType: "uploader",
      entityId: uploader.mid,
      action: "delete",
      diff: { mid: uploader.mid, name: uploader.name },
    });
    revalidatePath("/admin/uploaders");
  }
}

export async function toggleUploaderAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const id = BigInt(String(formData.get("uploaderId") ?? "0"));
  const uploader = await prisma.bilibiliUploader.findUnique({ where: { id } });
  if (!uploader) return;
  await prisma.bilibiliUploader.update({ where: { id }, data: { enabled: !uploader.enabled } });
  await writeChangeLog(prisma, {
    entityType: "uploader",
    entityId: uploader.mid,
    action: "update",
    diff: { enabled: [uploader.enabled, !uploader.enabled] },
  });
  revalidatePath("/admin/uploaders");
}

/** 清空 last_bvid / last_pubdate（下次脚本对该 UP 全量扫描） */
export async function resetCursorAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const id = BigInt(String(formData.get("uploaderId") ?? "0"));
  const uploader = await prisma.bilibiliUploader.findUnique({ where: { id } });
  if (!uploader) return;
  await prisma.bilibiliUploader.update({
    where: { id },
    data: { lastBvid: null, lastPubdate: null },
  });
  await writeChangeLog(prisma, {
    entityType: "uploader",
    entityId: uploader.mid,
    action: "update",
    diff: { resetCursor: true },
  });
  revalidatePath("/admin/uploaders");
}
