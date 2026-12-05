"use server";

// 条目搜索（换绑 / 关系新增 / 封面选择等共用；结果可安全跨序列化边界）
import { actionOk, requireAdminAction, type ActionResult } from "@/lib/action-result";
import { searchSubjectsAdmin } from "@/lib/queries/admin";

export type SubjectHit = {
  id: string;
  slug: string;
  name: string;
  nameCn: string | null;
  date: string | null;
  coverUrl: string | null;
};

export async function searchSubjectsAction(
  q: string,
): Promise<ActionResult<SubjectHit[]>> {
  const denied = await requireAdminAction();
  if (denied) return denied;
  const rows = await searchSubjectsAdmin(q, 10);
  return actionOk(
    rows.map((r) => ({
      id: r.id.toString(),
      slug: r.slug,
      name: r.name,
      nameCn: r.nameCn,
      date: r.date ? r.date.toISOString().slice(0, 10) : null,
      coverUrl: r.coverUrl,
    })),
  );
}
