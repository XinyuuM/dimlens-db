import Link from "next/link";
import { formatDateCn, formatScore, MEDIUM_LABEL, beijingNow } from "@/lib/format";
import { adminListSubjects, listSeasons } from "@/lib/queries/admin";
import { StatusDot } from "@/components/admin-ui";
import { AdminPageHeader, AdminTable, TH, TD } from "@/components/admin-ui";
import { AdminSubjectFilters } from "./admin-subject-filters";

export const metadata = { title: "条目管理" };

function pageHref(base: Record<string, string>, page: number): string {
  const sp = new URLSearchParams(base);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return `/admin/subjects${qs ? `?${qs}` : ""}`;
}

export default async function AdminSubjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; seasonId?: string; status?: string; medium?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const seasonId = /^\d+$/.test(sp.seasonId ?? "") ? BigInt(sp.seasonId!) : undefined;
  const status = ["draft", "reviewing", "published", "hidden"].includes(sp.status ?? "") ? sp.status : undefined;
  const medium = ["tv", "movie", "ova", "ona", "special", "other"].includes(sp.medium ?? "") ? sp.medium : undefined;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);

  const [{ rows, total, totalPages }, seasons] = await Promise.all([
    adminListSubjects({ q, seasonId, status, medium, page }),
    listSeasons(),
  ]);

  const filterState = { q, seasonId: sp.seasonId ?? "", status: sp.status ?? "", medium: sp.medium ?? "" };
  const pageBase: Record<string, string> = {};
  if (q) pageBase.q = q;
  if (sp.seasonId) pageBase.seasonId = sp.seasonId;
  if (sp.status) pageBase.status = sp.status;
  if (sp.medium) pageBase.medium = sp.medium;

  const bj = beijingNow();
  const currentSeasonId = seasons.find((s) => s.year === bj.year && s.quarter === bj.quarter)?.id.toString();

  return (
    <div>
      <AdminPageHeader title="条目管理" caption={`共 ${total} 条 · 点击行内「校对」进入条目校对页`} />

      <AdminSubjectFilters
        seasons={seasons.map((s) => ({
          id: s.id.toString(),
          year: s.year,
          quarter: s.quarter,
          label: s.label,
        }))}
        currentSeasonId={currentSeasonId}
        {...filterState}
      />

      <AdminTable
        head={
          <>
            <th className={TH}>封面</th>
            <th className={TH}>条目</th>
            <th className={TH}>slug</th>
            <th className={TH}>类型</th>
            <th className={TH}>季度</th>
            <th className={TH}>评分</th>
            <th className={TH}>状态</th>
            <th className={TH}>更新时间</th>
            <th className={TH} />
          </>
        }
      >
        {rows.length === 0 ? (
          <tr>
            <td className={TD} colSpan={9}>
              <p className="py-8 text-center text-sm text-text-tertiary">无匹配条目。</p>
            </td>
          </tr>
        ) : (
          rows.map((s) => (
            <tr key={s.id} className="transition-colors duration-short hover:bg-primary-2 motion-reduce:transition-none">
              <td className={TD}>
                {s.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.coverUrl} alt="" className="h-12 w-8 rounded-sm object-cover" loading="lazy" />
                ) : (
                  <div className="h-12 w-8 rounded-sm bg-primary-2" />
                )}
              </td>
              <td className={TD}>
                <Link href={`/admin/subjects/${s.id}`} className="font-medium text-text-emphasis hover:underline">
                  {s.nameCn || s.name}
                </Link>
                {s.nameCn && s.name !== s.nameCn && (
                  <p className="text-xs text-text-tertiary">{s.name}</p>
                )}
              </td>
              <td className={`${TD} font-mono text-xs`}>{s.slug}</td>
              <td className={TD}>{MEDIUM_LABEL[s.medium] ?? s.medium}</td>
              <td className={TD}>{s.season ? s.season.label : "—"}</td>
              <td className={`${TD} tabular-nums`}>{formatScore(s.ratingScore?.toString() ?? null) ?? "—"}</td>
              <td className={TD}>
                <StatusDot status={s.dataStatus} />
              </td>
              <td className={TD}>{formatDateCn(s.updatedAt)}</td>
              <td className={TD}>
                <Link href={`/admin/subjects/${s.id}`} className="text-sm text-hue-blue hover:underline">
                  校对 →
                </Link>
              </td>
            </tr>
          ))
        )}
      </AdminTable>

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-center gap-2" aria-label="分页">
          {page > 1 && (
            <Link href={pageHref(pageBase, page - 1)} className="text-sm text-text-secondary hover:text-text-emphasis">
              ← 上一页
            </Link>
          )}
          <span className="text-sm text-text-tertiary">
            第 {page} / {totalPages} 页
          </span>
          {page < totalPages && (
            <Link href={pageHref(pageBase, page + 1)} className="text-sm text-text-secondary hover:text-text-emphasis">
              下一页 →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
