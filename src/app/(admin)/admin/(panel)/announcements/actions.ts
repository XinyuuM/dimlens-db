"use server";

// 公告管理 Action（§8.10）：保存 / 发布 / 撤回 / 删除 + Markdown 预览（与前台共用渲染管线）
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { renderMarkdown } from "@/lib/markdown";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";

type Msg = ActionResult<string>;

const MAX_CONTENT_BYTES = 64 * 1024;

function revalidateAnnouncement(slug: string | null) {
  revalidatePath("/admin/announcements");
  revalidatePath("/admin");
  revalidatePath("/announcements");
  if (slug) revalidatePath(`/announcements/${slug}`);
  // 公告横条挂在公开区 layout 上（每个公开页都展示），发布/撤回/删除需整树刷新
  revalidatePath("/", "layout");
}

export async function saveAnnouncementAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const idRaw = String(formData.get("announcementId") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const contentMd = String(formData.get("contentMd") ?? "");

  if (!title || title.length > 191) return actionErr("validation", "标题必填且不超过 191 字", { title: "必填（1–191 字）" });
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return actionErr("validation", "slug 必填，仅允许小写字母、数字与连字符", { slug: "格式错误" });
  }
  if (Buffer.byteLength(contentMd, "utf8") > MAX_CONTENT_BYTES) {
    return actionErr("validation", "正文超过 64KB 上限", { contentMd: "过长" });
  }

  const dup = await prisma.announcement.findUnique({ where: { slug } });
  const existing = /^\d+$/.test(idRaw) ? await prisma.announcement.findUnique({ where: { id: BigInt(idRaw) } }) : null;
  if (dup && (!existing || dup.id !== existing.id)) {
    return actionErr("conflict", `slug「${slug}」已被占用`, { slug: "已占用" });
  }

  if (existing) {
    await prisma.announcement.update({
      where: { id: existing.id },
      data: { title, slug, contentMd },
    });
    await writeChangeLog(prisma, {
      entityType: "announcement",
      entityId: existing.id,
      action: "update",
      diff: { title, slug },
    });
    revalidateAnnouncement(slug);
    if (existing.slug !== slug) revalidateAnnouncement(existing.slug);
    return actionOk("已保存");
  }

  const created = await prisma.announcement.create({
    data: { title, slug, contentMd, status: "draft" },
  });
  await writeChangeLog(prisma, {
    entityType: "announcement",
    entityId: created.id,
    action: "create",
    diff: { title, slug },
  });
  revalidateAnnouncement(slug);
  redirect(`/admin/announcements/${created.id}`);
}

/** 发布（draft→published，首次写 published_at）与撤回（published→draft） */
export async function setAnnouncementStatusAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = BigInt(String(formData.get("announcementId") ?? "0"));
  const status = String(formData.get("status") ?? "");
  if (status !== "published" && status !== "draft") return actionErr("validation", "状态无效");

  const announcement = await prisma.announcement.findUnique({ where: { id } });
  if (!announcement) return actionErr("not_found", "公告不存在");
  if (announcement.status === status) return actionErr("conflict", status === "published" ? "已是发布状态" : "已是草稿状态");

  await prisma.announcement.update({
    where: { id },
    data: {
      status,
      ...(status === "published" && announcement.publishedAt == null ? { publishedAt: new Date() } : {}),
    },
  });
  await writeChangeLog(prisma, {
    entityType: "announcement",
    entityId: id,
    action: "update",
    diff: { status: [announcement.status, status], slug: announcement.slug },
  });

  revalidateAnnouncement(announcement.slug);
  return actionOk(status === "published" ? "已发布" : "已撤回为草稿");
}

export async function deleteAnnouncementAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("announcementId") ?? "0"));
  const announcement = await prisma.announcement.findUnique({ where: { id } });
  if (!announcement) return actionErr("not_found", "公告不存在");

  await prisma.$transaction([
    prisma.announcement.delete({ where: { id } }),
    prisma.changeLog.create({
      data: {
        entityType: "announcement",
        entityId: id,
        action: "delete",
        diff: { title: announcement.title, slug: announcement.slug },
        operator: "admin",
      },
    }),
  ]);

  revalidateAnnouncement(announcement.slug);
  redirect("/admin/announcements");
}

/** 预览：客户端 debounce 后调用，复用前台 renderMarkdown */
export async function previewAnnouncementAction(contentMd: string): Promise<{ html: string }> {
  return { html: await renderMarkdown(contentMd) };
}
