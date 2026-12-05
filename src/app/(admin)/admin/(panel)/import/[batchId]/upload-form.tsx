"use client";

import { useActionState } from "react";
import { uploadStagingAction, type UploadState } from "./actions";
import SubmitButton from "./submit-button";

export default function UploadForm({ batchId }: { batchId: string }) {
  const [state, formAction] = useActionState<UploadState, FormData>(
    uploadStagingAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="batchId" value={batchId} />
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          name="files"
          multiple
          accept=".xlsx,.xlsm,.xls,.csv"
          required
          className="max-w-full grow rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-neutral-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
        />
        <SubmitButton
          className="shrink-0 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"
          pendingLabel="解析中…"
        >
          解析并写入暂存
        </SubmitButton>
      </div>
      <p className="text-xs leading-5 text-neutral-500">
        支持 xlsx（含「条目」「PV清单」两个 Sheet）或 CSV（两个文件分别上传，表头需含「原名」/「条目原名」）；
        单文件 ≤10MB、≤2000 行。重复上传按批次 + 行号覆盖，不会产生重复数据。
      </p>
      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {state.ok}
        </p>
      )}
    </form>
  );
}
