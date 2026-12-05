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

/** 章节表：Tab main/SP/OP/ED；列 = 序号、标题、播出日期、时长 */
export function EpisodeTable({ episodes }: { episodes: EpisodeRow[] }) {
  const [tab, setTab] = useState<string>("main");
  const available = useMemo(
    () => TABS.filter((t) => episodes.some((e) => e.type === t.key)),
    [episodes],
  );
  const rows = useMemo(
    () => episodes.filter((e) => e.type === tab),
    [episodes, tab],
  );

  if (episodes.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无章节</p>;
  }

  const activeTab = available.some((t) => t.key === tab) ? tab : available[0]?.key ?? "main";

  return (
    <div>
      {available.length > 1 && (
        <div className="mb-3 flex gap-1" role="tablist">
          {available.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === activeTab}
              onClick={() => setTab(t.key)}
              className={`h-8 rounded-full px-3.5 text-sm transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
                t.key === activeTab
                  ? "bg-primary-4 font-medium text-text-emphasis"
                  : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-hairline">
        <table className="w-full min-w-130 border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline bg-surface-secondary text-start">
              <th className="w-16 px-3 py-2.5 text-start font-medium text-text-secondary">#</th>
              <th className="px-3 py-2.5 text-start font-medium text-text-secondary">标题</th>
              <th className="w-28 px-3 py-2.5 text-start font-medium text-text-secondary">播出日期</th>
              <th className="w-20 px-3 py-2.5 text-start font-medium text-text-secondary">时长</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-b border-hairline last:border-b-0">
                <td className="px-3 py-2.5 text-text-tertiary tabular-nums">{trimSort(e.sort)}</td>
                <td className="px-3 py-2.5 text-text">
                  {e.nameCn || e.name || "（无标题）"}
                  {e.nameCn && e.name && (
                    <span className="ms-2 text-xs text-text-tertiary">{e.name}</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-text-tertiary tabular-nums">
                  {formatDateDash(e.airdate) || "—"}
                </td>
                <td className="px-3 py-2.5 text-text-tertiary tabular-nums">
                  {e.duration ? formatDuration(e.duration) : "—"}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-text-tertiary">
                  暂无章节
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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
