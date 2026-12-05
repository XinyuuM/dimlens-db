"use server";

// 条目校对 Action（§8.6）：全部写 change_log（§6.4），发布可见性变更时失效公开页缓存
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionErr, actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { writeChangeLog } from "@/lib/changelog";
import { prisma } from "@/lib/db";
import { SLUG_RE } from "@/lib/slug";

type Msg = ActionResult<string>;

function revalidateSubject(slug: string | null) {
  revalidatePath("/admin/subjects");
  revalidatePath("/admin");
  if (slug) {
    revalidatePath(`/anime/${slug}`);
    revalidatePath("/schedule");
    revalidatePath("/");
  }
}

// ---------- 1. 保存基础字段 ----------

export async function saveSubjectAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const idRaw = String(formData.get("subjectId") ?? "");
  if (!/^\d+$/.test(idRaw)) return actionErr("validation", "条目 ID 无效");
  const id = BigInt(idRaw);

  const subject = await prisma.subject.findUnique({ where: { id } });
  if (!subject) return actionErr("not_found", "条目不存在");

  const medium = String(formData.get("medium") ?? subject.medium);
  if (!["tv", "movie", "ova", "ona", "special", "other"].includes(medium)) {
    return actionErr("validation", "类型无效", { medium: "无效类型" });
  }
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return actionErr("validation", "原名必填", { name: "必填" });

  // §9.5：后台可改 slug；旧 URL 不做 301（P0 接受），改后新旧两个路径都失效缓存
  const slug = String(formData.get("slug") ?? "").trim();
  if (!SLUG_RE.test(slug)) {
    return actionErr("validation", "slug 仅限小写字母、数字与连字符", { slug: "格式无效" });
  }
  if (slug !== subject.slug) {
    const taken = await prisma.subject.findUnique({ where: { slug }, select: { id: true, name: true } });
    if (taken && taken.id !== subject.id) {
      return actionErr("conflict", `slug 已被「${taken.name}」占用`, { slug: "已被占用" });
    }
  }

  const dataStatus = String(formData.get("dataStatus") ?? subject.dataStatus);
  if (!["draft", "reviewing", "published", "hidden"].includes(dataStatus)) {
    return actionErr("validation", "可见性无效", { dataStatus: "无效状态" });
  }

  const dateRaw = String(formData.get("date") ?? "").trim();
  const airTimeRaw = String(formData.get("airTime") ?? "").trim();
  const epsRaw = String(formData.get("eps") ?? "").trim();
  const totalRaw = String(formData.get("totalEpisodes") ?? "").trim();
  const weekdayRaw = String(formData.get("airWeekday") ?? "").trim();

  const date = dateRaw ? new Date(`${dateRaw}T00:00:00Z`) : null;
  if (dateRaw && (!date || Number.isNaN(date.getTime()))) {
    return actionErr("validation", "首播日期格式应为 YYYY-MM-DD", { date: "格式错误" });
  }
  const airTime = /^\d{1,2}:\d{2}$/.test(airTimeRaw) ? new Date(timeMin(airTimeRaw) * 60000) : null;
  const eps = epsRaw ? Number(epsRaw) : null;
  const totalEpisodes = totalRaw ? Number(totalRaw) : null;
  if ((eps != null && (!Number.isInteger(eps) || eps < 0)) || (totalEpisodes != null && (!Number.isInteger(totalEpisodes) || totalEpisodes < 0))) {
    return actionErr("validation", "话数必须为非负整数");
  }
  const airWeekday = weekdayRaw ? Number(weekdayRaw) : null;
  if (airWeekday != null && !(airWeekday >= 1 && airWeekday <= 7)) {
    return actionErr("validation", "星期必须为 1–7", { airWeekday: "1–7" });
  }

  const next = {
    slug,
    medium,
    name,
    nameCn: String(formData.get("nameCn") ?? "").trim() || null,
    summary: String(formData.get("summary") ?? "").trim() || null,
    date,
    eps,
    totalEpisodes,
    platform: String(formData.get("platform") ?? "").trim() || null,
    coverUrl: String(formData.get("coverUrl") ?? "").trim() || null,
    heroUrl: String(formData.get("heroUrl") ?? "").trim() || null,
    airWeekday,
    airTime,
    nsfw: formData.get("nsfw") === "on",
    dataStatus,
  } satisfies Record<string, unknown>;

  const cur = subject as unknown as Record<string, unknown>;
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    const c = cur[k];
    const same =
      c instanceof Date && v instanceof Date
        ? c.getTime() === v.getTime()
        : (c instanceof Date || v instanceof Date) && (c == null || v == null)
          ? false
          : (c ?? null) === (v ?? null) || String(c ?? "") === String(v ?? "");
    if (!same) {
      before[k] = c instanceof Date ? c.toISOString() : (c ?? null);
      after[k] = v instanceof Date ? v.toISOString() : v;
    }
  }

  await prisma.subject.update({ where: { id }, data: next as never });
  if (Object.keys(after).length > 0) {
    await writeChangeLog(prisma, {
      entityType: "subject",
      entityId: id,
      action: "update",
      diff: { before, after, fields: Object.keys(after) },
    });
  }

  revalidateSubject(subject.slug);
  if (slug !== subject.slug) revalidateSubject(slug);
  return actionOk("已保存");
}

function timeMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// ---------- 2/3. 别名增删 ----------

export async function addAliasAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("subjectId") ?? "0"));
  const alias = String(formData.get("alias") ?? "").trim();
  const lang = String(formData.get("lang") ?? "").trim() || null;
  if (!alias) return actionErr("validation", "别名不能为空", { alias: "必填" });
  const subject = await prisma.subject.findUnique({ where: { id }, select: { slug: true } });
  if (!subject) return actionErr("not_found", "条目不存在");

  const exists = await prisma.subjectAlias.findFirst({ where: { subjectId: id, alias } });
  if (exists) return actionErr("conflict", "该别名已存在");
  await prisma.subjectAlias.create({ data: { subjectId: id, alias: alias.slice(0, 191), lang, source: "manual" } });
  await writeChangeLog(prisma, { entityType: "subject", entityId: id, action: "create", diff: { alias } });
  revalidateSubject(subject.slug);
  return actionOk("已添加别名");
}

export async function deleteAliasAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const aliasId = BigInt(String(formData.get("aliasId") ?? "0"));
  const alias = await prisma.subjectAlias.delete({ where: { id: aliasId } }).catch(() => null);
  if (alias) {
    await writeChangeLog(prisma, {
      entityType: "subject",
      entityId: alias.subjectId,
      action: "delete",
      diff: { alias: alias.alias },
    });
    const subject = await prisma.subject.findUnique({ where: { id: alias.subjectId }, select: { slug: true } });
    revalidateSubject(subject?.slug ?? null);
  }
}

// ---------- 4/5. 关联增删 ----------

export async function addRelationAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("subjectId") ?? "0"));
  const relatedRaw = String(formData.get("relatedSubjectId") ?? "");
  const relation = String(formData.get("relation") ?? "").trim();
  if (!/^\d+$/.test(relatedRaw)) return actionErr("validation", "请选择关联条目");
  if (!relation) return actionErr("validation", "请填写关联描述（如 续集 / 前传）", { relation: "必填" });

  const subject = await prisma.subject.findUnique({ where: { id }, select: { slug: true } });
  if (!subject) return actionErr("not_found", "条目不存在");
  const relatedId = BigInt(relatedRaw);
  if (relatedId === id) return actionErr("validation", "不能关联自身");
  const relationGroup = String(formData.get("relationGroup") ?? "OTHER");
  if (!["MAIN", "BRANCH", "ADAPTATION", "OTHER"].includes(relationGroup)) {
    return actionErr("validation", "分组无效", { relationGroup: "无效分组" });
  }

  const exists = await prisma.subjectRelation.findFirst({
    where: { subjectId: id, relatedSubjectId: relatedId, relation },
  });
  if (exists) return actionErr("conflict", "该关联已存在");

  await prisma.subjectRelation.create({
    data: {
      subjectId: id,
      relatedSubjectId: relatedId,
      relation: relation.slice(0, 64),
      relationGroup: relationGroup as "MAIN" | "BRANCH" | "ADAPTATION" | "OTHER",
      source: "manual",
      sort: 0,
    },
  });
  await writeChangeLog(prisma, {
    entityType: "subject",
    entityId: id,
    action: "create",
    diff: { relation, relatedSubjectId: relatedId.toString() },
  });
  revalidateSubject(subject.slug);
  return actionOk("已添加关联");
}

