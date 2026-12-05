"use client";

// PV 类型子筛选：select 变更写入 URL（重置 page）
import { usePathname, useRouter } from "next/navigation";

const TYPE_OPTIONS = [
  ["", "全部类型"],
  ["pv", "主 PV"],
  ["teaser", "预告"],
  ["cm", "CM"],
  ["ncop", "NCOP"],
  ["nced", "NCED"],
  ["interview", "访谈"],
  ["special", "特番"],
  ["other", "其他"],
] as const;

export function PvTypeFilter({ value, status }: { value: string; status: string }) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <select
      value={value}
      onChange={(e) => {
        const params = new URLSearchParams();
        if (status) params.set("status", status);
        if (e.target.value) params.set("type", e.target.value);
        const qs = params.toString();
        router.push(`${pathname}${qs ? `?${qs}` : ""}`);
      }}
      className="select-chevron h-9 rounded-full border border-hairline bg-surface ps-3 pe-8 text-sm text-text-secondary transition-colors duration-short focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
      aria-label="按类型筛选"
    >
      {TYPE_OPTIONS.map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
}
