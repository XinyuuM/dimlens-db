"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { selectCls } from "@/components/admin-ui";

/** 条目列表筛选：搜索词 + 季度 + 状态 + 类型（写入 URL） */
export function AdminSubjectFilters({
  seasons,
  q,
  seasonId,
  status,
  medium,
}: {
  seasons: { id: string; label: string }[];
  q: string;
  seasonId: string;
  status: string;
  medium: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [query, setQuery] = useState(q);

  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    router.push(`/admin/subjects?${next.toString()}`);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: query.trim() });
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="名称 / 中文名 / slug"
          className="h-9 w-56 rounded-md border border-hairline bg-surface px-3 text-sm text-text-emphasis placeholder:text-text-tertiary focus:border-primary-44 focus:outline-none"
        />
        <button
          type="submit"
          className="h-9 rounded-md border border-hairline bg-surface px-3 text-sm text-text-secondary transition-colors duration-short hover:bg-primary-2 hover:text-text-emphasis motion-reduce:transition-none"
        >
          搜索
        </button>
      </form>

      <select
        value={seasonId}
        onChange={(e) => update({ seasonId: e.target.value })}
        className={selectCls}
        aria-label="按季度筛选"
      >
        <option value="">全部季度</option>
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>

      <select
        value={status}
        onChange={(e) => update({ status: e.target.value })}
        className={selectCls}
        aria-label="按状态筛选"
      >
        <option value="">全部状态</option>
        <option value="draft">草稿</option>
        <option value="reviewing">复核中</option>
        <option value="published">已发布</option>
        <option value="hidden">已下架</option>
      </select>

      <select
        value={medium}
        onChange={(e) => update({ medium: e.target.value })}
        className={selectCls}
        aria-label="按类型筛选"
      >
        <option value="">全部类型</option>
        <option value="tv">TV</option>
        <option value="movie">剧场版</option>
        <option value="ova">OVA</option>
        <option value="ona">ONA</option>
        <option value="special">特别篇</option>
        <option value="other">其他</option>
      </select>
    </div>
  );
}
