import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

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

/** 最小根布局：仅 html/body + 字体；页面骨架由 (public) / (admin) 路由组各自的 layout 提供 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
