"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  autoMatchBatchAction,
  promoteBatchAction,
  publishBatchAction,
  rollbackBatchAction,
  validateBatchAction,
} from "./actions";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { btnGhost, btnPrimary } from "@/components/admin-ui";
import type { ActionResult } from "@/lib/action-result";

// Action 签名本就是 (prev: Msg | null, fd) => Promise<Msg>，可直接交给 useActionState
const useMsg = (action: (prev: ActionResult<string> | null, fd: FormData) => Promise<ActionResult<string>>) =>
  useActionState(action, null);

function Btn({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className ?? btnGhost}>
      {children}
    </button>
  );
}

/** 批次操作按钮组（按 §9.1 状态机渲染可用动作） */
export function BatchActions({
  batchId,
  status,
}: {
  batchId: string;
  status: string;
}) {
  const [validateState, validateAction] = useMsg(validateBatchAction);
  const [matchState, matchAction] = useMsg(autoMatchBatchAction);
  const [promoteState, promoteAction] = useMsg(promoteBatchAction);
  const [publishState, publishAction] = useMsg(publishBatchAction);
  const [rollbackState, rollbackAction] = useMsg(rollbackBatchAction);

  const canValidate = status === "staged" || status === "reviewing";
  const canMatch = status === "staged" || status === "reviewing";
  const canPromote = status === "reviewing";
  const canPublish = status === "imported";
  const canRollback = status === "imported" || status === "failed";

  const results: ActionResult<string>[] = [validateState, matchState, promoteState, publishState, rollbackState].filter(
    (s): s is ActionResult<string> => s != null,
  );
  const last = results[results.length - 1];

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {canValidate && (
          <form action={validateAction}>
            <input type="hidden" name="batchId" value={batchId} />
            <Btn>校验</Btn>
          </form>
        )}
        {canMatch && (
          <form action={matchAction}>
            <input type="hidden" name="batchId" value={batchId} />
            <Btn>自动匹配</Btn>
          </form>
        )}
        {canPromote && (
          <form action={promoteAction}>
            <input type="hidden" name="batchId" value={batchId} />
            <Btn className={btnPrimary}>提升入库</Btn>
          </form>
        )}
        {canPublish && (
          <form action={publishAction}>
            <input type="hidden" name="batchId" value={batchId} />
            <Btn className={btnPrimary}>发布到前台</Btn>
          </form>
        )}
        {canRollback && (
          <form action={rollbackAction}>
            <input type="hidden" name="batchId" value={batchId} />
            <ConfirmSubmit
              label="回滚批次"
              title="回滚整个批次？"
              message="将删除本批次新建的草稿条目、恢复本批次覆盖的字段值、移除本批次创建的 PV。该操作不可撤销。"
            />
          </form>
        )}
      </div>
      {last && (
        <p className={`text-sm ${last.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>
          {last.ok ? last.data : last.message}
        </p>
      )}
    </div>
  );
}
