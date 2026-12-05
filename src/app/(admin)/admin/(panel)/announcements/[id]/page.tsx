// 公告编辑页（§8.10）：/admin/announcements/new 与 /admin/announcements/[id] 共用
import { notFound } from "next/navigation";
import { getAnnouncementAdmin } from "@/lib/queries/admin";
import { AnnouncementEditor } from "../announcement-editor";

function fmt(d: Date | null): string | null {
  if (!d) return null;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export default async function AnnouncementAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (id === "new") {
    return (
      <>
        <h1 className="pb-5 text-h2 font-medium tracking-tight text-text-emphasis">新建公告</h1>
        <AnnouncementEditor announcementId="" title="" slug="" contentMd="" status="draft" publishedAt={null} />
      </>
    );
  }

  if (!/^\d+$/.test(id)) notFound();
  const announcement = await getAnnouncementAdmin(BigInt(id));
  if (!announcement) notFound();

  return (
    <>
      <h1 className="pb-5 text-h2 font-medium tracking-tight text-text-emphasis">编辑公告</h1>
      <AnnouncementEditor
        announcementId={announcement.id.toString()}
        title={announcement.title}
        slug={announcement.slug}
        contentMd={announcement.contentMd}
        status={announcement.status}
        publishedAt={fmt(announcement.publishedAt)}
      />
    </>
  );
}
