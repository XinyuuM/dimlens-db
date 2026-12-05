import Link from "next/link";
import { getDashboardStats } from "@/lib/queries/admin";
import { formatCount } from "@/lib/format";
import { AdminPageHeader, btnGhost } from "@/components/admin-ui";

export const metadata = { title: "总览" };

const ACTION_LABEL: Record<string, string> = {
  create: "创建",
  update: "更新",
  delete: "删除",
  lock: "锁定",
  promote: "提升入库",
  rollback: "回滚",
};

const ENTITY_LABEL: Record<string, string> = {
  subject: "条目",
  franchise: "系列",
  pv: "PV",
  announcement: "公告",
  import_batch: "导入批次",
  person: "人物",
  character: "角色",
  episode: "章节",
};

function fmtTime(d: Date): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default async function AdminDashboardPage() {
  const { stagingValid, pvCandidates, activeBatches, lastSyncs, recentChanges, nameMap } =
    await getDashboardStats();

  const cards = [
    { label: "待复核暂存行", value: stagingValid, href: "/admin/import?status=reviewing" },
    { label: "PV 候选", value: pvCandidates, href: "/admin/pv" },
    { label: "进行中批次", value: activeBatches, href: "/admin/import?status=reviewing" },
    { label: "同步任务", value: lastSyncs.length, href: "/admin/sync", raw: true },
  ];

  return (
    <div>
      <AdminPageHeader title="总览" caption="待办与最近动态">
        <Link href="/admin/import#new" className={btnGhost}>
          新建批次
        </Link>
        <Link href="/admin/pv" className={btnGhost}>
          去 PV 审核
        </Link>
      </AdminPageHeader>

      {/* 统计卡 */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-md bg-primary-2 p-4 transition-colors duration-short ease-curve-a hover:bg-primary-4 motion-reduce:transition-none"
          >
            <p className="text-xs font-medium text-text-secondary">{c.label}</p>
            <p className="mt-1 text-2xl font-medium tracking-tight text-text-emphasis">
              {c.raw ? "—" : formatCount(c.value)}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {/* 最近同步状态 */}
        <section className="rounded-md border border-hairline bg-surface">
          <header className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
            <h2 className="text-sm font-medium text-text-emphasis">最近同步</h2>
            <Link href="/admin/sync" className="text-xs text-text-secondary hover:text-text-emphasis">
              全部 →
            </Link>
          </header>
          {lastSyncs.length === 0 ? (
            <p className="px-4 py-6 text-sm text-text-tertiary">暂无同步记录（同步由服务器端 CLI 执行）。</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {lastSyncs.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-text-emphasis">{s.jobName}</p>
                    <p className="truncate text-xs text-text-tertiary">
                      {fmtTime(s.startedAt)}
                      {s.targetType ? ` · ${s.targetType}` : ""}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      s.status === "success"
                        ? "text-[#3a843f] dark:text-hue-lime"
                        : s.status === "failed"
                          ? "text-hue-red"
                          : "text-hue-blue"
                    }`}
                  >
                    {s.status === "success" ? "成功" : s.status === "failed" ? "失败" : "运行中"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 最近变更 */}
        <section className="rounded-md border border-hairline bg-surface">
          <h2 className="border-b border-hairline px-4 py-2.5 text-sm font-medium text-text-emphasis">
            最近变更
          </h2>
          {recentChanges.length === 0 ? (
            <p className="px-4 py-6 text-sm text-text-tertiary">暂无变更记录。</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {recentChanges.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="shrink-0 text-xs text-text-tertiary">{fmtTime(c.createdAt)}</span>
                  <span className="shrink-0 rounded-sm bg-primary-2 px-1.5 py-0.5 text-xs text-text-secondary">
                    {ENTITY_LABEL[c.entityType] ?? c.entityType}
                  </span>
                  <span className="min-w-0 truncate text-text-emphasis">
                    {c.entityType === "subject" && nameMap.get(c.entityId)
                      ? nameMap.get(c.entityId)
                      : `#${c.entityId}`}
                  </span>
                  <span className="shrink-0 text-xs text-text-secondary">
                    {ACTION_LABEL[c.action] ?? c.action}
                  </span>
                  <span className="ms-auto shrink-0 text-xs text-text-tertiary">
                    {c.operator ?? "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
