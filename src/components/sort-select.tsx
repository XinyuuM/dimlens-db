"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

const SORT_OPTIONS = [
  { value: "weekday", label: "按星期与时间" },
  { value: "date", label: "按放送日期" },
  { value: "score", label: "按评分" },
];

/** 列表排序下拉：变更写入 URL（?sort=），刷新保持 */
export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function change(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "weekday") params.delete("sort");
    else params.set("sort", next);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <label className="flex items-center gap-2 text-sm text-text-tertiary">
      排序
      <select
        value={value}
        onChange={(e) => change(e.target.value)}
        className="select-chevron h-8 rounded-full border border-hairline bg-surface ps-2.5 pe-8 text-sm text-text-emphasis transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
