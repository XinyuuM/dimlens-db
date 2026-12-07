"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { logoutAction } from "./actions";

const NAV = [
  { href: "/admin", label: "总览", exact: true },
  { href: "/admin/import", label: "导入" },
  { href: "/admin/subjects", label: "条目管理" },
  { href: "/admin/franchises", label: "系列管理" },
  { href: "/admin/pv", label: "PV 管理" },
  { href: "/admin/uploaders", label: "UP 主管理" },
  { href: "/admin/sync", label: "同步任务" },
  { href: "/admin/research", label: "研究博文" },
  { href: "/admin/blog", label: "博文管理" },
  { href: "/admin/announcements", label: "公告管理" },
];

/** 后台侧栏：桌面端固定左侧 240px，窄屏转为顶部横向滚动导航 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const isActive = (item: (typeof NAV)[number]) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  return (
    <div className="min-h-dvh lg:flex">
      {/* 侧栏（桌面） */}
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-60 flex-col border-e border-hairline bg-surface-secondary lg:flex">
        <div className="flex h-14 items-center gap-2 border-b border-hairline px-5">
          <Image src="/logo.svg" alt="" width={22} height={22} />
          <span className="text-[15px] font-medium tracking-tight text-text-emphasis">
            DimLens黑板报
          </span>
          <span className="ms-auto rounded-full bg-primary-4 px-2 py-0.5 text-xs text-text-tertiary">
            后台
          </span>
        </div>
        <nav className="flex-1 overflow-y-auto p-3">
          <ul className="space-y-0.5">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item) ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2 text-sm transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none ${
                    isActive(item)
                      ? "bg-primary-4 font-medium text-text-emphasis"
                      : "text-text-secondary"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-hairline p-3">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-sm text-text-tertiary">管理员</span>
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(() => logoutAction())}
              className="text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
            >
              {pending ? "登出中…" : "登出"}
            </button>
          </div>
        </div>
      </aside>

      {/* 顶部横滚导航（窄屏） */}
      <div className="sticky top-0 z-40 border-b border-hairline bg-surface-secondary lg:hidden">
        <div className="flex h-12 items-center gap-2 px-4">
          <Image src="/logo.svg" alt="" width={20} height={20} />
          <span className="text-sm font-medium text-text-emphasis">后台</span>
        </div>
        <nav className="overflow-x-auto px-2 pb-2">
          <ul className="flex gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item) ? "page" : undefined}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${
                    isActive(item)
                      ? "bg-primary-4 font-medium text-text-emphasis"
                      : "text-text-secondary"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="ms-auto">
              <button
                type="button"
                disabled={pending}
                onClick={() => startTransition(() => logoutAction())}
                className="whitespace-nowrap px-3 py-1.5 text-sm text-text-tertiary"
              >
                登出
              </button>
            </li>
          </ul>
        </nav>
      </div>

      {/* 主内容 */}
      <div className="min-w-0 flex-1 lg:ps-60">
        <main className="mx-auto w-full max-w-272 px-5 py-8">{children}</main>
      </div>
    </div>
  );
}
