"use client";

// UP 主启停按钮（§8.9）：按钮文字 = 点击后执行的动作（启用中的行显示「停用」），
// pending 期间禁用，防止快速双击 toggle 两次回到原状
import { useFormStatus } from "react-dom";
import { toggleUploaderAction } from "./actions";

export function UploaderToggle({ uploaderId, enabled }: { uploaderId: string; enabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <form action={toggleUploaderAction}>
      <input type="hidden" name="uploaderId" value={uploaderId} />
      <button
        type="submit"
        disabled={pending}
        title={enabled ? "停用后该 UP 的新投稿不再进入 PV 候选队列" : "启用后脚本才会抓取该 UP 的投稿"}
        className={`inline-flex h-6 items-center rounded-full px-2 text-xs transition-colors duration-short motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${
          enabled
            ? "border border-hairline text-text-tertiary hover:bg-primary-2"
            : "bg-primary-100 font-medium text-secondary-100"
        }`}
      >
        {pending ? "切换中…" : enabled ? "停用" : "启用"}
      </button>
    </form>
  );
}
