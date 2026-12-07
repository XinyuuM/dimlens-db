import Link from "next/link";
import { listBatches } from "@/lib/queries/admin";
import { formatDateCn, beijingNow } from "@/lib/format";
import { StatusDot } from "@/components/admin-ui";
import { AdminPageHeader, AdminTable, AdminTabs, TH, TD } from "@/components/admin-ui";
import { NewBatchForm } from "./new-batch-form";
import { UploadSheetForm } from "./upload-sheet-form";
import { listSeasons } from "@/lib/queries/admin";

export const metadata = { title: "导入" };

const TABS = [
  { key: "", label: "全部" },
  { key: "created", label: "已创建" },
  { key: "staged", label: "已暂存" },
  { key: "reviewing", label: "复核中" },
  { key: "imported", label: "已入库" },
  { key: "failed", label: "失败" },
  { key: "rolled_back", label: "已回滚" },
];

const SOURCE_LABEL: Record<string, string> = { ai: "AI 收集", manual: "人工", mixed: "混合" };

const STATUSES = ["created", "staged", "validating", "reviewing", "imported", "failed", "rolled_back"];

export default async function AdminImportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : undefined;
  const page = Number(sp.page ?? "1") || 1;

  const [{ rows, total, totalPages }, seasons] = await Promise.all([
    listBatches({ status, page }),
    listSeasons(),
  ]);
  const openBatches = await listBatches({}); // 上传面板批次下拉（简化：全部批次，客户端仅展示可上传状态）
  const uploadable = openBatches.rows.filter((b) => ["created", "staged", "reviewing"].includes(b.status));

  function fmtInt(n: number): string {
    return String(n);
  }

  // 当前季 id（按北京时间），供季度选择器标记与默认选中
  const bj = beijingNow();
  const seasonOptions = seasons.map((s) => ({
    id: s.id.toString(),
    year: s.year,
    quarter: s.quarter,
    label: s.label,
  }));
  const currentSeasonId = seasons.find((s) => s.year === bj.year && s.quarter === bj.quarter)?.id.toString();

  return (
    <div>
      <AdminPageHeader title="导入" caption="AI 收集表 → 校验 → 复核匹配 → 提升入库 → 发布" />

      {/* 新建批次 + 上传收集表（§8.3 入口） */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row">
        <NewBatchForm seasons={seasonOptions} currentSeasonId={currentSeasonId} />
        <UploadSheetForm batches={uploadable.map((b) => ({ id: b.id.toString(), label: `#${b.id} ${b.season?.label ?? ""}` }))} />
      </div>

      <div className="mb-3">
        <AdminTabs tabs={TABS} activeKey={status ?? ""} param="status" basePath="/admin/import" />
      </div>

      <AdminTable
        head={
          <>
            <th className={TH}>ID</th>
            <th className={TH}>季度</th>
            <th className={TH}>来源</th>
            <th className={TH}>状态</th>
            <th className={TH}>行数（总/成功/跳过/失败）</th>
            <th className={TH}>文件名</th>
            <th className={TH}>创建时间</th>
            <th className={TH} />
          </>
        }
      >
        {rows.length === 0 ? (
          <tr>
            <td className={TD} colSpan={8}>
              <p className="py-6 text-center text-sm text-text-tertiary">
                暂无批次。先「新建批次」，再上传收集表。
              </p>
            </td>
          </tr>
        ) : (
          rows.map((b) => (
            <tr key={b.id} className="transition-colors duration-short hover:bg-primary-2 motion-reduce:transition-none">
              <td className={TD}>#{b.id}</td>
              <td className={TD}>{b.season?.label ?? "—"}</td>
              <td className={TD}>{SOURCE_LABEL[b.source] ?? b.source}</td>
              <td className={TD}>
                <StatusDot status={b.status} />
              </td>
              <td className={`${TD} tabular-nums`}>
                {fmtInt(b.totalRows)}/{fmtInt(b.successRows)}/{fmtInt(b.skippedRows)}/{fmtInt(b.failedRows)}
              </td>
              <td className={`${TD} max-w-40 truncate`}>{b.filename ?? "—"}</td>
              <td className={TD}>{formatDateCn(b.createdAt)}</td>
              <td className={TD}>
                <Link
                  href={`/admin/import/${b.id}`}
                  className="text-sm text-hue-blue hover:underline"
                >
                  详情 →
                </Link>
              </td>
            </tr>
          ))
        )}
      </AdminTable>

      <p className="mt-3 text-xs text-text-tertiary">
        共 {total} 批 · 第 {page}/{totalPages} 页
      </p>
    </div>
  );
}
