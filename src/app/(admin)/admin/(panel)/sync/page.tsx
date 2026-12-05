// 同步状态页（§8.11 A-SYNC，只读）：job Tabs + sync_log 最近 50 条；同步由服务器端 CLI 执行
import { AdminPageHeader, AdminTable, AdminTabs, StatusDot, TD, TH } from "@/components/admin-ui";
import { listSyncLogs } from "@/lib/queries/admin";

const JOB_TABS = [
  { key: "all", label: "全部" },
  { key: "bangumi_rating", label: "评分同步" },
  { key: "bangumi_info", label: "信息同步" },
  { key: "calendar", label: "日历同步" },
  { key: "bilibili_pv", label: "PV 抓取" },
];

function fmt(d: Date | null): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

const JOB_LABEL: Record<string, string> = {
  bangumi_rating: "评分同步",
  bangumi_info: "信息同步",
  calendar: "日历同步",
  bilibili_pv: "PV 抓取",
};

export default async function SyncPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  const activeJob = job && job !== "all" ? job : undefined;
  const logs = await listSyncLogs(activeJob);

  return (
    <>
      <AdminPageHeader title="同步任务" caption="只读视图：同步脚本独立于 Web 进程运行，此处展示最近 50 条执行记录">
        <AdminTabs tabs={JOB_TABS} activeKey={job ?? "all"} basePath="/admin/sync" param="job" />
      </AdminPageHeader>

      {logs.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          暂无同步记录（同步由服务器端 CLI 执行）
        </p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>任务</th>
              <th className={TH}>目标</th>
              <th className={TH}>状态</th>
              <th className={TH}>开始时间</th>
              <th className={TH}>结束时间</th>
              <th className={TH}>消息</th>
            </tr>
          }
        >
          {logs.map((log) => (
            <tr key={log.id.toString()} className="hover:bg-primary-2">
              <td className={TD + " text-text-emphasis"}>{JOB_LABEL[log.jobName] ?? log.jobName}</td>
              <td className={`${TD} font-mono text-xs`}>
                {log.targetType ? `${log.targetType}#${log.targetId?.toString() ?? "?"}` : "—"}
              </td>
              <td className={TD}><StatusDot status={log.status} /></td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(log.startedAt)}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(log.finishedAt)}</td>
              <td className={`${TD} max-w-md truncate`} title={log.message ?? undefined}>{log.message ?? "—"}</td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
