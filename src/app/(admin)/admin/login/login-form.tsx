"use client";

import Image from "next/image";
import { useActionState } from "react";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  return (
    <div className="w-full max-w-100">
      <div className="mb-8 flex flex-col items-center gap-3">
        <Image src="/logo.svg" alt="" width={44} height={44} />
        <div className="text-center">
          <h1 className="text-[21px] font-medium tracking-tight text-text-emphasis">
            DMRing 动漫羚 管理后台
          </h1>
          <p className="mt-1 text-sm text-text-tertiary">仅站点管理员可访问</p>
        </div>
      </div>

      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <input
          type="password"
          name="password"
          placeholder="管理员口令"
          autoComplete="current-password"
          autoFocus
          required
          className="h-11 w-full rounded-lg border border-hairline bg-surface px-3.5 text-[16px] text-text-emphasis placeholder:text-text-tertiary transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
        />
        {state.error && (
          <p role="alert" className="text-sm text-[var(--oai-hue-red)]">
            {state.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-full bg-[var(--oai-bg-primary-solid)] text-[15px] font-medium text-secondary-100 transition-[background-color,opacity] duration-short ease-curve-a hover:bg-[var(--oai-bg-primary-solid-hover)] disabled:opacity-60 motion-reduce:transition-none"
        >
          {pending ? "验证中…" : "登录"}
        </button>
      </form>
    </div>
  );
}
