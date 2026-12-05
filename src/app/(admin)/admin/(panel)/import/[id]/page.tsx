import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { StatusDot } from "@/components/admin-ui";
import { AdminPageHeader, AdminTable, SectionCard, TH, TD, btnGhost } from "@/components/admin-ui";
import { getBatchDetail } from "@/lib/queries/admin";
import type { NormalizedRow } from "../sheet";
import { markRowNewAction, skipRowAction } from "../actions";
import { BatchActions } from "../batch-actions";
import { RowBindForm } from "../row-bind-form";
import { UploadSheetForm } from "../upload-sheet-form";

export const metadata = { title: "批次详情" };

function scoreTone(score: string | null): string {
  const n = Number(score);
  if (!Number.isFinite(n)) return "text-text-tertiary";
  if (n >= 0.9) return "text-[#3a843f] dark:text-hue-lime";
  if (n >= 0.7) return "text-hue-blue";
  return "text-text-secondary";
}

type RowErrors = { code?: string; message?: string }[] | null;

export default async function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const data = await getBatchDetail(BigInt(id));
  if (!data) notFound();
  const { batch, rows } = data;

  // 行绑定的条目名
  const subjectIds = rows.map((r) => r.subjectId).filter((v): v is bigint => v != null);
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({
        where: { id: { in: subjectIds } },
        select: { id: true, slug: true, name: true, nameCn: true },
      })
    : [];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const stats = (batch.stats ?? {}) as Record<string, unknown>;
  const timeline = [
    { label: "上传", at: stats.uploadedAt as string | undefined },
    { label: "校验", at: stats.validatedAt as string | undefined },
    { label: "自动匹配", at: stats.autoMatchedAt as string | undefined },
    { label: "提升", at: stats.promotedAt as string | undefined },
    { label: "回滚", at: stats.rolledBackAt as string | undefined },
  ].filter((t): t is { label: string; at: string } => t.at != null);

  const ro = batch.status === "reviewing";

  return (
    <div>
      <Link href="/admin/import" className="text-sm text-text-secondary hover:text-text-emphasis">
        ← 导入
      </Link>

      <AdminPageHeader
        title={`批次 #${batch.id}`}
        caption={`${batch.season?.label ?? "未绑定季度"} · ${{ ai: "AI 收集", manual: "人工", mixed: "混合" }[batch.source] ?? batch.source}${batch.filename ? ` · ${batch.filename}` : ""}`}
      >
        <BatchActions batchId={batch.id.toString()} status={batch.status} />
      </AdminPageHeader>

      {/* 概要：状态 + 行数统计 + 时间线 */}
      <div className="mb-6 grid gap-3 md:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-4 rounded-md bg-primary-2 px-5 py-4">
          <StatusDot status={batch.status} />
          <p className="text-sm tabular-nums text-text-secondary">
            总 {batch.totalRows} · 成功 {batch.successRows} · 跳过 {batch.skippedRows} · 失败 {batch.failedRows}
          </p>
        </div>
        {timeline.length > 0 && (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-hairline bg-surface px-5 py-4 text-xs text-text-tertiary">
            {timeline.map((t) => (
              <li key={t.label}>
                {t.label}：{new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t.at))}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 重传入口（幂等覆盖） */}
      {["created", "staged", "reviewing"].includes(batch.status) && (
        <div className="mb-6">
          <UploadSheetForm batches={[{ id: batch.id.toString(), label: `#${batch.id}（当前批次，重传将覆盖全部行）` }]} />
        </div>
      )}

      {/* 复核中操作提示 */}
      {ro && (
        <p className="mb-3 text-xs text-text-secondary">
          复核中：确认或更换每行匹配建议；无关行可跳过；完成后「提升入库」。
        </p>
      )}

      {/* 收集表行（§8.4 DataTable） */}
      <SectionCard title={`收集表行（${rows.length} 行）`}>
        <AdminTable
          head={
            <>
              <th className={TH}>#</th>
              <th className={TH}>原名</th>
              <th className={TH}>中文名</th>
              <th className={TH}>类型</th>
              <th className={TH}>日期</th>
              <th className={TH}>状态</th>
              <th className={TH}>匹配</th>
              <th className={TH}>PV</th>
              <th className={TH}>操作</th>
            </>
          }
        >
          {rows.length === 0 ? (
            <tr>
              <td className={TD} colSpan={9}>
                <p className="py-6 text-center text-sm text-text-tertiary">尚未上传收集表。</p>
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const n = row.normalized as unknown as NormalizedRow | null;
              const errors = (row.errors ?? null) as RowErrors;
              const suggestion = row.subjectId ? subjectMap.get(row.subjectId) : undefined;
              const imported = row.status === "imported";
              return (
                <tr
                  key={row.id}
                  className="align-top transition-colors duration-short hover:bg-primary-2 motion-reduce:transition-none"
                >
                  <td className={`${TD} tabular-nums`}>{row.rowNo}</td>
                  <td className={`${TD} max-w-52 truncate font-medium text-text-emphasis`} title={n?.name}>
                    {n?.name ?? <span className="text-text-tertiary">（PV 孤儿行）</span>}
                  </td>
                  <td className={`${TD} max-w-40 truncate`}>{n?.name_cn ?? "—"}</td>
                  <td className={TD}>{n?.medium ?? "—"}</td>
                  <td className={TD}>{n?.date ?? "未定档"}</td>
                  <td className={TD}>
                    <StatusDot status={row.status} />
                    {errors && errors.length > 0 && (
                      <ul className="mt-1 max-w-56 space-y-0.5">
                        {errors.map((e, i) => (
                          <li key={i} className="text-xs text-hue-red">
                            {e.message ?? e.code}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className={TD}>
                    <div className="flex flex-col gap-1">
                      {row.matchScore != null && (
                        <span className={`text-xs font-medium tabular-nums ${scoreTone(row.matchScore.toString())}`}>
                          {Number(row.matchScore).toFixed(3)}
                        </span>
                      )}
                      {row.matchNote && <span className="max-w-56 text-xs text-text-tertiary">{row.matchNote}</span>}
                      <RowBindForm
                        stagingId={row.id.toString()}
                        suggestion={
                          suggestion
                            ? { id: suggestion.id.toString(), name: suggestion.name, nameCn: suggestion.nameCn, slug: suggestion.slug }
                            : null
                        }
                        disabled={imported || row.status === "invalid"}
                      />
                    </div>
                  </td>
                  <td className={TD}>
                    {n?.pv_hints?.length ? (
                      <span className="text-xs text-text-secondary">{n.pv_hints.length} 条</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={TD}>
                    {!imported && (
                      <div className="flex flex-col gap-1.5">
                        {!row.subjectId && (
                          <form action={markRowNewAction}>
                            <input type="hidden" name="stagingId" value={row.id.toString()} />
                            <button
                              type="submit"
                              disabled={row.status === "invalid"}
                              className="text-xs text-hue-blue hover:underline disabled:cursor-not-allowed disabled:text-text-tertiary disabled:no-underline"
                            >
                              标记新建
                            </button>
                          </form>
                        )}
                        <form action={skipRowAction}>
                          <input type="hidden" name="stagingId" value={row.id.toString()} />
                          <button
                            type="submit"
                            className="text-xs text-text-secondary hover:text-text-emphasis hover:underline"
                          >
                            {row.status === "skipped" ? "恢复" : "跳过"}
                          </button>
                        </form>
                      </div>
                    )}
                    {imported && (
                      <span className="text-xs text-text-tertiary">
                        已入库{row.subjectId ? (
                          <>
                            {" · "}
                            <Link href={`/admin/subjects/${row.subjectId}`} className="text-hue-blue hover:underline">
                              查看条目
                            </Link>
                          </>
                        ) : null}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </AdminTable>
      </SectionCard>

      <div className="mt-4">
        <Link href="/admin/import" className={btnGhost}>
          返回列表
        </Link>
      </div>
    </div>
  );
}
