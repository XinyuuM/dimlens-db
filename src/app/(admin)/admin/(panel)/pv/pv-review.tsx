"use client";

// PV 候选审核 UI：类型 Tab + 状态筛选 + 勾选批量操作 + 行内动作 + 手动添加 BV
// 批量按钮通过 formAction 复用同一隐藏域表单；行内动作各自独立小表单（不可嵌套）

import { useActionState, useMemo, useState } from "react";
import {
  confirmPvsAction,
  rejectPvsAction,
  restorePvAction,
  setPrimaryPvAction,
  linkEpisodeAction,
  addPvAction,
  type AddPvState,
} from "./pv-actions";
import type { PvReviewData, PvView } from "@/lib/admin-queries";
import { PV_TYPE_LABEL } from "@/lib/format";

const TABS: { key: string; label: string; types: string[] | null }[] = [
  { key: "all", label: "全部", types: null },
  { key: "pvteaser", label: "主PV·预告", types: ["pv", "teaser"] },
  { key: "cm", label: "CM", types: ["cm"] },
  { key: "ncopnced", label: "NCOP·NCED", types: ["ncop", "nced"] },
  { key: "interviewspecial", label: "访谈·特番", types: ["interview", "special"] },
  { key: "other", label: "其他", types: ["other"] },
];

const STATUS_CHIPS = [
  { key: "candidate", label: "候选" },
  { key: "confirmed", label: "已确认" },
  { key: "rejected", label: "已拒绝" },
  { key: "all", label: "全部" },
];

const STATUS_CLASS: Record<string, string> = {
  candidate: "bg-amber-50 text-amber-700",
  confirmed: "bg-emerald-50 text-emerald-700",
  rejected: "bg-red-50 text-red-600",
};

const LANG_LABEL: Record<string, string> = { ja: "日语", zh: "中文", en: "英语" };

const BTN =
  "rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-50 whitespace-nowrap";
const BTN_NEUTRAL = `${BTN} border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100`;
const BTN_GREEN = `${BTN} border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50`;
const BTN_RED = `${BTN} border-red-200 bg-white text-red-600 hover:bg-red-50`;

function sortRows(rows: PvView[]): PvView[] {
  return [...rows].sort((a, b) => {
    if (a.sequenceNo != null && b.sequenceNo != null && a.sequenceNo !== b.sequenceNo) {
      return a.sequenceNo - b.sequenceNo;
    }
    if (a.sequenceNo != null && b.sequenceNo == null) return -1;
    if (a.sequenceNo == null && b.sequenceNo != null) return 1;
    const pa = a.publishedAt ?? "";
    const pb = b.publishedAt ?? "";
    if (pa !== pb) return pa < pb ? -1 : 1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return 0;
  });
}

