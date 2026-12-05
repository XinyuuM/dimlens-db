"use client";

// 危险区（§8.6）：物理删除条目（级联删除别名 / 关联 / PV / 章节），二次确认后跳回列表
import { useActionState } from "react";
import { deleteSubjectAction } from "./actions";
import { ConfirmSubmit } from "@/components/confirm-submit";

export function DangerZone({ subjectId, subjectName }: { subjectId: string; subjectName: string }) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await deleteSubjectAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message }; // 成功时 action 内 redirect
    },
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="subjectId" value={subjectId} />
      <p className="text-sm text-text-secondary">
        从数据库中永久删除「{subjectName}」及其别名、关联、PV、章节等全部关联数据。若只是想暂时隐藏，请使用「可见性 = 已下架」。
      </p>
      <ConfirmSubmit
        label="永久删除条目"
        title={`确认删除「${subjectName}」？`}
        message="该操作物理删除数据库记录，不可撤销。已发布的条目将从前台立即消失。"
        pending={pending}
      />
      {state && !state.ok && <p className="text-sm text-hue-red">{state.message}</p>}
    </form>
  );
}
