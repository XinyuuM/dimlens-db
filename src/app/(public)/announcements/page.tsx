import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedAnnouncements } from "@/lib/queries/public";
import { EmptyState } from "@/components/ui";
import { extractPlainText } from "@/lib/markdown";
import { formatDateCn } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "公告",
  alternates: { canonical: "/announcements" },
};

export default async function AnnouncementsPage() {
  const list = await getPublishedAnnouncements();

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
        公告
      </h1>

      {list.length === 0 ? (
        <div className="mt-12">
          <EmptyState title="暂无公告" hint="站点公告会在这里发布。" />
        </div>
      ) : (
        <ul className="mt-8 flex flex-col">
          {list.map((a) => (
            <li key={a.id} className="border-b border-hairline py-6 first:pt-0 last:border-b-0">
              <p className="text-xs text-text-tertiary">
                {a.publishedAt ? formatDateCn(a.publishedAt) : ""}
              </p>
              <h2 className="mt-1.5 text-lg font-medium leading-snug">
                <Link
                  href={`/announcements/${a.slug}`}
                  className="text-text-emphasis transition-colors duration-short ease-curve-a hover:text-text-secondary motion-reduce:transition-none"
                >
                  {a.title}
                </Link>
              </h2>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-text-secondary">
                {extractPlainText(a.contentMd)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
