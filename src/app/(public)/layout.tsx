import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AnnouncementBar, type AnnouncementBarData } from "@/components/announcement-bar";
import { getLatestAnnouncements } from "@/lib/queries/public";

export default async function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const latest = await getLatestAnnouncements(1);
  const banner: AnnouncementBarData | null = latest[0]
    ? { id: latest[0].id.toString(), slug: latest[0].slug, title: latest[0].title }
    : null;

  return (
    <>
      <SiteHeader />
      {/* 顶栏固定 54px：下方依次为全站公告横条（有公告时占位）与正文 */}
      <div className="pt-[54px]">
        <AnnouncementBar announcement={banner} />
        <main>{children}</main>
      </div>
      <SiteFooter />
    </>
  );
}