export async function removeRelationAction(formData: FormData): Promise<void> {
  const denied = await requireAdminAction();
  if (denied) return;
  const relationId = BigInt(String(formData.get("relationId") ?? "0"));
  const rel = await prisma.subjectRelation.delete({ where: { id: relationId } }).catch(() => null);
  if (rel) {
    await writeChangeLog(prisma, {
      entityType: "subject",
      entityId: rel.subjectId,
      action: "delete",
      diff: { relation: rel.relation, relatedSubjectId: rel.relatedSubjectId.toString() },
    });
    const subject = await prisma.subject.findUnique({ where: { id: rel.subjectId }, select: { slug: true } });
    revalidateSubject(subject?.slug ?? null);
  }
}

// ---------- 6. 字段锁定（field_override）----------

export async function toggleLockAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("subjectId") ?? "0"));
  const fieldName = String(formData.get("fieldName") ?? "");
  const allowed = ["name", "nameCn", "summary", "coverUrl", "heroUrl", "date", "eps", "totalEpisodes", "platform", "airWeekday", "airTime"];
  if (!allowed.includes(fieldName)) return actionErr("validation", "字段不在可锁定范围");

  const subject = await prisma.subject.findUnique({ where: { id } });
  if (!subject) return actionErr("not_found", "条目不存在");

  const existing = await prisma.fieldOverride.findUnique({
    where: { entityType_entityId_fieldName: { entityType: "subject", entityId: id, fieldName } },
  });

  if (existing?.isLocked) {
    await prisma.fieldOverride.delete({ where: { id: existing.id } });
    await writeChangeLog(prisma, {
      entityType: "subject",
      entityId: id,
      action: "lock",
      diff: { field: fieldName, isLocked: false },
    });
  } else {
    const cur = (subject as unknown as Record<string, unknown>)[fieldName];
    await prisma.fieldOverride.upsert({
      where: { entityType_entityId_fieldName: { entityType: "subject", entityId: id, fieldName } },
      create: {
        entityType: "subject",
        entityId: id,
        fieldName,
        value: cur instanceof Date ? cur.toISOString() : (cur as never),
        isLocked: true,
        operator: "admin",
      },
      update: { value: cur instanceof Date ? cur.toISOString() : (cur as never), isLocked: true, operator: "admin" },
    });
    await writeChangeLog(prisma, {
      entityType: "subject",
      entityId: id,
      action: "lock",
      diff: { field: fieldName, isLocked: true },
    });
  }
  revalidateSubject(subject.slug);
  return actionOk(existing?.isLocked ? "已解锁字段" : "已锁定字段（导入批次将跳过该字段）");
}

// ---------- 7. 合并条目 ----------

