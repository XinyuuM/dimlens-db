"use client";

import { useActionState } from "react";
import { autoMatchBatchAction, type AutoMatchState } from "./match-actions";
import SubmitButton from "./submit-button";

export default function AutoMatchForm({ batchId }: { batchId: string }) {
  const [state, formAction] = useActionState<AutoMatchState, FormData>(
    autoMatchBatchAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="batchId" value={batchId} />
      <SubmitButton
        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
        pendingLabel="匹配中（限速请求，请稍候）…"
      >
        自动匹配全部未匹配行
      </SubmitButton>
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
      {state.ok && (
        <p className="max-w-md text-right text-xs text-emerald-700">{state.ok}</p>
      )}
    </form>
  );
}
