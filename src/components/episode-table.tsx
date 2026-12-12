"use client";

import { useMemo, useState } from "react";
import { formatDateDash } from "@/lib/format";

type EpisodeRow = {
  id: number;
  type: string;
  sort: string; // Decimal 序列化为 string
  name: string | null;
  nameCn: string | null;
  airdate: Date | null;
  duration: number | null;
};

const TABS = [
  { key: "main", label: "本篇" },
  { key: "sp", label: "SP" },
  { key: "op", label: "OP" },
  { key: "ed", label: "ED" },
] as const;

/** 默认展开的行数；超出部分折叠，由「展开全部」按钮释放 */
const PREVIEW_ROWS = 24;

/**
 * 章节表：Tab main/SP/OP/ED；列 = 序号、标题、播出日期、时长。
 * table-fixed + 固定列宽：标题列占剩余空间，日期列定宽保证不折行；窄屏隐藏时长列。
 */
export function EpisodeTable({ episodes }: { episodes: EpisodeRow[] }) {
  const [tab, setTab] = useState<string>("main");
  const [expanded, setExpanded] = useState(false);
  const available = useMemo(
    () => TABS.filter((t) => episodes.some((e) => e.type === t.key)),
    [episodes],
  );
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of episodes) map[e.type] = (map[e.type] ?? 0) + 1;
    return map;
  }, [episodes]);

  const activeTab = available.some((t) => t.key === tab) ? tab : available[0]?.key ?? "main";
  const rows = useMemo(
    () => episodes.filter((e) => e.type === activeTab),
    [episodes, activeTab],
  );
  const visible = expanded ? rows : rows.slice(0, PREVIEW_ROWS);

  if (episodes.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无章节</p>;
  }

  function switchTab(key: string) {
    setTab(key);
    setExpanded(false);
  }

  return (
    <div>
      {available.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1" role="tablist">
          {available.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === activeTab}
              onClick={() => switchTab(t.key)}
              className={`h-8 rounded-full px-3.5 text-sm transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
                t.key === activeTab
                  ? "bg-primary-4 font-medium text-text-emphasis"
                  : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
              }`}
            >
              {t.label}
              <span className="ms-1.5 text-xs tabular-nums opacity-70">{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      <div className="max-w-4xl overflow-x-auto rounded-lg border border-hairline">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline bg-surface-secondary text-start">
              <th className="w-12 max-md:w-10 px-3 py-2.5 text-start font-medium text-text-secondary">
                #
              </th>
              <th className="px-3 py-2.5 text-start font-medium text-text-secondary">标题</th>
              <th className="w-32 max-md:w-30 whitespace-nowrap px-3 py-2.5 text-start font-medium text-text-secondary">
                放送日期
              </th>
              <th className="w-24 whitespace-nowrap px-3 py-2.5 text-start font-medium text-text-secondary max-md:hidden">
                时长
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => {
              const title = e.nameCn || e.name || "（无标题）";
              return (
                <tr key={e.id} className="border-b border-hairline last:border-b-0">
                  <td className="px-3 py-2.5 text-text-tertiary tabular-nums">{trimSort(e.sort)}</td>
                  <td className="px-3 py-2.5 text-text">
                    <span className="block truncate" title={title}>
                      {title}
                    </span>
                    {e.nameCn && e.name && (
                      <span className="block truncate text-xs text-text-tertiary">{e.name}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-text-tertiary tabular-nums">
                    {formatDateDash(e.airdate) || "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-text-tertiary tabular-nums max-md:hidden">
                    {e.duration ? formatDuration(e.duration) : "—"}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-text-tertiary">
                  暂无章节
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {rows.length > PREVIEW_ROWS && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="h-8 rounded-full border border-hairline px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
          >
            {expanded ? "收起" : `展开全部 ${rows.length} 集`}
          </button>
        </div>
      )}
    </div>
  );
}

/** Decimal 序列化串 → 去尾零（"1.0" → "1"，"7.5" → "7.5"） */
function trimSort(s: string): string {
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : s;
}

function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  return `${m} 分钟`;
}
