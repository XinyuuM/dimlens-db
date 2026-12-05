"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { uploadSheetAction } from "./actions";
import { FormField, selectCls, btnPrimary } from "@/components/admin-ui";

function SubmitBtn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={btnPrimary}>
      {pending ? "上传中…" : label}
    </button>
  );
}

/** 上传收集表（§8.4）：.xlsx（条目 + PV清单 两 Sheet）或条目 .csv + PV 清单 .csv（可选第二文件） */
export function UploadSheetForm({ batches }: { batches: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [batchId, setBatchId] = useState(batches[0]?.id ?? "");
  const [state, formAction] = useActionState(uploadSheetAction, null);
  const router = useRouter();

  // 上传成功 → 跳转批次详情
  useEffect(() => {
    if (state?.ok && batchId) router.push(`/admin/import/${batchId}`);
  }, [state, batchId, router]);

  return (
    <section className="flex-1 rounded-md border border-hairline bg-surface">
      <header className="border-b border-hairline px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between text-sm font-medium text-text-emphasis"
        >
          上传收集表
          <span aria-hidden className="text-text-tertiary">{open ? "−" : "+"}</span>
        </button>
      </header>
      {open && (
        <form action={formAction} className="grid gap-3 p-4 sm:grid-cols-2">
          {batches.length === 0 ? (
            <p className="text-sm text-text-tertiary sm:col-span-2">
              暂无可上传的批次（需 created / staged / reviewing 状态）。请先「新建批次」。
            </p>
          ) : (
            <>
              <FormField label="目标批次" htmlFor="up-batch" className="sm:col-span-2">
                <select
                  id="up-batch"
                  name="batchId"
                  className={`${selectCls} w-full`}
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                label="收集表（.xlsx 或条目 .csv）"
                htmlFor="up-sheet"
                hint="xlsx 需含「条目」「PV清单」两个 Sheet；必填仅「原名、类型」"
                error={state && !state.ok ? state.fieldErrors?.sheet : undefined}
              >
                <input
                  id="up-sheet"
                  name="sheet"
                  type="file"
                  accept=".xlsx,.csv"
                  required
                  className="file:mr-3 file:h-7 file:rounded-sm file:border-0 file:bg-primary-2 file:px-2.5 file:text-sm file:text-text-emphasis text-sm text-text-secondary"
                />
              </FormField>
              <FormField label="PV 清单 .csv（可选）" htmlFor="up-pv" hint="仅当收集表不含 PV 清单 Sheet 时使用">
                <input
                  id="up-pv"
                  name="pvCsv"
                  type="file"
                  accept=".csv"
                  className="file:mr-3 file:h-7 file:rounded-sm file:border-0 file:bg-primary-2 file:px-2.5 file:text-sm file:text-text-emphasis text-sm text-text-secondary"
                />
              </FormField>
              <div className="sm:col-span-2">
                {state && !state.ok && <p className="mb-2 text-sm text-hue-red">{state.message}</p>}
                {state?.ok && <p className="mb-2 text-sm text-[#3a843f] dark:text-hue-lime">{state.data}</p>}
                <SubmitBtn label="上传并暂存" />
              </div>
            </>
          )}
        </form>
      )}
    </section>
  );
}
