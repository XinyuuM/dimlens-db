"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CloseIcon } from "./icons";

export type AnnouncementBarData = {
  id: string;
  slug: string;
  title: string;
};

const DISMISS_KEY = "dimlens:notice-dismissed";

/** 全站公告横条：顶栏下方细条，展示最新一条已发布公告；
 *  关闭后按公告 id 记忆在 localStorage，新公告（新 id）出现时自动重新展示 */
export function AnnouncementBar({ announcement }: { announcement: AnnouncementBarData | null }) {
  const [visible, setVisible] = useState(Boolean(announcement));

  useEffect(() => {
    if (!announcement) return;
    try {
      if (localStorage.getItem(DISMISS_KEY) === announcement.id) setVisible(false);
    } catch {
      // 隐私模式等 localStorage 不可用：横条保持展示
    }
  }, [announcement]);

  if (!announcement || !visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, announcement.id);
    } catch {}
  };

  return (
    <div
      role="region"
      aria-label="站点公告"
      className="border-b border-hairline bg-primary-2 max-md:bg-[color-mix(in_oklab,var(--oai-background)_88%,var(--oai-primary)_12%)]"
    >
      <div className="container-gutter flex h-9 items-center gap-3">
        <span className="shrink-0 rounded-full bg-primary-4 px-2 py-0.5 text-xs text-text-secondary">
          公告
        </span>
        <Link
          href={`/announcements/${announcement.slug}`}
          className="min-w-0 flex-1 truncate text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
        >
          {announcement.title}
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭公告横条"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          <CloseIcon width={14} height={14} />
        </button>
      </div>
    </div>
  );
}
