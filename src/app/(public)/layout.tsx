import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteHeader />
      {/* 顶栏固定 54px，正文补同等内边距 */}
      <main className="pt-[54px]">{children}</main>
      <SiteFooter />
    </>
  );
}
