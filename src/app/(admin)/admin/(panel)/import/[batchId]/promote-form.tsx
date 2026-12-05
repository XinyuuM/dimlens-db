"use client";

import { useActionState } from "react";
import { promoteBatchAction, type PromoteState } from "./actions";
import SubmitButton from "./submit-button";

export default function PromoteForm({ batchId }: { batchId: string }) {
  const [state, formAction] = useActionState<PromoteState, FormData>(
    promoteBatchAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="batchId" value={batchId} />
      <SubmitButton
        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        confirmText="确认入库？有效行将写入核心表（新建/合并条目、PV 候选），可整体回滚。"
        pendingLabel="入库中…"
      >
        确认入库
      </SubmitButton>
      {state.error && <p className="max-w-md text-right text-xs text-red-600">{state.error}</p>}
      {state.ok && (
        <p className="max-w-md text-right text-xs text-emerald-700">{state.ok}</p>
      )}
    </form>
  );
}
