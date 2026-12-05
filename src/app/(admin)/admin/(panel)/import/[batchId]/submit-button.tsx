"use client";

import { useFormStatus } from "react-dom";

export default function SubmitButton({
  children,
  className,
  confirmText,
  pendingLabel,
}: {
  children: React.ReactNode;
  className?: string;
  confirmText?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      className={className}
    >
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
