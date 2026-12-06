"use server";

// 研究博文管理 Action（§8.13）：保存 / 发布 / 撤回 / 删除 + Markdown 预览（管线同公告）
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { renderMarkdown } from "@/lib/markdown";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";

type Msg = ActionResult<string>;

const MAX_CONTENT_BYTES = 64 * 1024;

function revalidateResearchPost(slug: string | null) {
  revalidatePath("/admin/research");
  revalidatePath("/admin");
  revalidatePath("/research");
  // 首页顶部 banner 与研究区块展示博文（v1.8/v1.9），发布/撤回需即时生效
  revalidatePath("/");
  if (slug) revalidatePath(`/research/${slug}`);
}

export async function saveResearchPostAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const idRaw = String(formData.get("researchPostId") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const contentMd = String(formData.get("contentMd") ?? "");
  const coverUrl = String(formData.get("coverUrl") ?? "").trim();

  if (!title || title.length > 191) return actionErr("validation", "标题必填且不超过 191 字", { title: "必填（1–191 字）" });
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return actionErr("validation", "slug 必填，仅允许小写字母、数字与连字符", { slug: "格式错误" });
  }
  if (coverUrl && !/^https?:\/\/\S+$/.test(coverUrl)) {
    return actionErr("validation", "封面图必须为 http(s) 链接", { coverUrl: "格式错误" });
  }
  if (coverUrl.length > 1024) {
    return actionErr("validation", "封面图 URL 过长（≤1024 字符）", { coverUrl: "过长" });
  }
  if (Buffer.byteLength(contentMd, "utf8") > MAX_CONTENT_BYTES) {
    return actionErr("validation", "正文超过 64KB 上限", { contentMd: "过长" });
  }

  const dup = await prisma.researchPost.findUnique({ where: { slug } });
  const existing = /^\d+$/.test(idRaw) ? await prisma.researchPost.findUnique({ where: { id: BigInt(idRaw) } }) : null;
  if (dup && (!existing || dup.id !== existing.id)) {
    return actionErr("conflict", `slug「${slug}」已被占用`, { slug: "已占用" });
  }

  if (existing) {
    await prisma.researchPost.update({
      where: { id: existing.id },
      data: { title, slug, contentMd, coverUrl: coverUrl || null },
    });
    await writeChangeLog(prisma, {
      entityType: "research_post",
      entityId: existing.id,
      action: "update",
      diff: { title, slug, coverUrl: [existing.coverUrl, coverUrl || null] },
    });
    revalidateResearchPost(slug);
    if (existing.slug !== slug) revalidateResearchPost(existing.slug);
    return actionOk("已保存");
  }

  const created = await prisma.researchPost.create({
    data: { title, slug, contentMd, coverUrl: coverUrl || null, status: "draft" },
  });
  await writeChangeLog(prisma, {
    entityType: "research_post",
    entityId: created.id,
    action: "create",
    diff: { title, slug },
  });
  revalidateResearchPost(slug);
  redirect(`/admin/research/${created.id}`);
}

/** 发布（draft→published，首次写 published_at）与撤回（published→draft） */
export async function setResearchPostStatusAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = BigInt(String(formData.get("researchPostId") ?? "0"));
  const status = String(formData.get("status") ?? "");
  if (status !== "published" && status !== "draft") return actionErr("validation", "状态无效");

  const post = await prisma.researchPost.findUnique({ where: { id } });
  if (!post) return actionErr("not_found", "文章不存在");
  if (post.status === status) return actionErr("conflict", status === "published" ? "已是发布状态" : "已是草稿状态");

  await prisma.researchPost.update({
    where: { id },
    data: {
      status,
      ...(status === "published" && post.publishedAt == null ? { publishedAt: new Date() } : {}),
    },
  });
  await writeChangeLog(prisma, {
    entityType: "research_post",
    entityId: id,
    action: "update",
    diff: { status: [post.status, status], slug: post.slug },
  });

  revalidateResearchPost(post.slug);
  return actionOk(status === "published" ? "已发布" : "已撤回为草稿");
}

export async function deleteResearchPostAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("researchPostId") ?? "0"));
  const post = await prisma.researchPost.findUnique({ where: { id } });
  if (!post) return actionErr("not_found", "文章不存在");

  await prisma.$transaction([
    prisma.researchPost.delete({ where: { id } }),
    prisma.changeLog.create({
      data: {
        entityType: "research_post",
        entityId: id,
        action: "delete",
        diff: { title: post.title, slug: post.slug },
        operator: "admin",
      },
    }),
  ]);

  revalidateResearchPost(post.slug);
  redirect("/admin/research");
}

/** 预览：客户端 debounce 后调用，复用前台 renderMarkdown */
export async function previewResearchPostAction(contentMd: string): Promise<{ html: string }> {
  return { html: await renderMarkdown(contentMd) };
}
