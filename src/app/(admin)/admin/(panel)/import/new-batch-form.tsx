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

/** 新建批次：年份（手填）+ 季度（下拉）+ 来源 + 备注（成功后由 Action redirect 到批次详情；季度不存在时由 Action 自动创建） */
export function NewBatchForm({ currentYear, currentQuarter }: { currentYear: number; currentQuarter: number }) {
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
        <form
          action={formAction}
          className="grid gap-3 p-4 sm:grid-cols-[120px_1fr_1fr_auto] sm:items-end"
        >
          <FormField label="年份" htmlFor="nb-year" error={state && !state.ok ? state.fieldErrors?.year : undefined}>
            <input
              id="nb-year"
              name="year"
              type="number"
              inputMode="numeric"
              min={2000}
              max={2100}
              step={1}
              placeholder="20XX"
              defaultValue={currentYear}
              className={inputCls}
            />
          </FormField>
          <FormField label="季度" htmlFor="nb-quarter" error={state && !state.ok ? state.fieldErrors?.quarter : undefined}>
            <select id="nb-quarter" name="quarter" className={`${selectCls} w-full`} defaultValue={currentQuarter}>
              <option value={1}>冬（1–3 月）</option>
              <option value={2}>春（4–6 月）</option>
              <option value={3}>夏（7–9 月）</option>
              <option value={4}>秋（10–12 月）</option>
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
          <div className="sm:col-span-4">
            {state && !state.ok && <p className="mb-2 text-sm text-hue-red">{state.message}</p>}
            <SubmitBtn />
          </div>
        </form>
      )}
    </section>
  );
}
