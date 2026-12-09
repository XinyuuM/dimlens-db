"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CloseIcon, MenuIcon } from "./icons";
import { SearchInput } from "./search-input";
import { ThemeToggle } from "./theme-toggle";

type NavItem = { href: string; label: string; external?: boolean };

const NAV: NavItem[] = [
  { href: "/schedule", label: "排期" },
  { href: "/research", label: "研究" },
  { href: "/blog", label: "博文" },
  { href: "https://cisr.dimlens.com/", label: "期刊", external: true },
];

/** 公开区顶栏：固定 54px + 毛玻璃 + 底部发丝线；≥1020px 横排导航 + 搜索胶囊，窄屏收纳进抽屉 */
export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-[54px] border-b border-hairline bg-[color-mix(in_oklab,var(--oai-background)_86%,transparent)] backdrop-blur-[24px] backdrop-saturate-180 max-md:backdrop-blur-[20px]">
      <div className="container-gutter flex h-full items-center gap-6">
        {/* 标识 */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-sm"
          aria-label="DimLens黑板报 首页"
        >
          <Image src="/logo.svg" alt="" width={22} height={22} priority />
          <span className="text-[15px] font-medium tracking-tight text-text-emphasis">
            DimLens黑板报
          </span>
        </Link>

        {/* 桌面导航（≥1020px） */}
        <nav className="ms-2 hidden min-[1020px]:flex min-[1020px]:items-center min-[1020px]:gap-1">
          {NAV.map((item) =>
            item.external ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full px-3 py-1.5 text-[15px] transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none text-text-secondary"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-[15px] transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none ${
                  isActive(item.href)
                    ? "bg-primary-4 text-text-emphasis"
                    : "text-text-secondary"
                }`}
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="ms-auto flex items-center gap-2">
          {/* 桌面搜索胶囊：外层容器控制聚焦展开 240→480px */}
          <div className="hidden w-60 min-[1020px]:block min-[1020px]:transition-[width] min-[1020px]:duration-medium min-[1020px]:ease-primary min-[1020px]:motion-reduce:transition-none min-[1020px]:focus-within:w-120">
            <SearchInput placeholder="搜索番剧…" />
          </div>

          <ThemeToggle />

          {/* 移动端菜单按钮 */}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
            className="inline-flex size-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis min-[1020px]:hidden motion-reduce:transition-none"
          >
            {menuOpen ? (
              <CloseIcon width={18} height={18} />
            ) : (
              <MenuIcon width={18} height={18} />
            )}
          </button>
        </div>
      </div>

      {/* 移动端抽屉：clip-path 自顶栏下方揭开；点击导航链接后收起 */}
      <div
        className="border-b border-hairline bg-[color-mix(in_oklab,var(--oai-background)_96%,transparent)] backdrop-blur-[24px] min-[1020px]:hidden"
        style={{
          clipPath: menuOpen ? "inset(0 0 0 0)" : "inset(0 0 100% 0)",
          transition: "clip-path var(--duration-medium) var(--ease-primary)",
          pointerEvents: menuOpen ? undefined : "none",
        }}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
        }}
      >
        <div className="container-gutter flex flex-col gap-1 py-4">
          <div className="pb-2">
            <SearchInput placeholder="搜索番剧…" />
          </div>
          {NAV.map((item) =>
            item.external ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg px-3 py-2.5 text-[17px] text-text-secondary"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-[17px] ${
                  isActive(item.href)
                    ? "bg-primary-4 text-text-emphasis"
                    : "text-text-secondary"
                }`}
              >
                {item.label}
              </Link>
            ),
          )}
        </div>
      </div>
    </header>
  );
}
