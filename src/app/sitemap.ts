import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/queries/public";
import { quarterToSlug } from "@/lib/format";

// sitemap 数据来自库，动态生成（每次请求轻查询）
export const dynamic = "force-dynamic";

function base(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const root = base();
  const { seasons, subjects, franchises, announcements, researchPosts, blogPosts } = await getSitemapEntries();

  return [
    { url: `${root}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${root}/stats`, changeFrequency: "weekly", priority: 0.6 },
    ...seasons.map((s) => ({
      url: `${root}/schedule/${s.year}/${quarterToSlug(s.quarter)}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...announcements.map((a) => ({
      url: `${root}/announcements/${a.slug}`,
      lastModified: a.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...researchPosts.map((p) => ({
      url: `${root}/research/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...blogPosts.map((p) => ({
      url: `${root}/blog/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...franchises.map((f) => ({
      url: `${root}/series/${f.slug}`,
      lastModified: f.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...subjects.map((s) => ({
      url: `${root}/anime/${s.slug}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
