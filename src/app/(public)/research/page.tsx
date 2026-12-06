import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedResearchPosts } from "@/lib/queries/public";
import { EmptyState } from "@/components/ui";
import { extractPlainText } from "@/lib/markdown";
import { formatDateCn } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "研究",
  alternates: { canonical: "/research" },
};

export default async function ResearchPage() {
  const list = await getPublishedResearchPosts();

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
        研究
      </h1>

      {list.length === 0 ? (
        <div className="mt-12">
          <EmptyState title="暂无文章" hint="数据研究与方法论文章会在这里发布。" />
        </div>
      ) : (
        <ul className="mt-8 flex flex-col">
          {list.map((p) => (
            <li key={p.id} className="border-b border-hairline py-6 first:pt-0 last:border-b-0">
              <p className="text-xs text-text-tertiary">
                {p.publishedAt ? formatDateCn(p.publishedAt) : ""}
              </p>
              <h2 className="mt-1.5 text-lg font-medium leading-snug">
                <Link
                  href={`/research/${p.slug}`}
                  className="text-text-emphasis transition-colors duration-short ease-curve-a hover:text-text-secondary motion-reduce:transition-none"
                >
                  {p.title}
                </Link>
              </h2>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-text-secondary">
                {extractPlainText(p.contentMd)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
