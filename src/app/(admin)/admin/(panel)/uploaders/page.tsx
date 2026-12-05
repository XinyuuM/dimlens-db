// UP 主管理页（§8.9 A-UP）：新建 + DataTable（mid / 名称 / 启用开关 / 游标 / 重置与删除）
import { AdminPageHeader, AdminTable, TD, TH } from "@/components/admin-ui";
import { listUploaders } from "@/lib/queries/admin";
import { removeUploaderAction, resetCursorAction, toggleUploaderAction } from "./actions";
import { UploaderForm } from "./uploader-form";

function fmt(d: Date | null): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export default async function UploadersPage() {
  const uploaders = await listUploaders();

  return (
    <>
      <AdminPageHeader title="UP 主管理" caption="配置 B 站 PV 候选的抓取来源；抓取由服务器端脚本定时执行" />

      <UploaderForm />

      {uploaders.length === 0 ? (
        <p className="rounded-md border border-hairline bg-surface px-4 py-8 text-center text-sm text-text-tertiary">
          暂无 UP 主，先在上方添加
        </p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>mid</th>
              <th className={TH}>名称</th>
              <th className={TH}>抓取</th>
              <th className={TH}>游标（last_bvid）</th>
              <th className={TH}>最后投稿时间</th>
              <th className={TH}>最后同步</th>
              <th className={TH}>操作</th>
            </tr>
          }
        >
          {uploaders.map((u) => (
            <tr key={u.id.toString()} className="hover:bg-primary-2">
              <td className={`${TD} font-mono text-xs`}>{u.mid.toString()}</td>
              <td className={TD + " text-text-emphasis"}>{u.name ?? "—"}</td>
              <td className={TD}>
                <form action={toggleUploaderAction}>
                  <input type="hidden" name="uploaderId" value={u.id.toString()} />
                  <button
                    type="submit"
                    aria-pressed={u.enabled}
                    className={`inline-flex h-6 items-center rounded-full px-2 text-xs transition-colors duration-short motion-reduce:transition-none ${
                      u.enabled
                        ? "bg-primary-100 font-medium text-secondary-100"
                        : "border border-hairline text-text-tertiary hover:bg-primary-2"
                    }`}
                  >
                    {u.enabled ? "启用" : "停用"}
                  </button>
                </form>
              </td>
              <td className={`${TD} font-mono text-xs`}>{u.lastBvid ?? "—"}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(u.lastPubdate)}</td>
              <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmt(u.lastSyncedAt)}</td>
              <td className={TD}>
                <div className="flex items-center gap-3">
                  <form action={resetCursorAction}>
                    <input type="hidden" name="uploaderId" value={u.id.toString()} />
                    <button
                      type="submit"
                      className="text-sm text-hue-red hover:underline"
                      title="清空 last_bvid / last_pubdate，下次脚本全量扫该 UP"
                    >
                      重置游标
                    </button>
                  </form>
                  <form action={removeUploaderAction}>
                    <input type="hidden" name="uploaderId" value={u.id.toString()} />
                    <button type="submit" className="text-sm text-hue-red hover:underline">删除</button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}

      <p className="pt-4 text-xs text-text-tertiary">
        说明：抓取本身由服务器端定时脚本执行，本页仅管理配置与游标；停用后该 UP 的新投稿不再进入 PV 候选队列。
      </p>
    </>
  );
}
