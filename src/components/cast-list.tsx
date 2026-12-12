"use client";

import { useState } from "react";

type CastRow = {
  id: number;
  role: string;
  character: {
    id: number;
    name: string;
    actors: Array<{ person: { id: number; name: string } }>;
  };
};

/** 分组标题（按 role） */
const ROLE_GROUPS = [
  { role: "main", label: "主角" },
  { role: "support", label: "配角" },
  { role: "background", label: "背景" },
] as const;

/** 每组默认展示条数；超出折叠，由「展开全部」释放 */
const PREVIEW_ROWS = 6;

/** 单个分组：可折叠的 CAST 列表 */
function CastGroup({ label, rows }: { label: string; rows: CastRow[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, PREVIEW_ROWS);

  return (
    <div>
      <p className="mb-2 text-xs text-text-tertiary">{label}</p>
      <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((r) => {
          const actors = r.character.actors.map((a) => a.person.name).join(" / ");
          return (
            <li
              key={r.id}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-baseline gap-x-4 border-t border-hairline px-3 py-2.5 transition-colors duration-short ease-curve-a hover:bg-primary-4 motion-reduce:transition-none [&:first-child]:border-t-0 md:[&:nth-child(-n+2)]:border-t-0 lg:[&:nth-child(-n+3)]:border-t-0"
            >
              <span
                className="min-w-0 truncate text-sm text-text-emphasis"
                title={r.character.name}
              >
                {r.character.name}
              </span>
              <span className="min-w-0 truncate text-sm text-text-secondary" title={actors}>
                {actors || "—"}
              </span>
            </li>
          );
        })}
      </ul>
      {rows.length > PREVIEW_ROWS && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 h-8 rounded-full border border-hairline px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          {expanded ? "收起" : `展开全部 ${rows.length} 位`}
        </button>
      )}
    </div>
  );
}

/**
 * CAST 列表：按 role 分组（主角 / 配角 / 背景），
 * 每行 = 角色名 | 声优名（两列对齐，声优列起始位置固定，便于横向扫读）。
 * 默认显示前 6 条，可展开全部。
 */
export function CastList({ rows }: { rows: CastRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无制作信息</p>;
  }
  const groups = ROLE_GROUPS.map((g) => ({
    label: g.label,
    items: rows.filter((r) => r.role === g.role),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <CastGroup key={g.label} label={g.label} rows={g.items} />
      ))}
    </div>
  );
}
