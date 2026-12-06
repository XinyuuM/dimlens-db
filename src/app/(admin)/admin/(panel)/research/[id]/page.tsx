// 研究博文编辑页（§8.13）：/admin/research/new 与 /admin/research/[id] 共用
import { notFound } from "next/navigation";
import { getResearchPostAdmin } from "@/lib/queries/admin";
import { ResearchEditor } from "../research-editor";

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

export default async function ResearchPostAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (id === "new") {
    return (
      <>
        <h1 className="pb-5 text-h2 font-medium tracking-tight text-text-emphasis">新建文章</h1>
        <ResearchEditor postId="" title="" slug="" coverUrl={null} contentMd="" status="draft" publishedAt={null} />
      </>
    );
  }

  if (!/^\d+$/.test(id)) notFound();
  const post = await getResearchPostAdmin(BigInt(id));
  if (!post) notFound();

  return (
    <>
      <h1 className="pb-5 text-h2 font-medium tracking-tight text-text-emphasis">编辑文章</h1>
      <ResearchEditor
        postId={post.id.toString()}
        title={post.title}
        slug={post.slug}
        coverUrl={post.coverUrl}
        contentMd={post.contentMd}
        status={post.status}
        publishedAt={fmt(post.publishedAt)}
      />
    </>
  );
}
