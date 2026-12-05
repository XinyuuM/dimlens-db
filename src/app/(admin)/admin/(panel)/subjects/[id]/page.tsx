// 条目校对页（§8.6 A-SUBJ-E）：基础表单 / 别名 / 关联 / 系列归属（只读，编辑在系列页） / PV（只读，审核在 PV 页） / 合并 / 危险区 / 变更历史
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader, AdminTable, SectionCard, StatusDot, TD, TH } from "@/components/admin-ui";
import { getSubjectAdmin } from "@/lib/queries/admin";
import { AliasPanel } from "./alias-panel";
import { DangerZone } from "./danger-zone";
import { MergePanel } from "./merge-panel";
import { RelationPanel } from "./relation-panel";
import { SubjectForm } from "./subject-form";

// TIME 列约定：Prisma Date 存 epoch 分钟
function minToHHmm(d: Date | null): string {
  if (!d) return "";
  const m = d.getTime() / 60000;
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function fmtTime(d: Date): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

const ACTION_LABEL: Record<string, string> = {
  create: "新建",
  update: "更新",
  delete: "删除",
  lock: "锁定",
  promote: "提升",
  rollback: "回滚",
};

const PV_TYPE_LABEL: Record<string, string> = {
  pv: "主 PV",
  teaser: "预告",
  cm: "CM",
  ncop: "NCOP",
  nced: "NCED",
  interview: "访谈",
  special: "特番",
  other: "其他",
};

const ENTRY_TYPE_LABEL: Record<string, string> = {
  tv: "TV",
  movie: "剧场版",
  ova: "OVA",
  ona: "ONA",
  special: "特别篇",
  spinoff: "衍生",
};

/** change_log diff 摘要 */
function summarizeDiff(diff: unknown): string {
  if (diff == null) return "";
  if (typeof diff === "object" && !Array.isArray(diff)) {
    const d = diff as Record<string, unknown>;
    if (Array.isArray(d.fields) && d.fields.length > 0) return `字段：${d.fields.join("、")}`;
    if (typeof d.alias === "string") return `别名：${d.alias}`;
    if (typeof d.mergeFrom === "string") return `合并自 #${d.mergeFrom}`;
    if (typeof d.mergedInto === "string") return `并入 #${d.mergedInto}`;
    if (d.field != null) return `字段 ${String(d.field)}${d.isLocked === false ? " 解锁" : " 锁定"}`;
  }
  const s = JSON.stringify(diff);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

export default async function SubjectAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const data = await getSubjectAdmin(BigInt(id));
  if (!data) notFound();
  const { subject, overrides, changeLogs } = data;

  const lockedFields = Object.fromEntries(overrides.map((o) => [o.fieldName, o.isLocked]));
  const airDate = subject.date ? subject.date.toISOString().slice(0, 10) : "";

  return (
    <>
      <AdminPageHeader
        title={subject.nameCn || subject.name}
        caption={`${subject.name}${subject.season ? ` · ${subject.season.label}` : " · 未定档"}`}
      >
        <StatusDot status={subject.dataStatus} />
        {subject.dataStatus === "published" && (
          <Link href={`/anime/${subject.slug}`} target="_blank" className="text-sm text-text-secondary hover:text-text-emphasis">
            查看前台 ↗
          </Link>
        )}
      </AdminPageHeader>

      <div className="flex flex-wrap items-center gap-3 pb-5 text-sm text-text-secondary">
        <span className="font-mono text-xs">{subject.slug}</span>
        <span>#{subject.id.toString()}</span>
        {subject.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={subject.coverUrl} alt="" className="h-16 w-11 rounded-md border border-hairline object-cover" />
        )}
        <span className="font-mono text-xs">{subject.medium.toUpperCase()}</span>
      </div>

      <div className="grid items-start gap-5">
        <SectionCard title="基本信息" action={<span className="text-xs text-text-tertiary">字段右侧开关 = 同步锁定</span>}>
          <SubjectForm
            subjectId={id}
            values={{
              slug: subject.slug,
              name: subject.name,
              nameCn: subject.nameCn ?? "",
              summary: subject.summary ?? "",
              medium: subject.medium,
              dataStatus: subject.dataStatus,
              date: airDate,
              airWeekday: subject.airWeekday != null ? String(subject.airWeekday) : "",
              airTime: minToHHmm(subject.airTime),
              eps: subject.eps != null ? String(subject.eps) : "",
              totalEpisodes: subject.totalEpisodes != null ? String(subject.totalEpisodes) : "",
              platform: subject.platform ?? "",
              coverUrl: subject.coverUrl ?? "",
              heroUrl: subject.heroUrl ?? "",
              nsfw: subject.nsfw,
            }}
            lockedFields={lockedFields}
          />
        </SectionCard>

        <SectionCard title="别名管理">
          <AliasPanel
            subjectId={id}
            aliases={subject.aliases.map((a) => ({
              id: a.id.toString(),
              alias: a.alias,
              lang: a.lang,
              source: a.source,
            }))}
          />
        </SectionCard>

        <SectionCard title="关联条目">
          <RelationPanel
            subjectId={id}
            relationsFrom={subject.relationsFrom.map((r) => ({
              id: r.id.toString(),
              relation: r.relation,
              relationGroup: r.relationGroup,
              targetId: r.relatedSubject.id.toString(),
              targetName: r.relatedSubject.nameCn || r.relatedSubject.name,
              targetSlug: r.relatedSubject.slug,
            }))}
            relationsTo={subject.relationsTo.map((r) => ({
              id: r.id.toString(),
              relation: r.relation,
              relationGroup: r.relationGroup,
              sourceId: r.subject.id.toString(),
              sourceName: r.subject.nameCn || r.subject.name,
              sourceSlug: r.subject.slug,
            }))}
          />
        </SectionCard>

        <SectionCard title="系列归属" action={<Link href="/admin/franchises" className="text-sm text-text-secondary hover:text-text-emphasis">系列管理 →</Link>}>
          {subject.franchiseMembers.length === 0 ? (
            <p className="text-sm text-text-tertiary">未归属任何系列（成员编辑在系列管理页进行）</p>
          ) : (
            <AdminTable
              head={
                <tr>
                  <th className={TH}>系列</th>
                  <th className={TH}>季序</th>
                  <th className={TH}>部</th>
                  <th className={TH}>类型</th>
                  <th className={TH}>主线</th>
                  <th className={TH}>操作</th>
                </tr>
              }
            >
              {subject.franchiseMembers.map((m) => (
                <tr key={m.id.toString()}>
                  <td className={TD + " text-text-emphasis"}>{m.franchise.name}</td>
                  <td className={TD}>{m.seasonNo ?? "—"}</td>
                  <td className={TD}>{m.partNo ?? "—"}</td>
                  <td className={TD}>{ENTRY_TYPE_LABEL[m.entryType] ?? m.entryType}</td>
                  <td className={TD}>{m.isMain ? "是" : "否"}</td>
                  <td className={TD}>
                    <Link href={`/admin/franchises/${m.franchise.id}`} className="text-sm text-text-secondary hover:text-text-emphasis hover:underline">
                      编辑成员
                    </Link>
                  </td>
                </tr>
              ))}
            </AdminTable>
          )}
        </SectionCard>

        <SectionCard title="PV" action={<Link href="/admin/pv" className="text-sm text-text-secondary hover:text-text-emphasis">PV 审核队列 →</Link>}>
          {subject.pvs.length === 0 ? (
            <p className="text-sm text-text-tertiary">暂无 PV（候选与确认均在 PV 管理页处理）</p>
          ) : (
            <AdminTable
              head={
                <tr>
                  <th className={TH}>类型</th>
                  <th className={TH}>标题</th>
                  <th className={TH}>视频 ID</th>
                  <th className={TH}>状态</th>
                </tr>
              }
            >
              {subject.pvs.map((p) => (
                <tr key={p.id.toString()}>
                  <td className={TD}>{PV_TYPE_LABEL[p.type] ?? p.type}</td>
                  <td className={TD + " text-text-emphasis"}>{p.label ?? "—"}</td>
                  <td className={`${TD} font-mono text-xs`}>{p.videoId}</td>
                  <td className={TD}>
                    <StatusDot status={p.status} />
                  </td>
                </tr>
              ))}
            </AdminTable>
          )}
        </SectionCard>

        <SectionCard title="合并到其他条目">
          <MergePanel subjectId={id} subjectName={subject.nameCn || subject.name} />
        </SectionCard>

        <SectionCard
          title="危险区"
          className="border-hue-red/30"
        >
          <DangerZone subjectId={id} subjectName={subject.nameCn || subject.name} />
        </SectionCard>

        <SectionCard title="变更历史" action={<span className="text-xs text-text-tertiary">最近 {changeLogs.length} 条</span>}>
          {changeLogs.length === 0 ? (
            <p className="text-sm text-text-tertiary">暂无变更记录</p>
          ) : (
            <AdminTable
              head={
                <tr>
                  <th className={TH}>时间</th>
                  <th className={TH}>动作</th>
                  <th className={TH}>内容</th>
                  <th className={TH}>操作者</th>
                </tr>
              }
            >
              {changeLogs.map((c) => (
                <tr key={c.id.toString()}>
                  <td className={`${TD} whitespace-nowrap font-mono text-xs`}>{fmtTime(c.createdAt)}</td>
                  <td className={TD}>{ACTION_LABEL[c.action] ?? c.action}</td>
                  <td className={`${TD} max-w-md truncate`}>{summarizeDiff(c.diff)}</td>
                  <td className={TD}>{c.operator}</td>
                </tr>
              ))}
            </AdminTable>
          )}
        </SectionCard>
      </div>
    </>
  );
}
