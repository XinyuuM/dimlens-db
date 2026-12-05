import { Suspense } from "react";
import Link from "next/link";
import { getAdminStats, getBatches } from "@/lib/admin-queries";
import BatchTable from "./batch-table";

export const metadata = { title: "仪表盘" };

/** 统计卡片：确定性静态骨架（可预渲染） */
function CardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      ))}
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="h-48 animate-pulse rounded-xl border border-neutral-200 bg-white" />
  );
}

async function StatCards() {
  const s = await getAdminStats();
  const cards = [
    {
      label: "条目总数",
      value: s.subjectTotal,
      note: `已发布 ${s.subjectPublished} · 草稿/待复核 ${s.subjectReviewing}`,
    },
    { label: "季度", value: s.seasonTotal, note: "season 表预置档期" },
    { label: "导入批次", value: s.batchTotal, note: "import_batch 全部状态" },
    {
      label: "暂存行",
      value: s.stagingTodo,
      note: `待处理 ${s.stagingTodo} · 校验失败 ${s.stagingInvalid}`,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-xl border border-neutral-200 bg-white p-4"
        >
          <p className="text-xs text-neutral-500">{c.label}</p>
          <p className="mt-1 text-2xl font-extrabold text-neutral-900">
            {c.value}
          </p>
          <p className="mt-1 text-xs text-neutral-400">{c.note}</p>
        </div>
      ))}
    </div>
  );
}

async function RecentBatches() {
  const rows = await getBatches(5);
  return (
    <div className="flex flex-col gap-3">
      <BatchTable rows={rows} />
      <p className="text-right text-xs">
        <Link
          href="/admin/import"
          className="text-sky-600 hover:underline"
        >
          查看全部批次 →
        </Link>
      </p>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-extrabold text-neutral-900">仪表盘</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          核心库、导入批次与暂存数据总览
        </p>
      </header>

      <Suspense fallback={<CardsSkeleton />}>
        <StatCards />
      </Suspense>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-neutral-900">最近导入批次</h2>
        <Suspense fallback={<TableSkeleton />}>
          <RecentBatches />
        </Suspense>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-neutral-900">快捷入口</h2>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/import"
            className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-700 transition-colors hover:bg-neutral-100"
          >
            创建 / 管理导入批次
          </Link>
          <Link
            href="/"
            className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-700 transition-colors hover:bg-neutral-100"
          >
            打开前台首页
          </Link>
        </div>
      </section>
    </div>
  );
}