export async function mergeSubjectAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const sourceIdRaw = String(formData.get("subjectId") ?? "");
  const targetRaw = String(formData.get("targetId") ?? "");
  const strategy = String(formData.get("strategy") ?? "exclude");
  if (!/^\d+$/.test(sourceIdRaw) || !/^\d+$/.test(targetRaw)) {
    return actionErr("validation", "请选择合并目标条目");
  }
  if (!["exclude", "include"].includes(strategy)) return actionErr("validation", "合并策略无效");

  const sourceId = BigInt(sourceIdRaw);
  const targetId = BigInt(targetRaw);
  if (sourceId === targetId) return actionErr("validation", "不能合并到自身");

  const [source, target] = await Promise.all([
    prisma.subject.findUnique({ where: { id: sourceId } }),
    prisma.subject.findUnique({ where: { id: targetId }, select: { id: true, slug: true, name: true, nameCn: true } }),
  ]);
  if (!source || !target) return actionErr("not_found", "条目不存在");

  await prisma.$transaction(async (tx) => {
    // 源别名 + 源原名并入目标（skipDuplicates 兜底防重复）
    const aliases = await tx.subjectAlias.findMany({ where: { subjectId: sourceId } });
    const aliasData = [
      ...aliases.map((a) => ({ subjectId: targetId, alias: a.alias, source: a.source })),
      { subjectId: targetId, alias: source.name, source: "manual" as const },
    ];
    await tx.subjectAlias.createMany({ data: aliasData, skipDuplicates: true });

    // 外部 ID 并入（改指向目标）
    const extIds = await tx.externalIdMap.findMany({ where: { entityType: "subject", entityId: sourceId } });
    for (const e of extIds) {
      await tx.externalIdMap.update({ where: { id: e.id }, data: { entityId: targetId } }).catch(() => undefined);
    }

    // PV 迁移
    await tx.pv.updateMany({ where: { subjectId: sourceId }, data: { subjectId: targetId } });

    // 关联迁移（去重冲突忽略）
    const relFrom = await tx.subjectRelation.findMany({ where: { subjectId: sourceId } });
    for (const r of relFrom) {
      const dup = await tx.subjectRelation.findFirst({
        where: { subjectId: targetId, relatedSubjectId: r.relatedSubjectId, relation: r.relation },
      });
      if (!dup) {
        await tx.subjectRelation.update({ where: { id: r.id }, data: { subjectId: targetId } });
      } else {
        await tx.subjectRelation.delete({ where: { id: r.id } });
      }
    }
    const relTo = await tx.subjectRelation.findMany({ where: { relatedSubjectId: sourceId } });
    for (const r of relTo) {
      const dup = await tx.subjectRelation.findFirst({
        where: { relatedSubjectId: targetId, subjectId: r.subjectId, relation: r.relation },
      });
      if (!dup) {
        await tx.subjectRelation.update({ where: { id: r.id }, data: { relatedSubjectId: targetId } });
      } else {
        await tx.subjectRelation.delete({ where: { id: r.id } });
      }
    }

    // 系列归属迁移（冲突跳过）
    const memberships = await tx.franchiseSubject.findMany({ where: { subjectId: sourceId } });
    for (const m of memberships) {
      const dup = await tx.franchiseSubject.findUnique({
        where: { franchiseId_subjectId: { franchiseId: m.franchiseId, subjectId: targetId } },
      });
      if (!dup) {
        await tx.franchiseSubject.update({ where: { id: m.id }, data: { subjectId: targetId } });
      } else {
        await tx.franchiseSubject.delete({ where: { id: m.id } });
      }
    }

    // 字段锁定迁移（冲突跳过）
    const overrides = await tx.fieldOverride.findMany({ where: { entityType: "subject", entityId: sourceId } });
    for (const o of overrides) {
      const dup = await tx.fieldOverride.findUnique({
        where: { entityType_entityId_fieldName: { entityType: "subject", entityId: targetId, fieldName: o.fieldName } },
      });
      if (!dup) {
        await tx.fieldOverride.update({ where: { id: o.id }, data: { entityId: targetId } });
      } else {
        await tx.fieldOverride.delete({ where: { id: o.id } });
      }
    }

    // 策略后处理
    if (strategy === "exclude") {
      await tx.subject.update({
        where: { id: sourceId },
        data: { dataStatus: "hidden", nameCn: source.nameCn ? `${source.nameCn}（已并入）` : null },
      });
    }

    await writeChangeLog(tx, {
      entityType: "subject",
      entityId: targetId,
      action: "update",
      diff: {
        mergeFrom: sourceId.toString(),
        strategy,
        aliases: aliases.length,
        extIds: extIds.length,
      },
    });
    await writeChangeLog(tx, {
      entityType: "subject",
      entityId: sourceId,
      action: strategy === "exclude" ? "delete" : "update",
      diff: { mergedInto: targetId.toString(), strategy },
    });
  });

  revalidateSubject(target.slug);
  revalidateSubject(source.slug);
  return actionOk(
    strategy === "exclude"
      ? `已并入「${target.nameCn || target.name}」，源条目已下架`
      : `已并入「${target.nameCn || target.name}」，源条目保留`,
  );
}

// ---------- 8. 删除条目（危险）----------

export async function deleteSubjectAction(_prev: Msg | null, formData: FormData): Promise<Msg> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const id = BigInt(String(formData.get("subjectId") ?? "0"));
  const subject = await prisma.subject.findUnique({ where: { id }, select: { slug: true, name: true, nameCn: true } });
  if (!subject) return actionErr("not_found", "条目不存在");

  await prisma.$transaction([
    prisma.subject.delete({ where: { id } }),
    prisma.changeLog.create({
      data: {
        entityType: "subject",
        entityId: id,
        action: "delete",
        diff: { name: subject.name, nameCn: subject.nameCn, slug: subject.slug },
        operator: "admin",
      },
    }),
  ]);

  revalidatePath("/admin/subjects");
  revalidatePath("/admin");
  redirect("/admin/subjects");
}
