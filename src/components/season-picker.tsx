"use client";

import { useRouter } from "next/navigation";
import { quarterToSlug } from "@/lib/format";

const QUARTER_LABEL = ["", "冬", "春", "夏", "秋"];

export type SeasonOptions = Array<{ year: number; quarters: number[] }>;

/** 季度选择器：年份下拉只列有数据的年份，pill 只渲染该年实际存在的季度；切换即导航 */
export function SeasonPicker({
  year,
  quarter,
  options,
}: {
  year: number;
  quarter: number;
  options: SeasonOptions;
}) {
  const router = useRouter();

  // 目标年份存在该季度就去该季度；否则落到该年最新有数据的季度，避免切年份进空页
  function navigate(y: number, q: number) {
    const opt = years.find((o) => o.year === y);
    const target = opt ? (opt.quarters.includes(q) ? q : Math.max(...opt.quarters)) : q;
    router.push(`/schedule/${y}/${quarterToSlug(target)}`);
  }

  // 直接访问了无数据年份时补进选项，避免 select 显示空白
  const years = options.some((o) => o.year === year)
    ? options
    : [{ year, quarters: [quarter] }, ...options];

  // 当前年份可选季度（pill 按冬春夏秋排序）；当前季度无数据时补上以保持高亮
  const yearQuarters = years.find((o) => o.year === year)!.quarters;
  const quarters = yearQuarters.includes(quarter)
    ? [...yearQuarters].sort((a, b) => a - b)
    : [...yearQuarters, quarter].sort((a, b) => a - b);

  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <select
          value={year}
          onChange={(e) => navigate(Number(e.target.value), quarter)}
          aria-label="选择年份"
          className="h-9 appearance-none rounded-full border border-hairline bg-surface ps-3.5 pe-8 text-sm text-text-emphasis transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
        >
          {years.map((o) => (
            <option key={o.year} value={o.year}>
              {o.year}
            </option>
          ))}
        </select>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-text-tertiary"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
      <div className="flex gap-1">
        {quarters.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => navigate(year, q)}
            aria-current={q === quarter ? "true" : undefined}
            className={`h-9 rounded-full px-3.5 text-sm transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
              q === quarter
                ? "bg-primary-100 font-medium text-secondary-100"
                : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
            }`}
          >
            {QUARTER_LABEL[q]}
          </button>
        ))}
      </div>
    </div>
  );
}
