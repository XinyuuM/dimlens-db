import { Suspense } from "react";
import { SideNav, SideNavFallback, BottomTabs, BottomTabsFallback } from "@/components/Nav";
import { RightSidebar, SidebarFallback } from "@/components/RightSidebar";
import { LensIcon } from "@/components/icons";

/** 公开页骨架（类 Twitter 三栏）：左导航（lg+）/ 中内容流 / 右辅助栏（xl+）；移动端顶部栏 + 底部 Tab */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-neutral-200 bg-white/85 px-4 backdrop-blur lg:hidden">
        <LensIcon className="h-6 w-6 text-sky-600" />
        <span className="text-lg font-extrabold tracking-tight text-sky-600">
          DimLens
        </span>
      </header>
      <div className="mx-auto flex w-full max-w-7xl justify-center">
        <Suspense fallback={<SideNavFallback />}>
          <SideNav />
        </Suspense>
        <main className="min-h-screen w-full min-w-0 max-w-[680px] flex-1 border-x border-neutral-200 pb-20 lg:pb-0">
          {children}
        </main>
        <Suspense fallback={<SidebarFallback />}>
          <RightSidebar />
        </Suspense>
      </div>
      <Suspense fallback={<BottomTabsFallback />}>
        <BottomTabs />
      </Suspense>
    </>
  );
}
