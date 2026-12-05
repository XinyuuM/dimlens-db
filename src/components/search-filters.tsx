"use client";

import { useRouter } from "next/navigation";
import { MEDIUM_LABEL } from "@/lib/format";

const MEDIUMS = ["tv", "movie", "ova", "ona", "special", "other"] as const;
const QUARTER_WORD = ["", "冬", "春", "夏", "秋"];

// 2020–2035 季度选项（新 → 旧）
const QUARTER_OPTIONS: Array<{ value: string; label: string }> = (() => {
  const list: Array<{ value: string; label: string }> = [];
  for (let y = 2035; y >= 2020; y--) {
    for (let q = 4; q >= 1; q--) {
      list.push({ value: `${y}-Q${q}`, label: `${y} ${QUARTER_WORD[q]}` });
    }
  }
  return list;
})();

/** 搜索筛选行：medium / quarter / sort，变更即写 URL（保留 q，重置 page） */
export function SearchFilters({
  medium,
  quarter,
  sort,
}: {
  medium?: string;
  quarter?: string;
  sort: string;
}) {
  const router = useRouter();

  function update(key: string, value: string) {
    const p = new URLSearchParams(window.location.search);
    p.delete("page");
    if (value) p.set(key, value);
    else p.delete(key);
    router.push(`/search?${p.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectShell label="类型" value={medium ?? ""} onChange={(v) => update("medium", v)}>
        <option value="">全部类型</option>
        {MEDIUMS.map((m) => (
          <option key={m} value={m}>
            {MEDIUM_LABEL[m] ?? m}
          </option>
        ))}
      </SelectShell>

      <SelectShell label="季度" value={quarter ?? ""} onChange={(v) => update("quarter", v)}>
        <option value="">全部季度</option>
        {QUARTER_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectShell>

      <SelectShell label="排序" value={sort} onChange={(v) => update("sort", v)}>
        <option value="relevance">相关度</option>
        <option value="score">评分</option>
        <option value="date">播出日期</option>
      </SelectShell>
    </div>
  );
}

function SelectShell({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-9 appearance-none rounded-full border border-hairline bg-surface ps-3.5 pe-8 text-sm text-text-emphasis transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
      >
        {children}
      </select>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="pointer-events-none absolute end-3 size-3.5 text-text-tertiary"
        aria-hidden
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  );
}
