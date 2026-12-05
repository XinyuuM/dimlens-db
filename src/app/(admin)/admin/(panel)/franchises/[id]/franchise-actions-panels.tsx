"use client";

// 系列合并面板（§8.7）+ 删除危险区
import { useActionState, useState } from "react";
import { deleteFranchiseAction, mergeFranchiseAction } from "../actions";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { selectCls } from "@/components/admin-ui";

/** 将另一系列的成员并入当前系列，另一系列删除（slug 释放） */
export function MergeFranchisePanel({ franchiseId, franchiseName, others }: { franchiseId: string; franchiseName: string; others: { id: string; name: string }[] }) {
  const [sourceId, setSourceId] = useState("");
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await mergeFranchiseAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  if (others.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无其他系列可合并</p>;
  }
  const source = others.find((o) => o.id === sourceId);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="franchiseId" value={franchiseId} />
      <input type="hidden" name="sourceId" value={sourceId} />
      <p className="text-sm text-text-secondary">
        选择另一系列，其成员将并入「{franchiseName}」（重复成员丢弃源），该系列随后被删除且 slug 释放。不可自动撤销。
      </p>
      <select
        value={sourceId}
        onChange={(e) => setSourceId(e.target.value)}
        className={`${selectCls} w-full max-w-md`}
        aria-label="要并入的系列"
      >
        <option value="">选择要并入的系列…</option>
        {others.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
      {source && (
        <ConfirmSubmit
          label="执行合并"
          title={`将「${source.name}」并入本系列？`}
          message="成员迁移（重复项丢弃源）后该系列将被删除。"
          pending={pending}
        />
      )}
      {state && (
        <p className={`text-sm ${state.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>{state.message}</p>
      )}
    </form>
  );
}

/** 删除系列（成员关系级联删除，条目保留），成功后跳回列表 */
export function DeleteFranchiseZone({ franchiseId, franchiseName }: { franchiseId: string; franchiseName: string }) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await deleteFranchiseAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="franchiseId" value={franchiseId} />
      <p className="text-sm text-text-secondary">
        删除系列「{franchiseName}」本身：成员条目不会被删除，仅解除归属关系。系列页与 slug 将立即失效。
      </p>
      <ConfirmSubmit
        label="删除系列"
        title={`确认删除系列「${franchiseName}」？`}
        message="系列本身删除、成员归属解除；条目数据不受影响。"
        pending={pending}
      />
      {state && !state.ok && <p className="text-sm text-hue-red">{state.message}</p>}
    </form>
  );
}
