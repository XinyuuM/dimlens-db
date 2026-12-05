"use client";

import { useId, useRef, useState } from "react";
import { btnDanger } from "./admin-ui";

/**
 * 危险操作按钮（回滚 / 删除 / 重置游标）：点击弹出确认浮层，确认后才提交所在表单。
 * 必须放在 <form> 内部使用。
 */
export function ConfirmSubmit({
  label,
  title,
  message,
  className,
  pending,
}: {
  label: string;
  title: string;
  message: string;
  className?: string;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  function confirm() {
    setOpen(false);
    const form = btnRef.current?.closest("form");
    if (form) form.requestSubmit();
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={pending}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={className ?? btnDanger}
      >
        {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#00000059] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            className="w-full max-w-sm rounded-lg border border-hairline bg-surface p-5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]"
          >
            <h3 id={id} className="font-medium text-text-emphasis">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">{message}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 items-center rounded-md border border-hairline px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-2 hover:text-text-emphasis motion-reduce:transition-none"
              >
                取消
              </button>
              <button type="button" onClick={confirm} className={btnDanger}>
                确认执行
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
