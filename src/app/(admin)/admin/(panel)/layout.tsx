import { Suspense } from "react";
import type { Metadata } from "next";
import { LensIcon } from "@/components/icons";
import AdminNav from "./admin-nav";
import { logoutAction } from "../actions";

export const metadata: Metadata = {
  title: {
    default: "后台",
    template: "%s · DimLens 后台",
  },
  robots: { index: false, follow: false },
};

/** 后台面板骨架：顶部工具条 + 内容区；登录页（/admin/login）不在本组内 */
export default function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <div className="flex items-center gap-2">
            <LensIcon className="h-6 w-6 text-sky-600" />
            <span className="text-base font-extrabold tracking-tight text-neutral-900">
              DimLens 后台
            </span>
          </div>
          {/* usePathname 依赖运行时 URL，预渲染期间先流式跳过（cacheComponents 要求） */}
          <Suspense fallback={<div className="h-8 w-40 animate-pulse rounded-full bg-neutral-100" />}>
            <AdminNav />
          </Suspense>
          <form action={logoutAction} className="ml-auto">
            <button
              type="submit"
              className="rounded-full border border-neutral-300 px-3 py-1.5 text-sm text-neutral-600 transition-colors hover:bg-neutral-100"
            >
              退出登录
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
