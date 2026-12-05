// 系列列表页（§8.7 A-FRAN）：搜索 + 新建 + DataTable（名称 / 成员数 / 来源 / 更新时间 / 编辑）
import Link from "next/link";
import { AdminPageHeader, AdminTable, TD, TH } from "@/components/admin-ui";
import { listFranchises } from "@/lib/queries/admin";
import { NewFranchiseForm } from "./new-franchise-form";

function fmtTime(d: Date): string {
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

export default async function FranchisesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const franchises = await listFranchises();
  const query = q?.trim().toLowerCase() ?? "";
  const filtered = query
    ? franchises.filter(
        (f) => f.name.toLowerCase().includes(query) || f.slug.toLowerCase().includes(query),
      )
    : franchises;

  return (
    <>
      <AdminPageHeader title="系列管理" caption="同一 IP 的作品集合；主线成员参与季序编号">
        <form className="relative">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="搜索名称 / slug…"
            className="h-9 w-56 rounded-full border border-hairline bg-surface px-3.5 text-base text-text-emphasis placeholder:text-text-tertiary focus:border-primary-44 focus:outline-none"
          />
        </form>
      </AdminPageHeader>

      <div className="mb-5">
        <NewFranchiseForm />
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          {query ? "无匹配系列" : "暂无系列，先在上方创建一个"}
        </p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>名称</th>
              <th className={TH}>slug</th>
              <th className={TH}>成员数</th>
              <th className={TH}>来源</th>
              <th className={TH}>更新时间</th>
              <th className={TH}>操作</th>
            </tr>
          }
        >
          {filtered.map((f) => (
            <tr key={f.id.toString()} className="hover:bg-primary-2">
              <td className={TD + " text-text-emphasis"}>{f.name}</td>
              <td className={`${TD} font-mono text-xs`}>{f.slug}</td>
              <td className={TD}>{f._count.franchiseMembers}</td>
              <td className={TD}>{f.source === "manual" ? "人工" : "自动"}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmtTime(f.updatedAt)}</td>
              <td className={TD}>
                <Link href={`/admin/franchises/${f.id}`} className="text-sm text-text-secondary hover:text-text-emphasis hover:underline">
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
