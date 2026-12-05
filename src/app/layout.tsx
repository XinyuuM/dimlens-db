import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SideNav, SideNavFallback, BottomTabs, BottomTabsFallback } from "@/components/Nav";
import { RightSidebar, SidebarFallback } from "@/components/RightSidebar";
import { LensIcon } from "@/components/icons";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "DimLens · 番剧数据库与放送排期",
    template: "%s · DimLens",
  },
  description: "自建数据的番剧资料库：季度排期、每日放送、评分与 PV 聚合。",
};

/** 类 Twitter 三栏骨架：左导航（lg+）/ 中内容流 / 右辅助栏（xl+）；移动端顶部栏 + 底部 Tab */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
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
      </body>
    </html>
  );
}
