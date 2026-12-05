"use client";

import { useRouter } from "next/navigation";
import { quarterToSlug } from "@/lib/format";

const QUARTERS = [
  { q: 1, label: "冬" },
  { q: 2, label: "春" },
  { q: 3, label: "夏" },
  { q: 4, label: "秋" },
];

/** 季度选择器：年份下拉（2020–2035）+ 四季 pill，切换即导航 */
export function SeasonPicker({ year, quarter }: { year: number; quarter: number }) {
  const router = useRouter();

  const years = Array.from({ length: 2035 - 2020 + 1 }, (_, i) => 2020 + i);

  function navigate(y: number, q: number) {
    router.push(`/schedule/${y}/${quarterToSlug(q)}`);
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <select
          value={year}
          onChange={(e) => navigate(Number(e.target.value), quarter)}
          aria-label="选择年份"
          className="h-9 appearance-none rounded-full border border-hairline bg-surface ps-3.5 pe-8 text-sm text-text-emphasis transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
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
        {QUARTERS.map((item) => (
          <button
            key={item.q}
            type="button"
            onClick={() => navigate(year, item.q)}
            aria-current={item.q === quarter ? "true" : undefined}
            className={`h-9 rounded-full px-3.5 text-sm transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
              item.q === quarter
                ? "bg-primary-100 font-medium text-secondary-100"
                : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
