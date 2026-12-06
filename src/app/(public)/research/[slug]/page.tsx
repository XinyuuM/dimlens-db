import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getPublishedResearchPost } from "@/lib/queries/public";
import { renderMarkdown } from "@/lib/markdown";
import { formatDateCn } from "@/lib/format";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const rows = await prisma.researchPost.findMany({
    where: { status: "published" },
    select: { slug: true },
    take: 200,
  });
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPublishedResearchPost(slug);
  if (!p) return {};
  return {
    title: { absolute: `${p.title} – DMRing 动漫羚` }, // absolute：根 layout template 会再追加后缀
    description: p.contentMd.slice(0, 150),
    alternates: { canonical: `/research/${slug}` },
  };
}

export default async function ResearchPostPage({ params }: Props) {
  const { slug } = await params;
  const p = await getPublishedResearchPost(slug);
  if (!p) notFound();

  const html = await renderMarkdown(p.contentMd);

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <Link
        href="/research"
        className="text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
      >
        ← 研究
      </Link>

      <header className="mt-4 border-b border-hairline pb-6">
        <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2.25rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          {p.title}
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">
          {p.publishedAt ? formatDateCn(p.publishedAt) : ""}
        </p>
      </header>

      <article
        className="md-body mt-8"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
