import { Suspense } from "react";
import { getBatches, getSeasonOptions } from "@/lib/admin-queries";
import BatchTable from "../batch-table";
import CreateBatchForm from "./create-batch-form";

export const metadata = { title: "导入批次" };

function TableSkeleton() {
  return (
    <div className="h-64 animate-pulse rounded-xl border border-neutral-200 bg-white" />
  );
}

function FormSkeleton() {
  return (
    <div className="h-36 animate-pulse rounded-xl border border-neutral-200 bg-white" />
  );
}

async function BatchList() {
  const rows = await getBatches(50);
  return <BatchTable rows={rows} />;
}

async function BatchForm() {
  const seasons = await getSeasonOptions();
  return <CreateBatchForm seasons={seasons} />;
}

export default function AdminImportPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-extrabold text-neutral-900">导入批次</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          创建空批次后，在批次详情上传收集表（xlsx / CSV），自动解析校验写入 import_staging；点击批次 ID 查看详情与回滚
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-neutral-900">创建空批次</h2>
        <Suspense fallback={<FormSkeleton />}>
          <BatchForm />
        </Suspense>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-neutral-900">批次列表</h2>
        <Suspense fallback={<TableSkeleton />}>
          <BatchList />
        </Suspense>
      </section>
    </div>
  );
}
