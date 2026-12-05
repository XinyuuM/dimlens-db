"use client";

// 新增 UP 主表单（§8.9）：mid 数字校验 + 备注名
import { useActionState } from "react";
import { addUploaderAction } from "./actions";
import { btnPrimary, inputCls } from "@/components/admin-ui";

export function UploaderForm() {
  const [state, formAction, pending] = useActionState(addUploaderAction, null);

  return (
    <form action={formAction} className="flex flex-wrap items-start gap-3 pb-5">
      <div className="w-40">
        <label htmlFor="up-mid" className="mb-1 block text-xs font-medium text-text-secondary">B 站 mid *</label>
        <input
          id="up-mid"
          name="mid"
          inputMode="numeric"
          pattern="\d{1,20}"
          required
          placeholder="纯数字 mid"
          className={`${inputCls} font-mono`}
        />
        {state && !state.ok && state.fieldErrors?.mid && <p className="mt-1 text-xs text-hue-red">{state.fieldErrors.mid}</p>}
      </div>
      <div className="min-w-48 flex-1 max-w-72">
        <label htmlFor="up-name" className="mb-1 block text-xs font-medium text-text-secondary">备注名</label>
        <input id="up-name" name="name" maxLength={128} placeholder="UP 主显示名（可空）" className={inputCls} />
      </div>
      <div className="pt-[22px]">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "添加中…" : "添加"}
        </button>
      </div>
      {state && !state.ok && !state.fieldErrors?.mid && <p className="w-full text-sm text-hue-red">{state.message}</p>}
    </form>
  );
}
