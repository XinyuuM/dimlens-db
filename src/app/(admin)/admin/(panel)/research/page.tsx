// 研究博文列表页（§8.13 A-RES）：DataTable + 新建入口（布局同公告列表）
import Link from "next/link";
import { AdminPageHeader, AdminTable, StatusDot, TD, TH } from "@/components/admin-ui";
import { listResearchPostsAdmin } from "@/lib/queries/admin";

function fmt(d: Date | null): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export default async function ResearchAdminPage() {
  const posts = await listResearchPostsAdmin();

  return (
    <>
      <AdminPageHeader title="研究博文" caption="数据研究与方法论长文：Markdown 撰写、实时预览、发布与撤回">
        <Link href="/admin/research/new" className="rounded-full bg-primary-100 px-3.5 py-1.5 text-sm font-medium text-secondary-100 hover:bg-primary-80">
          新建文章
        </Link>
      </AdminPageHeader>

      {posts.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          暂无文章，先新建一篇
        </p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>标题</th>
              <th className={TH}>slug</th>
              <th className={TH}>状态</th>
              <th className={TH}>发布时间</th>
              <th className={TH}>更新时间</th>
              <th className={TH}>操作</th>
            </tr>
          }
        >
          {posts.map((p) => (
            <tr key={p.id.toString()} className="hover:bg-primary-2">
              <td className={TD + " text-text-emphasis"}>{p.title}</td>
              <td className={`${TD} font-mono text-xs`}>{p.slug}</td>
              <td className={TD}><StatusDot status={p.status} /></td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(p.publishedAt)}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(p.updatedAt)}</td>
              <td className={TD}>
                <Link href={`/admin/research/${p.id}`} className="text-sm text-text-secondary hover:text-text-emphasis hover:underline">
                  编辑 →
                </Link>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
