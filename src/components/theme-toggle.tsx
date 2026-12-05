"use client";

import { MoonIcon, SunIcon } from "./icons";

/**
 * 明暗主题切换：无状态实现——图标显隐由 .dark 祖先的 dark: 变体控制，
 * 点击直接操作 documentElement，避免 effect 内 setState 与 hydration 抖动。
 */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const next = !root.classList.contains("dark");
    root.classList.toggle("dark", next);
    try {
      localStorage.setItem("dl-theme", next ? "dark" : "light");
    } catch {
      /* localStorage 不可用时仅当前页生效 */
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="切换明暗主题"
      className={`inline-flex size-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none ${className ?? ""}`}
    >
      {/* 亮色态显示月亮（点击进入暗色）；暗色态显示太阳 */}
      <MoonIcon width={18} height={18} className="dark:hidden" />
      <SunIcon width={18} height={18} className="hidden dark:block" />
    </button>
  );
}
