"use client";

import { useActionState } from "react";
import { createBatchAction, type CreateBatchState } from "../../actions";

export default function CreateBatchForm({
  seasons,
}: {
  seasons: { id: string; label: string }[];
}) {
  const [state, formAction, pending] = useActionState<CreateBatchState, FormData>(
    createBatchAction,
    {},
  );

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-neutral-600">季度</span>
          <select
            name="seasonId"
            required
            defaultValue=""
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
          >
            <option value="" disabled>
              选择季度…
            </option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-neutral-600">
            来源（AI 写入通道标记）
          </span>
          <select
            name="source"
            defaultValue="manual"
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
          >
            <option value="manual">手工</option>
            <option value="ai">AI</option>
            <option value="mixed">混合</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-neutral-600">
            文件名（可选）
          </span>
          <input
            type="text"
            name="filename"
            placeholder="如 2026-fall-收集表.xlsx"
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
          />
        </label>
      </div>

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          批次已创建，AI 客户端可按该 batch_id 写入 import_staging。
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "创建中…" : "创建空批次"}
        </button>
      </div>
    </form>
  );
}
