import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getPublishedAnnouncement } from "@/lib/queries/public";
import { renderMarkdown } from "@/lib/markdown";
import { formatDateCn } from "@/lib/format";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const rows = await prisma.announcement.findMany({
    where: { status: "published" },
    select: { slug: true },
    take: 200,
  });
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getPublishedAnnouncement(slug);
  if (!a) return {};
  return {
    title: a.title,
    description: a.contentMd.slice(0, 150),
    alternates: { canonical: `/announcements/${slug}` },
  };
}

export default async function AnnouncementPage({ params }: Props) {
  const { slug } = await params;
  const a = await getPublishedAnnouncement(slug);
  if (!a) notFound();

  const html = await renderMarkdown(a.contentMd);

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <Link
        href="/announcements"
        className="text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
      >
        ← 公告
      </Link>

      <header className="mt-4 border-b border-hairline pb-6">
        <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2.25rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          {a.title}
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">
          {a.publishedAt ? formatDateCn(a.publishedAt) : ""}
        </p>
      </header>

      <article
        className="md-body mt-8"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
