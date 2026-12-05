// PV 审核页（§8.8 A-PV）：状态 Tab（默认候选）+ 类型子筛选 + 卡片队列
import Link from "next/link";
import { AdminPageHeader, AdminTabs } from "@/components/admin-ui";
import { listPvQueue } from "@/lib/queries/admin";
import { PvCard } from "./pv-card";
import { PvTypeFilter } from "./type-filter";

const STATUS_TABS = [
  { key: "candidate", label: "候选" },
  { key: "confirmed", label: "已确认" },
  { key: "rejected", label: "已拒绝" },
];

function pageHref(base: Record<string, string | undefined>, page: number): string {
  const params = new URLSearchParams();
  if (base.status) params.set("status", base.status);
  if (base.type) params.set("type", base.type);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/admin/pv${qs ? `?${qs}` : ""}`;
}

export default async function PvAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const { rows, total, totalPages } = await listPvQueue({ status: sp.status, type: sp.type, page });

  return (
    <>
      <AdminPageHeader title="PV 管理" caption="候选队列人工审核：确认后对外可见，可关联 OP / ED">
        <PvTypeFilter value={sp.type ?? ""} status={sp.status ?? "candidate"} />
      </AdminPageHeader>

      <div className="pb-5">
        <AdminTabs tabs={STATUS_TABS} activeKey={sp.status ?? "candidate"} basePath="/admin/pv" />
      </div>

      <p className="pb-3 text-sm text-text-tertiary">共 {total} 条 · 第 {page} / {totalPages} 页</p>

      {rows.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          该状态下暂无 PV
        </p>
      ) : (
        <div className="grid gap-3">
          {rows.map((pv) => (
            <PvCard
              key={pv.id.toString()}
              pv={{
                id: pv.id.toString(),
                title: pv.title,
                type: pv.type,
                label: pv.label,
                lang: pv.lang,
                source: pv.source,
                videoId: pv.videoId,
                url: pv.url,
                status: pv.status,
                uploaderName: pv.uploaderName,
                publishedAt: pv.publishedAt ? new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(pv.publishedAt) : null,
                episodeId: pv.episodeId ? pv.episodeId.toString() : null,
                subject: {
                  id: pv.subject.id.toString(),
                  slug: pv.subject.slug,
                  name: pv.subject.nameCn || pv.subject.name,
                  episodes: pv.subject.episodes.map((e) => ({ id: e.id.toString(), type: e.type, sort: String(e.sort), name: e.name })),
                },
              }}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-2 pt-5" aria-label="分页">
          {page > 1 && (
            <Link href={pageHref(sp, page - 1)} className="rounded-full border border-hairline px-3 py-1.5 text-sm text-text-secondary hover:bg-primary-2">
              上一页
            </Link>
          )}
          <span className="text-sm text-text-tertiary">{page} / {totalPages}</span>
          {page < totalPages && (
            <Link href={pageHref(sp, page + 1)} className="rounded-full border border-hairline px-3 py-1.5 text-sm text-text-secondary hover:bg-primary-2">
              下一页
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
