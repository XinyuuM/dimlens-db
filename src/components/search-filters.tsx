"use client";

import { useRouter } from "next/navigation";
import { MEDIUM_LABEL } from "@/lib/format";
import type { SeasonOptions } from "@/components/season-picker";

const MEDIUMS = ["tv", "movie", "ova", "ona", "special", "other"] as const;
const QUARTER_WORD = ["", "冬", "春", "夏", "秋"];

/** 搜索筛选行：medium / 年份 / 季度 / sort，变更即写 URL（保留 q，重置 page）；
 * 年份与季度两级联动，选项只来自有数据的季度（URL 参数仍为 quarter=YYYY-QN） */
export function SearchFilters({
  medium,
  quarter,
  sort,
  seasons,
}: {
  medium?: string;
  quarter?: string;
  sort: string;
  seasons: SeasonOptions;
}) {
  const router = useRouter();

  const selYear = quarter ? Number(quarter.split("-Q")[0]) : null;
  const selQ = quarter ? Number(quarter.split("-Q")[1]) : null;

  function update(key: string, value: string) {
    const p = new URLSearchParams(window.location.search);
    p.delete("page");
    if (value) p.set(key, value);
    else p.delete(key);
    router.push(`/search?${p.toString()}`);
  }

  // 选中的年份无数据（伪造 URL 等）时补进选项，避免 select 显示空白
  const years = selYear && !seasons.some((o) => o.year === selYear)
    ? [{ year: selYear, quarters: selQ ? [selQ] : [] }, ...seasons]
    : seasons;
  const quarterChoices = years.find((o) => o.year === selYear)?.quarters ?? [];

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

      <SelectShell
        label="年份"
        value={selYear ? String(selYear) : ""}
        onChange={() => update("quarter", "")}
      >
        <option value="">全部年份</option>
        {years.map((o) => (
          <option key={o.year} value={o.year}>
            {o.year}
          </option>
        ))}
      </SelectShell>

      <SelectShell
        label="季度"
        value={selQ ? String(selQ) : ""}
        disabled={!selYear}
        onChange={(v) => update("quarter", v && selYear ? `${selYear}-Q${v}` : "")}
      >
        <option value="">全部季度</option>
        {[...quarterChoices].sort((a, b) => a - b).map((q) => (
          <option key={q} value={q}>
            {QUARTER_WORD[q]}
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
  disabled,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-9 appearance-none rounded-full border border-hairline bg-surface ps-3.5 pe-8 text-sm text-text-emphasis transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50"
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
