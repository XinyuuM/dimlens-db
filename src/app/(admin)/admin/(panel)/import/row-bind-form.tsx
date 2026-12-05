"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { confirmRowMatchAction } from "./actions";
import { SubjectSearchSelect, type SubjectHit } from "../subject-search-select";

/** 行级匹配绑定：显示建议（server 传入）→ 可搜索换绑 → 确认（confirmRowMatchAction） */
export function RowBindForm({
  stagingId,
  suggestion,
  disabled,
}: {
  stagingId: string;
  suggestion: { id: string; name: string; nameCn: string | null; slug: string } | null;
  disabled: boolean;
}) {
  const [picked, setPicked] = useState<SubjectHit | null>(null);
  const { pending } = useFormStatus();

  if (disabled) {
    return suggestion ? (
      <a href={`/admin/subjects/${suggestion.id}`} className="text-sm text-hue-blue hover:underline">
        {suggestion.nameCn || suggestion.name}
      </a>
    ) : (
      <span className="text-sm text-text-tertiary">—</span>
    );
  }

  return (
    <form action={confirmRowMatchAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="stagingId" value={stagingId} />
      <input type="hidden" name="subjectId" value={picked?.id ?? ""} />

      {!picked && suggestion && (
        <>
          <a href={`/admin/subjects/${suggestion.id}`} className="text-sm text-text-emphasis hover:underline">
            {suggestion.nameCn || suggestion.name}
          </a>
          <span className="text-xs text-text-tertiary">建议</span>
        </>
      )}
      {picked && (
        <span className="text-sm text-text-emphasis">
          将绑定：{picked.nameCn || picked.name}
          <span className="ms-1 text-xs text-text-tertiary">{picked.date ?? "未定档"}</span>
        </span>
      )}

      <SubjectSearchSelect onPick={setPicked} placeholder="搜索换绑…" />

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-7 items-center rounded-sm border border-hairline bg-surface px-2.5 text-xs text-text-secondary transition-colors duration-short hover:bg-primary-2 hover:text-text-emphasis disabled:opacity-50 motion-reduce:transition-none"
      >
        {picked ? "绑定所选" : suggestion ? "确认建议" : "搜索绑定"}
      </button>
    </form>
  );
}
