import type { Metadata } from "next";
import { Inter, Noto_Sans_SC } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoSansSc = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto-sc",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://hakufox.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "雪狐黑板报 – 番剧排期与资料库",
    template: "%s – 雪狐黑板报",
  },
  description:
    "Hakufox（雪狐）是一个 ACGN 文化研究小组。以动画、漫画、游戏为核心，用数据的严谨与评论的温度，记录这个时代的变迁。",
  openGraph: {
    siteName: "雪狐黑板报",
  },
};

// 主题初始化：localStorage 记忆 > prefers-color-scheme；内联在 head 避免闪动
const themeInitScript = `(function(){try{var t=localStorage.getItem("dl-theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;var c=document.documentElement.classList;d?c.add("dark"):c.remove("dark");}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="zh-CN"
      className={`${inter.variable} ${notoSansSc.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
