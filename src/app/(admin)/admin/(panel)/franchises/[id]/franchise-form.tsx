"use client";

// 系列头编辑（§8.7 A-FRAN-E）：名称 / slug / 简介 / 封面条目（搜索选择）
import { useActionState, useState } from "react";
import { updateFranchiseAction } from "../actions";
import { SubjectSearchSelect, type SubjectHit } from "@/app/(admin)/admin/(panel)/subject-search-select";
import { btnPrimary, FormField, inputCls, textareaCls } from "@/components/admin-ui";

export function FranchiseForm({
  franchiseId,
  name,
  slug,
  description,
  coverSubject,
}: {
  franchiseId: string;
  name: string;
  slug: string;
  description: string;
  coverSubject: { id: string; name: string } | null;
}) {
  const [cover, setCover] = useState(coverSubject);
  const [state, formAction, pending] = useActionState(updateFranchiseAction, null);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="franchiseId" value={franchiseId} />
      <input type="hidden" name="coverSubjectId" value={cover?.id ?? ""} />

      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="系列名称 *" htmlFor="ff-name" error={state && !state.ok ? state.fieldErrors?.name : undefined}>
          <input id="ff-name" name="name" defaultValue={name} required maxLength={255} className={inputCls} />
        </FormField>
        <FormField
          label="slug *"
          htmlFor="ff-slug"
          hint="公开页 /series/{slug}"
          error={state && !state.ok ? state.fieldErrors?.slug : undefined}
        >
          <input id="ff-slug" name="slug" defaultValue={slug} required maxLength={191} className={`${inputCls} font-mono`} />
        </FormField>
      </div>

      <FormField label="系列简介" htmlFor="ff-desc">
        <textarea id="ff-desc" name="description" defaultValue={description} rows={3} className={textareaCls} />
      </FormField>

      <div>
        <span className="mb-1 block text-xs font-medium text-text-secondary">封面条目（系列页头图来源）</span>
        {cover ? (
          <div className="flex h-9 max-w-md items-center justify-between gap-2 rounded-md border border-hairline bg-primary-2 px-3">
            <span className="truncate text-sm text-text-emphasis">{cover.name}</span>
            <button type="button" onClick={() => setCover(null)} className="shrink-0 text-xs text-text-tertiary hover:text-hue-red">
              移除
            </button>
          </div>
        ) : (
          <div className="max-w-md">
            <SubjectSearchSelect onPick={(h: SubjectHit) => setCover({ id: h.id, name: h.nameCn || h.name })} placeholder="搜索设为封面的条目…" />
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-hairline pt-4">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "保存中…" : "保存"}
        </button>
        {state && (
          <p className={`text-sm ${state.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>
            {state.ok ? state.data : state.message}
          </p>
        )}
      </div>
    </form>
  );
}
