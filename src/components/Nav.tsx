"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarIcon, HomeIcon, LensIcon } from "@/components/icons";

const ITEMS = [
  { href: "/", label: "首页", icon: HomeIcon, exact: true },
  { href: "/schedule", label: "排期", icon: CalendarIcon, exact: false },
];

/** 导航列表：pathname 为 null 时（预渲染 fallback）全部视为未激活 */
function NavList({ pathname, layout }: { pathname: string | null; layout: "side" | "tab" }) {
  if (layout === "side") {
    return (
      <nav className="flex flex-col gap-1">
        {ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const active = pathname != null && (exact ? pathname === href : pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-lg transition-colors ${
                active
                  ? "font-bold text-sky-600"
                  : "font-normal text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <Icon className="h-6 w-6 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }
  return (
    <div className="flex h-14">
      {ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = pathname != null && (exact ? pathname === href : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${
              active ? "font-bold text-sky-600" : "text-neutral-500"
            }`}
          >
            <Icon className="h-6 w-6" />
            {label}
          </Link>
        );
      })}
    </div>
  );
}

export function SideNav() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col px-3 py-4 lg:flex">
      <Link
        href="/"
        className="mb-4 flex items-center gap-2 px-3 py-2 text-2xl font-extrabold tracking-tight text-sky-600"
      >
        <LensIcon className="h-7 w-7" />
        DimLens
      </Link>
      <NavList pathname={pathname} layout="side" />
      <p className="mt-auto px-4 text-xs text-neutral-400">
        自建数据 · 数据来源{" "}
        <a
          href="https://bgm.tv"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-neutral-600"
        >
          Bangumi
        </a>
      </p>
    </aside>
  );
}

export function SideNavFallback() {
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col px-3 py-4 lg:flex">
      <Link
        href="/"
        className="mb-4 flex items-center gap-2 px-3 py-2 text-2xl font-extrabold tracking-tight text-sky-600"
      >
        <LensIcon className="h-7 w-7" />
        DimLens
      </Link>
      <NavList pathname={null} layout="side" />
    </aside>
  );
}

export function BottomTabs() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <NavList pathname={pathname} layout="tab" />
    </nav>
  );
}

export function BottomTabsFallback() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <NavList pathname={null} layout="tab" />
    </nav>
  );
}