function formatDuration(sec: number | null): string | null {
  if (sec == null || sec <= 0) return null;
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function formatPubDate(iso: string | null): string | null {
  return iso ? iso.slice(0, 10) : null;
}

function PvRow({
  pv,
  episodes,
  selected,
  onToggle,
}: {
  pv: PvView;
  episodes: PvReviewData["episodes"];
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const subjectEpisodes = episodes.filter((e) => e.subjectId === pv.subjectId);
  const isNcopNced = pv.type === "ncop" || pv.type === "nced";
  const canPrimary = pv.type === "pv" || pv.type === "teaser";
  const duration = formatDuration(pv.duration);
  const pubDate = formatPubDate(pv.publishedAt);

  return (
    <li className="flex flex-wrap items-start gap-3 border-t border-neutral-100 py-3 first:border-t-0 first:pt-0">
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onToggle(pv.id)}
        className="mt-1 size-4 accent-neutral-900"
        aria-label={`选择 ${pv.title}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          {pv.url ? (
            <a
              href={pv.url}
              target="_blank"
              rel="noreferrer"
              className="truncate text-sm font-medium text-sky-700 hover:underline"
            >
              {pv.title}
            </a>
          ) : (
            <span className="truncate text-sm font-medium text-neutral-900">{pv.title}</span>
          )}
          {pv.isPrimary && (
            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
              主PV
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
              STATUS_CLASS[pv.status] ?? "bg-neutral-100 text-neutral-600"
            }`}
          >
            {pv.status === "candidate" ? "候选" : pv.status === "confirmed" ? "已确认" : "已拒绝"}
          </span>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-neutral-500">
          <span>{PV_TYPE_LABEL[pv.type] ?? pv.type}</span>
          {pv.sequenceNo != null && <span>序号 {pv.sequenceNo}</span>}
          {pv.version && <span>版本 {pv.version}</span>}
          <span>{pv.source === "bilibili" ? "B站" : "YouTube"} · {pv.videoId}</span>
          {pv.lang && <span>{LANG_LABEL[pv.lang] ?? pv.lang}</span>}
          {duration && <span>{duration}</span>}
          {pubDate && <span>发布 {pubDate}</span>}
          <span>{pv.matchedBy === "manual" ? "手动" : "自动"}</span>
          {pv.episodeLabel && <span>关联 {pv.episodeLabel}</span>}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isNcopNced && (
          <form action={linkEpisodeAction} className="flex items-center gap-1">
            <input type="hidden" name="pvId" value={pv.id} />
            <select
              name="episodeId"
              defaultValue={pv.episodeId ?? ""}
              className="max-w-44 rounded-md border border-neutral-300 bg-white px-1.5 py-1 text-xs text-neutral-700"
              aria-label="关联话数"
            >
              <option value="">未关联话数</option>
              {subjectEpisodes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </select>
            <button type="submit" className={BTN_NEUTRAL}>
              设置
            </button>
          </form>
        )}
        {canPrimary && (
          <form action={setPrimaryPvAction}>
            <input type="hidden" name="pvId" value={pv.id} />
            <button type="submit" className={pv.isPrimary ? BTN_NEUTRAL : BTN_GREEN}>
              {pv.isPrimary ? "取消主PV" : "设为主PV"}
            </button>
          </form>
        )}
        {pv.status === "candidate" && (
          <>
            <form action={confirmPvsAction}>
              <input type="hidden" name="pvIds" value={pv.id} />
              <button type="submit" className={BTN_GREEN}>
                确认
              </button>
            </form>
            <form action={rejectPvsAction}>
              <input type="hidden" name="pvIds" value={pv.id} />
              <button type="submit" className={BTN_RED}>
                拒绝
              </button>
            </form>
          </>
        )}
        {pv.status === "rejected" && (
          <form action={restorePvAction}>
            <input type="hidden" name="pvId" value={pv.id} />
            <button type="submit" className={BTN_NEUTRAL}>
              恢复候选
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

function AddPvForm({ subjects }: { subjects: PvReviewData["subjects"] }) {
  const [state, formAction] = useActionState<AddPvState, FormData>(addPvAction, {});
  const [type, setType] = useState("pv");
  const primaryEnabled = type === "pv" || type === "teaser";

  return (
    <form action={formAction} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <label className="flex flex-col gap-1 text-xs text-neutral-600">
        条目 *
        <select
          name="subjectId"
          required
          className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameCn ? `${s.nameCn}（${s.name}）` : s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-neutral-600">
        B 站链接或 BV 号 *
        <input
          name="link"
          required
          placeholder="BV1… / av… / 视频链接 / b23.tv 短链"
          className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
        />
      </label>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          类型
          <select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
          >
            {Object.entries(PV_TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          序号
          <input
            name="sequenceNo"
            type="number"
            min={1}
            max={99}
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          标签
          <input
            name="label"
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          语言
          <select
            name="lang"
            defaultValue="ja"
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900"
          >
            <option value="ja">日语</option>
            <option value="zh">中文</option>
            <option value="en">英语</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <label
          className={`flex items-center gap-1.5 text-xs text-neutral-600 ${
            primaryEnabled ? "" : "opacity-40"
          }`}
        >
          <input
            type="checkbox"
            name="isPrimary"
            disabled={!primaryEnabled}
            className="size-4 accent-emerald-600"
          />
          设为主PV（仅主PV / 特报；同条目已有主PV将被替换）
        </label>
        <button
          type="submit"
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          拉取视频信息并添加候选
        </button>
        {state.error && <p className="text-xs text-red-600">{state.error}</p>}
        {state.ok && <p className="text-xs text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}

export default function PvReview({ data }: { data: PvReviewData }) {
  const [tab, setTab] = useState("all");
  const [status, setStatus] = useState("candidate");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    const types = TABS.find((t) => t.key === tab)?.types ?? null;
    return data.pvs.filter(
      (p) =>
        (types === null || types.includes(p.type)) &&
        (status === "all" || p.status === status),
    );
  }, [data.pvs, tab, status]);

  const grouped = useMemo(() => {
    const bySubject = new Map<string, PvView[]>();
    for (const p of visible) {
      const list = bySubject.get(p.subjectId) ?? [];
      list.push(p);
      bySubject.set(p.subjectId, list);
    }
    return [...bySubject.entries()].map(([subjectId, rows]) => ({
      subjectId,
      subjectName: rows[0].subjectName,
      subjectNameCn: rows[0].subjectNameCn,
      rows: sortRows(rows),
    }));
  }, [visible]);

  const visibleIds = useMemo(() => visible.map((p) => p.id), [visible]);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((prev) => {
      if (allSelected) {
        const next = new Set(prev);
        for (const id of visibleIds) next.delete(id);
        return next;
      }
      return new Set([...prev, ...visibleIds]);
    });
  };

  const candidateCount = data.pvs.filter((p) => p.status === "candidate").length;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-extrabold text-neutral-900">PV 候选审核</h1>
          <p className="text-xs text-neutral-500">
            共 {data.pvs.length} 条，其中候选 {candidateCount} 条
          </p>
        </div>
        <nav className="flex flex-wrap gap-1">
          {TABS.map((t) => {
            const count =
              t.types === null
                ? data.pvs.length
                : data.pvs.filter((p) => t.types!.includes(p.type)).length;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`rounded-full px-3 py-1 text-xs ${
                  tab === t.key
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                }`}
              >
                {t.label} {count}
              </button>
            );
          })}
        </nav>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-neutral-500">状态</span>
          {STATUS_CHIPS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setStatus(c.key)}
              className={`rounded-full px-3 py-1 text-xs ${
                status === c.key
                  ? "bg-sky-600 text-white"
                  : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <form action={confirmPvsAction} className="flex items-center gap-2">
          {[...selected].map((id) => (
            <input key={id} type="hidden" name="pvIds" value={id} />
          ))}
          <span className="text-xs text-neutral-500">已选 {selected.size}</span>
          <button
            type="button"
            onClick={toggleAll}
            className={BTN_NEUTRAL}
            disabled={visibleIds.length === 0}
          >
            {allSelected ? "取消全选" : "全选可见"}
          </button>
          <button type="submit" formAction={confirmPvsAction} className={BTN_GREEN} disabled={selected.size === 0}>
            批量确认
          </button>
          <button type="submit" formAction={rejectPvsAction} className={BTN_RED} disabled={selected.size === 0}>
            批量拒绝
          </button>
        </form>
      </section>

      {data.subjects.length > 0 && (
        <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
          <h2 className="text-sm font-bold text-neutral-900">手动添加候选</h2>
          <AddPvForm subjects={data.subjects} />
        </section>
      )}

      {grouped.length === 0 ? (
        <p className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-500">
          没有符合条件的 PV。入库批次或手动添加后将出现在这里。
        </p>
      ) : (
        grouped.map((g) => (
          <section key={g.subjectId} className="rounded-xl border border-neutral-200 bg-white p-4">
            <h2 className="text-sm font-bold text-neutral-900">
              {g.subjectNameCn ?? g.subjectName}
              {g.subjectNameCn && (
                <span className="ml-2 text-xs font-normal text-neutral-500">{g.subjectName}</span>
              )}
            </h2>
            <ul className="flex flex-col">
              {g.rows.map((pv) => (
                <PvRow
                  key={pv.id}
                  pv={pv}
                  episodes={data.episodes}
                  selected={selected.has(pv.id)}
                  onToggle={toggle}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
