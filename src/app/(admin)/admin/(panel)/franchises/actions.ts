"use server";

// 系列管理 Action（§8.7）：create/update、成员增删改排、合并、删除；全部写 change_log + 失效公开系列页
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";

type Msg = ActionResult<string>;

function revalidateFranchise(slug: string | null) {
  revalidatePath("/admin/franchises");
  revalidatePath("/admin");
  if (slug) revalidatePath(`/series/${slug}`);
}

// NFKD → 小写 → 非 [a-z0-9] 转 "-"，中文名直接转写为空由调用方兜底
function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

// ---------- 新建 / 编辑系列 ----------

export async function createFranchiseAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return actionErr("validation", "系列名称必填", { name: "必填" });
  const rawSlug = String(formData.get("slug") ?? "").trim();
  const slug = rawSlug || slugify(name);
  if (!slug) return actionErr("validation", "slug 无法从名称生成，请手动填写", { slug: "必填" });
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return actionErr("validation", "slug 仅允许小写字母、数字与连字符", { slug: "格式错误" });
  }
  const description = String(formData.get("description") ?? "").trim() || null;

  const exists = await prisma.franchise.findUnique({ where: { slug } });
  if (exists) return actionErr("conflict", `slug「${slug}」已被占用`, { slug: "已占用" });

  const franchise = await prisma.franchise.create({
    data: { name: name.slice(0, 255), slug, description, source: "manual" },
  });
  await writeChangeLog(prisma, {
    entityType: "franchise",
    entityId: franchise.id,
    action: "create",
    diff: { name, slug },
  });

  revalidateFranchise(slug);
  redirect(`/admin/franchises/${franchise.id}`);
}

export async function updateFranchiseAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = BigInt(String(formData.get("franchiseId") ?? "0"));
  const franchise = await prisma.franchise.findUnique({ where: { id } });
  if (!franchise) return actionErr("not_found", "系列不存在");

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return actionErr("validation", "系列名称必填", { name: "必填" });
  const slug = String(formData.get("slug") ?? "").trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return actionErr("validation", "slug 仅允许小写字母、数字与连字符", { slug: "格式错误" });
  }
  const description = String(formData.get("description") ?? "").trim() || null;
  const coverRaw = String(formData.get("coverSubjectId") ?? "").trim();

  if (slug !== franchise.slug) {
    const exists = await prisma.franchise.findUnique({ where: { slug } });
    if (exists) return actionErr("conflict", `slug「${slug}」已被占用`, { slug: "已占用" });
  }
  const coverSubjectId = /^\d+$/.test(coverRaw) ? BigInt(coverRaw) : null;

  await prisma.franchise.update({
    where: { id },
    data: { name: name.slice(0, 255), slug, description, coverSubjectId },
  });
  await writeChangeLog(prisma, {
    entityType: "franchise",
    entityId: id,
    action: "update",
    diff: { before: { name: franchise.name, slug: franchise.slug }, after: { name, slug } },
  });

  revalidateFranchise(slug);
  if (franchise.slug !== slug) revalidateFranchise(franchise.slug);
  return actionOk("已保存");
}

// ---------- 成员：新增 / 移除 / 批量改排 ----------

export async function addMembershipAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const franchiseId = BigInt(String(formData.get("franchiseId") ?? "0"));
  const subjectRaw = String(formData.get("subjectId") ?? "");
  if (!/^\d+$/.test(subjectRaw)) return actionErr("validation", "请选择成员条目");
  const subjectId = BigInt(subjectRaw);

  const franchise = await prisma.franchise.findUnique({ where: { id: franchiseId }, select: { slug: true } });
  if (!franchise) return actionErr("not_found", "系列不存在");
  const dup = await prisma.franchiseSubject.findUnique({
    where: { franchiseId_subjectId: { franchiseId, subjectId } },
  });
  if (dup) return actionErr("conflict", "该条目已是系列成员");

  const num = (key: string): number | null => {
    const v = String(formData.get(key) ?? "").trim();
    return v && /^\d+$/.test(v) ? Number(v) : null;
  };
  const entryType = String(formData.get("entryType") ?? "tv");
  if (!["tv", "movie", "ova", "ona", "special", "spinoff"].includes(entryType)) {
    return actionErr("validation", "条目类型无效");
  }
  const seasonNo = num("seasonNo");
  const partNo = num("partNo") ?? 1;
  const timelineOrder = num("timelineOrder") ?? 0;
  const releaseOrder = num("releaseOrder") ?? 0;
  const isMain = formData.get("isMain") === "on";

  await prisma.franchiseSubject.create({
    data: { franchiseId, subjectId, seasonNo, partNo, entryType: entryType as "tv", timelineOrder, releaseOrder, isMain },
  });
  await writeChangeLog(prisma, {
    entityType: "franchise",
    entityId: franchiseId,
    action: "create",
    diff: { addMember: subjectId.toString(), seasonNo, partNo, entryType },
  });

  revalidateFranchise(franchise.slug);
  return actionOk("已加入成员");
}

export async function removeMembershipAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const membershipId = BigInt(String(formData.get("membershipId") ?? "0"));
  const member = await prisma.franchiseSubject.delete({ where: { id: membershipId } }).catch(() => null);
  if (member) {
    await writeChangeLog(prisma, {
      entityType: "franchise",
      entityId: member.franchiseId,
      action: "delete",
      diff: { removeMember: member.subjectId.toString() },
    });
    const franchise = await prisma.franchise.findUnique({ where: { id: member.franchiseId }, select: { slug: true } });
    revalidateFranchise(franchise?.slug ?? null);
  }
}

