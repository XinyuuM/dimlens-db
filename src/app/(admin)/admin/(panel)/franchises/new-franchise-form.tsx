"use client";

// 新建系列（§8.7 A-FRAN）：名称（slug 自动建议）+ 描述；成功后由 Action redirect 到编辑页
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { createFranchiseAction } from "./actions";
import { FormField, inputCls, textareaCls, btnPrimary } from "@/components/admin-ui";

function SubmitBtn() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={btnPrimary}>
      {pending ? "创建中…" : "创建系列"}
    </button>
  );
}

export function NewFranchiseForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [state, formAction] = useActionState(createFranchiseAction, null);

  // slug 自动建议：与 Action 内 slugify 同规则（预览用，留空则 Action 生成）
  const suggested = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);

  return (
    <section className="rounded-md border border-hairline bg-surface">
      <header className="border-b border-hairline px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between text-sm font-medium text-text-emphasis"
        >
          新建系列
          <span aria-hidden className="text-text-tertiary">{open ? "−" : "+"}</span>
        </button>
      </header>
      {open && (
        <form action={formAction} className="grid gap-3 p-4 sm:grid-cols-2 sm:items-start">
          <FormField label="系列名称 *" htmlFor="nf-name" error={state && !state.ok ? state.fieldErrors?.name : undefined}>
            <input
              id="nf-name"
              name="name"
              required
              maxLength={255}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
              placeholder="如 命运石之门"
            />
          </FormField>
          <FormField
            label="slug（留空自动生成）"
            htmlFor="nf-slug"
            hint={suggested ? `建议：${suggested}` : "小写字母 / 数字 / 连字符"}
            error={state && !state.ok ? state.fieldErrors?.slug : undefined}
          >
            <input id="nf-slug" name="slug" maxLength={191} className={inputCls} placeholder={suggested || "steins-gate"} />
          </FormField>
          <FormField label="系列简介（可选）" htmlFor="nf-desc" className="sm:col-span-2">
            <textarea id="nf-desc" name="description" rows={3} className={textareaCls} />
          </FormField>
          <div className="sm:col-span-2">
            {state && !state.ok && <p className="mb-2 text-sm text-hue-red">{state.message}</p>}
            <SubmitBtn />
          </div>
        </form>
      )}
    </section>
  );
}
