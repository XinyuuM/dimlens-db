import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getBatchDetail,
  getBatchMatchStats,
  getStagingRows,
  STAGING_ROW_STATUSES,
} from "@/lib/admin-queries";
import { formatDateTime } from "@/lib/format";
import {
  BATCH_STATUS_CLASS,
  BATCH_STATUS_LABEL,
  SOURCE_LABEL,
} from "../../batch-table";
import UploadForm from "./upload-form";
import SubmitButton from "./submit-button";
import StagingTable from "./staging-table";
import AutoMatchForm from "./auto-match-form";
import PromoteForm from "./promote-form";
import { rollbackBatchAction, validateBatchAction } from "./actions";

export const metadata = { title: "批次详情" };

const FILTERS = [
  { value: "", label: "全部" },
  { value: "valid", label: "有效" },
  { value: "invalid", label: "失败" },
  { value: "skipped", label: "已跳过" },
  { value: "imported", label: "已入库" },
  { value: "pending", label: "待处理" },
];

function ContentSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="h-28 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      <div className="h-64 animate-pulse rounded-xl border border-neutral-200 bg-white" />
    </div>
  );
}

function StatChip({
  label,
  value,
  className,
}: {
  label: string;
  value: number;
  className: string;
}) {
  return (
    <div className={`rounded-lg px-3 py-2 text-center ${className}`}>
      <p className="text-lg font-bold leading-6">{value}</p>
      <p className="text-xs opacity-80">{label}</p>
    </div>
  );
}

async function BatchContent({
  batchId,
  searchParams,
}: {
  batchId: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let id: bigint;
  try {
    id = BigInt(batchId);
  } catch {
    notFound();
  }

  const [batch, sp] = await Promise.all([getBatchDetail(id), searchParams]);
  if (!batch) notFound();

  const statusFilter =
    typeof sp.status === "string" &&
    (STAGING_ROW_STATUSES as readonly string[]).includes(sp.status)
      ? sp.status
      : "";
  const rows = await getStagingRows(id, statusFilter || undefined);
  const matchStats = await getBatchMatchStats(id);
  const editable = batch.status !== "imported";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link
          href="/admin/import"
          className="text-xs text-neutral-500 hover:text-neutral-900"
        >
          ← 返回导入批次
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-extrabold text-neutral-900">
            批次 #{batch.id}
          </h1>
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
              BATCH_STATUS_CLASS[batch.status] ?? "bg-neutral-100 text-neutral-600"
            }`}
          >
            {BATCH_STATUS_LABEL[batch.status] ?? batch.status}
          </span>
        </div>
      </header>

      <section className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
          <div className="flex gap-2">
            <dt className="shrink-0 text-neutral-500">季度</dt>
            <dd className="text-neutral-900">{batch.seasonLabel ?? "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-neutral-500">文件</dt>
            <dd className="truncate text-neutral-900">{batch.filename ?? "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-neutral-500">来源</dt>
            <dd className="text-neutral-900">
              {SOURCE_LABEL[batch.source] ?? batch.source}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-neutral-500">操作人</dt>
            <dd className="text-neutral-900">{batch.operator ?? "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-neutral-500">创建时间</dt>
            <dd className="text-neutral-900">
              {formatDateTime(new Date(batch.createdAt))}
            </dd>
          </div>
        </dl>
        <div className="grid grid-cols-4 gap-3">
          <StatChip
            label="总行数"
            value={batch.totalRows}
            className="bg-neutral-100 text-neutral-700"
          />
          <StatChip
            label="有效"
            value={batch.successRows}
            className="bg-emerald-50 text-emerald-700"
          />
          <StatChip
            label="已跳过"
            value={batch.skippedRows}
            className="bg-amber-50 text-amber-700"
          />
          <StatChip
            label="失败"
            value={batch.failedRows}
            className="bg-red-50 text-red-700"
          />
        </div>

        {editable ? (
          <div className="flex flex-col gap-3 border-t border-neutral-100 pt-4">
            <h2 className="text-sm font-bold text-neutral-900">上传收集表</h2>
            <UploadForm batchId={batch.id} />
          </div>
        ) : (
          <p className="border-t border-neutral-100 pt-4 text-sm text-neutral-500">
            批次已入库，暂存行为只读快照。
          </p>
        )}

        {matchStats.entryTotal > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-bold text-neutral-900">Bangumi 匹配</h2>
              <p className="text-xs text-neutral-600">
                已匹配{" "}
                <span className="font-bold text-emerald-700">{matchStats.matched}</span>
                {" / "}建议候选{" "}
                <span className="font-bold text-amber-700">{matchStats.suggestions}</span>
                {" / "}未匹配{" "}
                <span className="font-bold text-neutral-900">{matchStats.unmatched}</span>
                （共 {matchStats.entryTotal} 条有效条目行）
              </p>
            </div>
            {editable && <AutoMatchForm batchId={batch.id} />}
          </div>
        )}

        {editable && batch.successRows > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-bold text-neutral-900">确认入库</h2>
              <p className="text-xs text-neutral-600">
                将有效行写入核心表：新建或合并条目（别名、外部 ID 映射），PV 行与 PV 线索转为候选，可整体回滚。
              </p>
            </div>
            <PromoteForm batchId={batch.id} />
          </div>
        )}

        {((batch.totalRows > 0 && editable) || batch.status === "imported") && (
          <div className="flex flex-wrap gap-3 border-t border-neutral-100 pt-4">
            {editable && (
              <form action={validateBatchAction}>
                <input type="hidden" name="batchId" value={batch.id} />
                <SubmitButton
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
                  pendingLabel="校验中…"
                >
                  重新校验全部行
                </SubmitButton>
              </form>
            )}
            <form action={rollbackBatchAction}>
              <input type="hidden" name="batchId" value={batch.id} />
              <SubmitButton
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                confirmText={
                  batch.status === "imported"
                    ? "确认回滚入库？本批次创建的条目与 PV 候选将被删除，暂存行恢复为有效，此操作不可撤销。"
                    : "确认回滚该批次？全部暂存行将被清空，此操作不可撤销。"
                }
                pendingLabel="回滚中…"
              >
                {batch.status === "imported"
                  ? "回滚入库（删除本批条目与 PV）"
                  : "回滚批次（清空暂存）"}
              </SubmitButton>
            </form>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-neutral-900">暂存行</h2>
          <nav className="flex gap-1">
            {FILTERS.map((f) => {
              const href = `/admin/import/${batch.id}${f.value ? `?status=${f.value}` : ""}`;
              const active = statusFilter === f.value;
              return (
                <Link
                  key={f.value || "all"}
                  href={href}
                  className={`rounded-full px-3 py-1 text-xs ${
                    active
                      ? "bg-neutral-900 text-white"
                      : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                  }`}
                >
                  {f.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <StagingTable rows={rows} batchId={batch.id} />
      </section>
    </div>
  );
}

export default function BatchDetailPage({
  params,
  searchParams,
}: PageProps<"/admin/import/[batchId]">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <BatchDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BatchDetailContent({
  params,
  searchParams,
}: Pick<PageProps<"/admin/import/[batchId]">, "params" | "searchParams">) {
  const { batchId } = await params;
  return (
    <BatchContent batchId={batchId} searchParams={searchParams} />
  );
}
