"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { createBatchAction } from "./actions";
import { FormField, inputCls, selectCls, btnPrimary } from "@/components/admin-ui";

function SubmitBtn() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={btnPrimary}>
      {pending ? "创建中…" : "创建批次"}
    </button>
  );
}

/** 新建批次：季度 + 来源 + 备注（成功后由 Action redirect 到批次详情） */
export function NewBatchForm({ seasons }: { seasons: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(createBatchAction, null);

  return (
    <section className="flex-1 rounded-md border border-hairline bg-surface">
      <header className="border-b border-hairline px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between text-sm font-medium text-text-emphasis"
        >
          新建批次
          <span aria-hidden className="text-text-tertiary">{open ? "−" : "+"}</span>
        </button>
      </header>
      {open && (
        <form action={formAction} className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <FormField label="目标季度" htmlFor="nb-season" error={state && !state.ok ? state.fieldErrors?.seasonId : undefined}>
            <select id="nb-season" name="seasonId" className={`${selectCls} w-full`} defaultValue={seasons[0]?.id ?? ""}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="来源" htmlFor="nb-source">
            <select id="nb-source" name="source" className={`${selectCls} w-full`} defaultValue="ai">
              <option value="ai">AI 收集</option>
              <option value="manual">人工</option>
              <option value="mixed">混合</option>
            </select>
          </FormField>
          <FormField label="备注文件名（可选）" htmlFor="nb-filename" className="sm:col-span-2">
            <input id="nb-filename" name="filename" type="text" className={inputCls} placeholder="如 2026Q4-ai-汇总" />
          </FormField>
          <div className="sm:col-span-3">
            {state && !state.ok && <p className="mb-2 text-sm text-hue-red">{state.message}</p>}
            <SubmitBtn />
          </div>
        </form>
      )}
    </section>
  );
}
