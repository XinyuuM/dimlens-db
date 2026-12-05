"use client";

import { useEffect, useRef, useState } from "react";
import { searchSubjectsAction, type SubjectHit } from "./subject-search-action";

export type { SubjectHit };

/**
 * 条目搜索选择器（换绑 / 新增关系 / 封面条目 / 合并面板共用）：
 * 输入防抖 300ms → server action 搜索 → 下拉点选。
 */
export function SubjectSearchSelect({
  onPick,
  placeholder = "搜索条目（中文名 / 原名）…",
  autoFocus,
}: {
  onPick: (hit: SubjectHit) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SubjectHit[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = q.trim();
    const timer = setTimeout(async () => {
      if (!query) {
        setHits(null);
        setOpen(false);
        return;
      }
      setLoading(true);
      const res = await searchSubjectsAction(query);
      setLoading(false);
      if (res.ok) {
        setHits(res.data);
        setOpen(true);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  // 点击组件外收起下拉
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={boxRef} className="relative">
      <input
        type="text"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits && hits.length > 0 && setOpen(true)}
        className="h-9 w-full rounded-md border border-hairline bg-surface px-3 text-base text-text-emphasis placeholder:text-text-tertiary focus:border-primary-44 focus:outline-none"
      />
      {loading && (
        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-xs text-text-tertiary">搜索中…</span>
      )}
      {open && hits && hits.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-hairline bg-surface py-1 shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(h);
                  setOpen(false);
                  setQ("");
                  setHits(null);
                }}
                className="block w-full px-3 py-2 text-start text-sm transition-colors duration-short hover:bg-primary-2 motion-reduce:transition-none"
              >
                <span className="text-text-emphasis">{h.nameCn || h.name}</span>
                {h.nameCn && h.name !== h.nameCn && (
                  <span className="ms-2 text-xs text-text-tertiary">{h.name}</span>
                )}
                <span className="ms-2 text-xs text-text-tertiary">{h.date ?? "未定档"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && hits && hits.length === 0 && !loading && (
        <p className="absolute z-30 mt-1 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-text-tertiary shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
          无匹配条目
        </p>
      )}
    </div>
  );
}