/** 成员行内编辑批量保存：formData 中 rows[<membershipId>].<field> 命名的输入 */
export async function updateMembershipOrderAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const franchiseId = BigInt(String(formData.get("franchiseId") ?? "0"));
  const franchise = await prisma.franchise.findUnique({ where: { id: franchiseId }, select: { slug: true } });
  if (!franchise) return actionErr("not_found", "系列不存在");

  const rows = new Map<string, Record<string, string>>();
  for (const [key, value] of formData.entries()) {
    const m = /^rows\[(\d+)\]\.(seasonNo|partNo|timelineOrder|releaseOrder|entryType|isMain)$/.exec(key);
    if (m) {
      const row = rows.get(m[1]) ?? {};
      row[m[2]] = String(value);
      rows.set(m[1], row);
    }
  }
  if (rows.size === 0) return actionErr("validation", "没有可保存的修改");

  const entryTypes = ["tv", "movie", "ova", "ona", "special", "spinoff"];
  await prisma.$transaction(async (tx) => {
    for (const [membershipIdRaw, row] of rows) {
      const membershipId = BigInt(membershipIdRaw);
      const data: Record<string, unknown> = {};
      if (row.seasonNo !== undefined) data.seasonNo = /^\d+$/.test(row.seasonNo) ? Number(row.seasonNo) : null;
      if (row.partNo !== undefined) data.partNo = /^\d+$/.test(row.partNo) ? Number(row.partNo) : 1;
      if (row.timelineOrder !== undefined) data.timelineOrder = /^\d+$/.test(row.timelineOrder) ? Number(row.timelineOrder) : 0;
      if (row.releaseOrder !== undefined) data.releaseOrder = /^\d+$/.test(row.releaseOrder) ? Number(row.releaseOrder) : 0;
      if (row.entryType !== undefined && entryTypes.includes(row.entryType)) data.entryType = row.entryType;
      if (row.isMain !== undefined) data.isMain = row.isMain === "on";
      await tx.franchiseSubject.update({ where: { id: membershipId }, data: data as never });
    }
    await writeChangeLog(tx, {
      entityType: "franchise",
      entityId: franchiseId,
      action: "update",
      diff: { reorder: rows.size },
    });
  });

  revalidateFranchise(franchise.slug);
  return actionOk(`已保存 ${rows.size} 行`);
}

// ---------- 合并系列（成员并入本系列，另一系列删除） ----------

export async function mergeFranchiseAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const targetId = BigInt(String(formData.get("franchiseId") ?? "0")); // 当前系列（接收方）
  const sourceRaw = String(formData.get("sourceId") ?? "");
  if (!/^\d+$/.test(sourceRaw)) return actionErr("validation", "请选择要并入的系列");
  const sourceId = BigInt(sourceRaw);
  if (sourceId === targetId) return actionErr("validation", "不能合并到自身");

  const [target, source] = await Promise.all([
    prisma.franchise.findUnique({ where: { id: targetId } }),
    prisma.franchise.findUnique({ where: { id: sourceId } }),
  ]);
  if (!target || !source) return actionErr("not_found", "系列不存在");

  await prisma.$transaction(async (tx) => {
    const memberships = await tx.franchiseSubject.findMany({ where: { franchiseId: sourceId } });
    let moved = 0;
    for (const m of memberships) {
      const dup = await tx.franchiseSubject.findUnique({
        where: { franchiseId_subjectId: { franchiseId: targetId, subjectId: m.subjectId } },
      });
      if (dup) {
        await tx.franchiseSubject.delete({ where: { id: m.id } }); // 冲突：保留目标成员，丢弃源
      } else {
        await tx.franchiseSubject.update({ where: { id: m.id }, data: { franchiseId: targetId } });
        moved += 1;
      }
    }
    // 目标未设封面时继承源封面
    if (target.coverSubjectId == null && source.coverSubjectId != null) {
      await tx.franchise.update({ where: { id: targetId }, data: { coverSubjectId: source.coverSubjectId } });
    }
    await tx.franchise.delete({ where: { id: sourceId } }); // slug 随删除释放
    await writeChangeLog(tx, {
      entityType: "franchise",
      entityId: targetId,
      action: "update",
      diff: { mergeFrom: sourceId.toString(), slug: source.slug, movedMembers: moved },
    });
    await writeChangeLog(tx, {
      entityType: "franchise",
      entityId: sourceId,
      action: "delete",
      diff: { mergedInto: targetId.toString(), name: source.name },
    });
  });

  revalidateFranchise(target.slug);
  revalidateFranchise(source.slug);
  return actionOk(`已将「${source.name}」的成员并入本系列`);
}

// ---------- 删除系列（成员关系级联删除，条目保留） ----------

export async function deleteFranchiseAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("franchiseId") ?? "0"));
  const franchise = await prisma.franchise.findUnique({ where: { id }, select: { slug: true, name: true } });
  if (!franchise) return actionErr("not_found", "系列不存在");

  await prisma.$transaction([
    prisma.franchise.delete({ where: { id } }), // franchise_subject 级联删除；subject 本体不受影响
    prisma.changeLog.create({
      data: { entityType: "franchise", entityId: id, action: "delete", diff: { name: franchise.name, slug: franchise.slug }, operator: "admin" },
    }),
  ]);

  revalidateFranchise(franchise.slug);
  redirect("/admin/franchises");
}
