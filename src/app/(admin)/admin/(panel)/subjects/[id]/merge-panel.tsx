"use client";

// 合并条目（§8.6）：选择目标 + 策略（exclude=源下架 / include=源保留），确认后执行
import { useActionState, useState } from "react";
import { mergeSubjectAction } from "./actions";
import { SubjectSearchSelect, type SubjectHit } from "../../subject-search-select";
import { ConfirmSubmit } from "@/components/confirm-submit";

export function MergePanel({ subjectId, subjectName }: { subjectId: string; subjectName: string }) {
  const [target, setTarget] = useState<SubjectHit | null>(null);
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await mergeSubjectAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="targetId" value={target?.id ?? ""} />
      <p className="text-sm text-text-secondary">
        将「{subjectName}」的数据（别名、外部 ID、PV、关联、系列归属、字段锁定）并入另一条目。此操作不可自动撤销。
      </p>
      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <span className="mb-1 block text-xs font-medium text-text-secondary">合并目标条目 *</span>
          {target ? (
            <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-hairline bg-primary-2 px-3">
              <span className="truncate text-sm text-text-emphasis">{target.nameCn || target.name}</span>
              <button type="button" onClick={() => setTarget(null)} className="shrink-0 text-xs text-text-tertiary hover:text-hue-red">
                移除
              </button>
            </div>
          ) : (
            <SubjectSearchSelect onPick={setTarget} placeholder="搜索合并目标…" />
          )}
        </div>
        <fieldset className="flex items-center gap-4 pb-0.5 text-sm text-text-secondary">
          <legend className="sr-only">合并策略</legend>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="strategy" value="exclude" defaultChecked className="accent-[var(--oai-bg-primary)]" />
            并入后源条目下架
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="strategy" value="include" className="accent-[var(--oai-bg-primary)]" />
            源条目保留
          </label>
        </fieldset>
      </div>
      {target && (
        <ConfirmSubmit
          label="执行合并"
          title={`确认合并到「${target.nameCn || target.name}」？`}
          message="别名、PV、关联与系列归属将迁移到目标条目（重复项跳过）。选择「下架」时源条目将置为 hidden。"
          pending={pending}
        />
      )}
      {state && (
        <p className={`text-sm ${state.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>{state.message}</p>
      )}
    </form>
  );
}
