import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import type { BatchRow } from "@/lib/admin-queries";

export const BATCH_STATUS_LABEL: Record<string, string> = {
  created: "已创建",
  staged: "已暂存",
  validating: "校验中",
  reviewing: "待复核",
  imported: "已入库",
  failed: "失败",
  rolled_back: "已回滚",
};

export const BATCH_STATUS_CLASS: Record<string, string> = {
  created: "bg-neutral-100 text-neutral-600",
  staged: "bg-blue-50 text-blue-700",
  validating: "bg-amber-50 text-amber-700",
  reviewing: "bg-amber-50 text-amber-700",
  imported: "bg-emerald-50 text-emerald-700",
  failed: "bg-red-50 text-red-700",
  rolled_back: "bg-neutral-100 text-neutral-500",
};

export const SOURCE_LABEL: Record<string, string> = {
  ai: "AI",
  manual: "手工",
  mixed: "混合",
};

export default function BatchTable({ rows }: { rows: BatchRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
        暂无导入批次，可在下方创建空批次
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-neutral-200 text-xs text-neutral-500">
            <th className="px-4 py-2.5 font-medium">批次 ID</th>
            <th className="px-4 py-2.5 font-medium">季度</th>
            <th className="px-4 py-2.5 font-medium">文件名</th>
            <th className="px-4 py-2.5 font-medium">来源</th>
            <th className="px-4 py-2.5 font-medium">状态</th>
            <th className="px-4 py-2.5 font-medium">行数（成功/跳过/失败）</th>
            <th className="px-4 py-2.5 font-medium">操作人</th>
            <th className="px-4 py-2.5 font-medium">创建时间</th>
            <th className="px-4 py-2.5 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr
              key={b.id}
              className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
            >
              <td className="px-4 py-2.5 font-mono text-xs text-neutral-500">
                <Link
                  href={`/admin/import/${b.id}`}
                  className="hover:text-neutral-900 hover:underline"
                >
                  #{b.id}
                </Link>
              </td>
              <td className="px-4 py-2.5 text-neutral-900">
                {b.seasonLabel ?? "—"}
              </td>
              <td className="max-w-[160px] truncate px-4 py-2.5 text-neutral-600">
                {b.filename ?? "—"}
              </td>
              <td className="px-4 py-2.5 text-neutral-600">
                {SOURCE_LABEL[b.source] ?? b.source}
              </td>
              <td className="px-4 py-2.5">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs ${
                    BATCH_STATUS_CLASS[b.status] ?? "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {BATCH_STATUS_LABEL[b.status] ?? b.status}
                </span>
              </td>
              <td className="px-4 py-2.5 text-neutral-600">
                {b.totalRows}（
                <span className="text-emerald-600">{b.successRows}</span>/
                <span className="text-amber-600">{b.skippedRows}</span>/
                <span className="text-red-600">{b.failedRows}</span>）
              </td>
              <td className="px-4 py-2.5 text-neutral-600">
                {b.operator ?? "—"}
              </td>
              <td className="px-4 py-2.5 text-neutral-500">
                {formatDateTime(new Date(b.createdAt))}
              </td>
              <td className="px-4 py-2.5">
                <Link
                  href={`/admin/import/${b.id}`}
                  className="text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline"
                >
                  详情
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
