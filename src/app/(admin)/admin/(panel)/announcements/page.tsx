// 公告列表页（§8.10 A-ANN）：DataTable + 新建入口
import Link from "next/link";
import { AdminPageHeader, AdminTable, StatusDot, TD, TH } from "@/components/admin-ui";
import { listAnnouncementsAdmin } from "@/lib/queries/admin";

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

export default async function AnnouncementsPage() {
  const announcements = await listAnnouncementsAdmin();

  return (
    <>
      <AdminPageHeader title="公告管理" caption="站内唯一内容编辑入口：Markdown 撰写、实时预览、发布与撤回">
        <Link href="/admin/announcements/new" className="rounded-full bg-primary-100 px-3.5 py-1.5 text-sm font-medium text-secondary-100 hover:bg-primary-80">
          新建公告
        </Link>
      </AdminPageHeader>

      {announcements.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          暂无公告，先新建一条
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
          {announcements.map((a) => (
            <tr key={a.id.toString()} className="hover:bg-primary-2">
              <td className={TD + " text-text-emphasis"}>{a.title}</td>
              <td className={`${TD} font-mono text-xs`}>{a.slug}</td>
              <td className={TD}><StatusDot status={a.status} /></td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(a.publishedAt)}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(a.updatedAt)}</td>
              <td className={TD}>
                <Link href={`/admin/announcements/${a.id}`} className="text-sm text-text-secondary hover:text-text-emphasis hover:underline">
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
