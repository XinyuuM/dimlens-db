import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  MEDIUM_LABEL,
  PV_GROUP_LABEL,
  ROLE_LABEL,
  WEEKDAY_CN,
} from "@/lib/format";
import { getSubjectDetail, getSubjectTitle } from "@/lib/queries";
import { CoverPlaceholder } from "@/components/SubjectCard";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-4 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-bold text-neutral-900">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-400">{children}</p>;
}

const COLLECTION_LABEL: Record<string, string> = {
  wish: "想看",
  collect: "看过",
  doing: "在看",
  on_hold: "搁置",
  dropped: "抛弃",
};

export async function generateMetadata({
  params,
}: PageProps<"/anime/[id]">): Promise<Metadata> {
  const { id } = await params;
  const title = await getSubjectTitle(id);
  return { title: title ?? "条目详情" };
}

function DetailSkeleton() {
  return (
    <div className="p-4">
      <div className="h-40 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="mt-4 h-28 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      ))}
    </div>
  );
}

export default function AnimePage({
  params,
}: PageProps<"/anime/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AnimeContent params={params} />
    </Suspense>
  );
}

async function AnimeContent({
  params,
}: {
  params: PageProps<"/anime/[id]">["params"];
}) {
  const { id } = await params;
  let subjectId: bigint;
  try {
    subjectId = BigInt(id);
  } catch {
    notFound();
  }

  const s = await getSubjectDetail(subjectId);
  if (!s) notFound();

  const title = s.nameCn ?? s.name;
  const ratingEntries = s.ratingCount
    ? Object.entries(s.ratingCount)
        .map(([k, v]) => ({ score: Number(k), count: v }))
        .filter((e) => e.score >= 1 && e.score <= 10)
        .sort((a, b) => b.score - a.score)
    : [];
  const maxRatingCount = Math.max(1, ...ratingEntries.map((e) => e.count));

  // PV 按类型分组
  const pvGroups = new Map<string, typeof s.pvs>();
  for (const pv of s.pvs) {
    const list = pvGroups.get(pv.type) ?? [];
    list.push(pv);
    pvGroups.set(pv.type, list);
  }

  return (
    <div className="pb-6">
      {/* 顶部横幅 + 基本信息头 */}
      <div className="relative">
        <div
          className="h-32 w-full bg-gradient-to-r from-sky-200 to-indigo-200 sm:h-40"
          style={
            s.heroUrl
              ? {
                  backgroundImage: `linear-gradient(to bottom, rgba(255,255,255,0.1), rgba(248,249,250,1)), url(${s.heroUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined
          }
        />
        <div className="flex gap-4 px-4">
          <div className="-mt-10 w-28 shrink-0 sm:w-32">
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-md">
              {s.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.coverUrl}
                  alt={title}
                  className="aspect-[2/3] w-full object-cover"
                />
              ) : (
                <CoverPlaceholder name={title} />
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1 pt-2">
            <h1 className="text-lg font-extrabold leading-snug text-neutral-900 sm:text-xl">
              {title}
            </h1>
            {s.nameCn && (
              <p className="mt-0.5 truncate text-sm text-neutral-500">{s.name}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded bg-sky-100 px-1.5 py-0.5 font-medium text-sky-700">
                {MEDIUM_LABEL[s.medium] ?? s.medium}
              </span>
              {s.season && (
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                  {s.season.label}季
                </span>
              )}
              {s.platform && (
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                  {s.platform}
                </span>
              )}
              {s.totalEpisodes != null && (
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                  {s.totalEpisodes} 话
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              {[
                s.airWeekday != null ? `每周${WEEKDAY_CN[s.airWeekday - 1]}` : null,
                s.airTimeCn,
                s.date ? `${s.date} 开播` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "未定档"}
            </p>
          </div>
          {s.ratingScore != null && (
            <div className="hidden shrink-0 flex-col items-center justify-center px-2 pt-2 sm:flex">
              <span className="text-3xl font-extrabold text-amber-500">
                {s.ratingScore.toFixed(1)}
              </span>
              <span className="text-xs text-neutral-500">
                {s.ratingTotal} 人评分
                {s.ratingRank != null && ` · RANK ${s.ratingRank}`}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="px-4">
        {/* 简介 */}
        <Section title="简介">
          {s.summary ? (
            s.summary.length <= 160 ? (
              <p className="text-sm leading-6 whitespace-pre-line text-neutral-700">
                {s.summary}
              </p>
            ) : (
              <details>
                <summary className="cursor-pointer select-none text-xs text-sky-600">
                  展开 / 收起简介
                </summary>
                <p className="mt-2 text-sm leading-6 whitespace-pre-line text-neutral-700">
                  {s.summary}
                </p>
              </details>
            )
          ) : (
            <Empty>暂无简介</Empty>
          )}
        </Section>

        {/* 元数据（infobox） */}
        {s.infoboxes.length > 0 && (
          <Section title="详细信息">
            <dl className="space-y-1.5 text-sm">
              {s.infoboxes.map((i, idx) => (
                <div key={idx} className="flex gap-3">
                  <dt className="w-24 shrink-0 text-neutral-500">{i.key}</dt>
                  <dd className="min-w-0 flex-1 text-neutral-800">
                    {typeof i.value === "string" || typeof i.value === "number"
                      ? i.value
                      : JSON.stringify(i.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}

        {/* 评分分布 */}
        {ratingEntries.length > 0 && (
          <Section title="评分分布">
            <ul className="space-y-1">
              {ratingEntries.map((e) => (
                <li key={e.score} className="flex items-center gap-2 text-xs">
                  <span className="w-7 text-right text-neutral-500">{e.score}★</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded bg-neutral-100">
                    <div
                      className="h-full rounded bg-amber-400"
                      style={{ width: `${(e.count / maxRatingCount) * 100}%` }}
                    />
                  </div>
                  <span className="w-12 text-neutral-500">{e.count}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* 收藏统计 */}
        {s.collection && (
          <Section title="收藏统计">
            <ul className="flex flex-wrap gap-2">
              {Object.entries(s.collection).map(([k, v]) => (
                <li
                  key={k}
                  className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-600"
                >
                  {COLLECTION_LABEL[k] ?? k}
                  <span className="ml-1 font-medium text-neutral-800">{v}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* PV */}
        <Section title="PV / 预告">
          {s.pvs.length > 0 ? (
            <div className="space-y-3">
              {[...pvGroups.entries()].map(([type, list]) => (
                <div key={type}>
                  <h3 className="mb-1.5 text-xs font-bold text-neutral-500">
                    {PV_GROUP_LABEL[type] ?? type}
                  </h3>
                  <ul className="flex flex-wrap gap-2">
                    {list.map((pv) => (
                      <li key={pv.id}>
                        {pv.url ? (
                          <a
                            href={pv.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-700 hover:border-sky-300 hover:text-sky-600"
                          >
                            {pv.title}
                            {pv.label && (
                              <span className="text-neutral-400">({pv.label})</span>
                            )}
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-400">
                            {pv.title}
                            {pv.label && `(${pv.label})`}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="text-xs text-neutral-400">
                播放器功能开发中，暂提供来源链接跳转。
              </p>
            </div>
          ) : (
            <Empty>暂无已确认 PV</Empty>
          )}
        </Section>

        {/* CAST */}
        <Section title="CAST">
          {s.characters.length > 0 ? (
            <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {s.characters.map((c, idx) => (
                <li key={idx} className="text-sm leading-5">
                  <span className="text-neutral-800">{c.name}</span>
                  <span className="ml-1 text-xs text-neutral-400">
                    {ROLE_LABEL[c.role] ?? c.role}
                  </span>
                  {c.actors.length > 0 && (
                    <span className="block text-xs text-neutral-500">
                      CV: {c.actors.join(" / ")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>暂无角色信息</Empty>
          )}
        </Section>

        {/* STAFF */}
        <Section title="STAFF">
          {s.staff.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {s.staff.map((p, idx) => (
                <li key={idx} className="flex gap-3">
                  <span className="w-28 shrink-0 text-neutral-500">{p.relation}</span>
                  <span className="min-w-0 flex-1 text-neutral-800">
                    {p.personName}
                    {p.isCompany && (
                      <span className="ml-1 text-xs text-neutral-400">（公司）</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>暂无制作信息</Empty>
          )}
        </Section>

        {/* 剧集 */}
        <Section title="剧集列表">
          {s.episodes.length > 0 ? (
            <ul className="divide-y divide-neutral-100">
              {s.episodes.map((e) => (
                <li key={e.id} className="flex items-baseline gap-2 py-1.5 text-sm">
                  <span className="w-9 shrink-0 text-right font-mono text-xs text-neutral-400">
                    {e.ep ?? e.sort}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-neutral-800">
                    {e.nameCn ?? e.name ?? "—"}
                    {e.nameCn && e.name && (
                      <span className="ml-1 text-xs text-neutral-400">{e.name}</span>
                    )}
                  </span>
                  {e.airdate && (
                    <span className="shrink-0 text-xs text-neutral-400">{e.airdate}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>暂无剧集数据</Empty>
          )}
        </Section>

        {/* 关联条目 */}
        {s.relationsFrom.length > 0 || s.relationsTo.length > 0 ? (
          <Section title="关联条目">
            <ul className="space-y-1.5 text-sm">
              {s.relationsFrom.map((r) => (
                <li key={`f-${r.id}-${r.relation}`}>
                  <Link href={`/anime/${r.id}`} className="group flex gap-2">
                    <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-500">
                      {r.relation}
                    </span>
                    <span className="truncate text-neutral-800 group-hover:text-sky-600">
                      {r.nameCn ?? r.name}
                    </span>
                  </Link>
                </li>
              ))}
              {s.relationsTo.map((r) => (
                <li key={`t-${r.id}-${r.relation}`}>
                  <Link href={`/anime/${r.id}`} className="group flex gap-2">
                    <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-500">
                      {r.relation}
                    </span>
                    <span className="truncate text-neutral-800 group-hover:text-sky-600">
                      {r.nameCn ?? r.name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {/* 所属系列（系列页 M3 开发，暂为纯文本） */}
        {s.franchises.length > 0 && (
          <Section title="所属系列">
            <ul className="space-y-1 text-sm">
              {s.franchises.map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <span className="text-neutral-800">
                    {f.name}
                    {f.seasonNo != null && `（第 ${f.seasonNo} 季）`}
                  </span>
                  {f.isMain && (
                    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-xs text-sky-700">
                      本篇
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-neutral-400">系列总览页开发中。</p>
          </Section>
        )}

        <p className="mt-4 px-1 text-xs text-neutral-400">
          数据来源{" "}
          <a
            href={`https://bgm.tv/subject/${s.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Bangumi
          </a>
          ，仅供学习交流。
        </p>
      </div>
    </div>
  );
}
