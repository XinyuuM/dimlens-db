import { setRowSkipAction } from "./actions";
import MatchPanel from "./match-panel";
import SubmitButton from "./submit-button";
import type { StagingRowView } from "@/lib/admin-queries";

const ROW_STATUS_LABEL: Record<string, string> = {
  pending: "待处理",
  valid: "有效",
  invalid: "失败",
  imported: "已入库",
  skipped: "已跳过",
};

const ROW_STATUS_CLASS: Record<string, string> = {
  pending: "bg-neutral-100 text-neutral-600",
  valid: "bg-emerald-50 text-emerald-700",
  invalid: "bg-red-50 text-red-700",
  imported: "bg-sky-50 text-sky-700",
  skipped: "bg-amber-50 text-amber-700",
};

function MatchBadge({ row }: { row: StagingRowView }) {
  if (row.kind !== "entry") {
    return <span className="text-xs text-neutral-300">—</span>;
  }
  const s = row.bangumi;
  if (s?.matched) {
    return (
      <span className="inline-block max-w-full truncate rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
        ✓ #{s.bgm_id} {s.bgm_name_cn || s.bgm_name}
      </span>
    );
  }
  if (s?.suggestion) {
    return (
      <span className="inline-block max-w-full truncate rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
        建议 #{s.suggestion.id} {s.suggestion.name_cn || s.suggestion.name}
      </span>
    );
  }
  if (row.status === "valid" || row.status === "skipped") {
    return (
      <span className="inline-block rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500">
        {s?.error ? "未匹配" : "未匹配"}
      </span>
    );
  }
  return <span className="text-xs text-neutral-300">—</span>;
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-neutral-500">{label}</p>
      <pre className="max-h-56 overflow-auto rounded-lg bg-neutral-50 p-3 text-xs leading-5 text-neutral-700">
        {value == null ? "（空）" : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function RowItem({ row, batchId }: { row: StagingRowView; batchId: string }) {
  const skipped = row.status === "skipped";
  return (
    <li className="border-b border-neutral-100 last:border-0">
      <details className="group">
        <summary className="grid cursor-pointer grid-cols-[3rem_3.5rem_minmax(0,1fr)_minmax(0,1fr)_4rem_minmax(9rem,12rem)_4.5rem] items-center gap-2 px-4 py-2.5 text-sm hover:bg-neutral-50">
          <span className="font-mono text-xs text-neutral-400">#{row.rowNo}</span>
          <span className="text-xs text-neutral-500">
            {row.kind === "entry" ? "条目" : "PV"}
          </span>
          <span className="truncate">
            <span className="text-neutral-900">{row.title}</span>
            {row.subtitle && (
              <span className="ml-1 text-xs text-neutral-500">{row.subtitle}</span>
            )}
          </span>
          <span className="truncate text-xs text-neutral-500">{row.extra ?? "—"}</span>
          <span>
            <span
              className={`inline-block rounded-full px-2 py-0.5 text-xs ${
                ROW_STATUS_CLASS[row.status] ?? "bg-neutral-100 text-neutral-600"
              }`}
            >
              {ROW_STATUS_LABEL[row.status] ?? row.status}
            </span>
          </span>
          <span className="min-w-0 truncate">
            <MatchBadge row={row} />
          </span>
          <span className="text-right text-xs">
            {row.errors.length > 0 && (
              <span className="text-red-600">{row.errors.length} 错误</span>
            )}
            {row.errors.length > 0 && row.warnings.length > 0 && " / "}
            {row.warnings.length > 0 && (
              <span className="text-amber-600">{row.warnings.length} 警告</span>
            )}
            {row.errors.length === 0 && row.warnings.length === 0 && (
              <span className="text-neutral-400">—</span>
            )}
          </span>
        </summary>

        <div className="flex flex-col gap-4 border-t border-neutral-100 bg-neutral-50/60 px-4 py-4">
          {row.errors.length > 0 && (
            <ul className="flex flex-col gap-1">
              {row.errors.map((msg, i) => (
                <li key={i} className="text-xs text-red-600">
                  ✕ {msg}
                </li>
              ))}
            </ul>
          )}
          {row.warnings.length > 0 && (
            <ul className="flex flex-col gap-1">
              {row.warnings.map((msg, i) => (
                <li key={i} className="text-xs text-amber-600">
                  ! {msg}
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <JsonBlock label="原始行（raw_row）" value={row.raw} />
            <JsonBlock label="归一化结果（normalized）" value={row.normalized} />
          </div>
          {row.kind === "entry" && row.status !== "imported" && (
            <MatchPanel row={row} />
          )}
          {row.status !== "imported" && (
            <form action={setRowSkipAction} className="flex justify-end">
              <input type="hidden" name="batchId" value={batchId} />
              <input type="hidden" name="rowId" value={row.id} />
              <SubmitButton
                className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
                confirmText={
                  skipped
                    ? undefined
                    : "忽略此行？忽略后不计入成功/失败统计，可随时恢复。"
                }
              >
                {skipped ? "取消跳过（恢复校验结果）" : "忽略此行"}
              </SubmitButton>
            </form>
          )}
        </div>
      </details>
    </li>
  );
}

export default function StagingTable({
  rows,
  batchId,
}: {
  rows: StagingRowView[];
  batchId: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
        暂无数据行，可在上方上传收集表
      </div>
    );
  }

  return (
    <ul className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
      {rows.map((row) => (
        <RowItem key={row.id} row={row} batchId={batchId} />
      ))}
    </ul>
  );
}
