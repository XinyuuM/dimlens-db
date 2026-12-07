import Link from "next/link";
import type { Metadata } from "next";
import { CoverImage } from "@/components/cover-image";
import {
  getFeaturedResearchPost,
  getLatestAnnouncements,
  getLatestBlogPosts,
  getLatestResearchPosts,
  getTodaySubjects,
} from "@/lib/queries/public";
import { extractPlainText } from "@/lib/markdown";
import { TodayCard } from "@/components/today-card";
import { EmptyState } from "@/components/ui";
import { formatDateCn, quarterToSlug } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = {
  // absolute：不加模板后缀，标签页仅显示品牌名
  title: { absolute: "DimLens黑板报" },
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const [{ season, isFallback, subjects }, notices, posts, blogList, featured] = await Promise.all([
    getTodaySubjects(),
    getLatestAnnouncements(3),
    getLatestResearchPosts(4),
    getLatestBlogPosts(4),
    getFeaturedResearchPost(),
  ]);
  // 阅读时长：中文约 400 字/分钟，至少 1 分钟
  const readMinutes = featured ? Math.max(1, Math.round(extractPlainText(featured.contentMd, Infinity).length / 400)) : 0;
  const bjDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(new Date());
  const seasonHref = `/schedule/${season.year}/${quarterToSlug(season.quarter)}`;

  return (
    <div className="container-gutter py-10 max-md:py-6">
      {/* 顶部大 banner（OpenAI 官网 featured 卡样式）：16:9 媒体区 + text-h2 大标题 + meta 行，整卡可点 */}
      {featured && (
        <section aria-label="精选文章" className="mb-12">
          <Link href={`/research/${featured.slug}`} className="group block w-full">
            <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-primary-12">
              {featured.coverUrl ? (
                <CoverImage
                  src={featured.coverUrl}
                  alt={featured.title}
                  sizes="100vw"
                  priority
                  className="transition-transform duration-medium ease-curve-c group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              ) : (
                <span
                  aria-hidden
                  className="text-[clamp(6rem,14vw,11rem)] leading-none font-medium text-primary-60 transition-transform duration-medium ease-curve-c select-none group-hover:scale-[1.03] motion-reduce:transition-none"
                >
                  研
                </span>
              )}
            </div>
            <div className="pt-4">
              <div className="mb-4 text-h2 text-text-emphasis">{featured.title}</div>
              <p className="flex flex-wrap gap-x-3 gap-y-2 text-meta">
                <span className="text-text-emphasis">研究</span>
                <time className="text-nowrap text-primary-60">{formatDateCn(featured.publishedAt)}</time>
                <span className="text-nowrap text-primary-60">约 {readMinutes} 分钟阅读</span>
              </p>
            </div>
          </Link>
        </section>
      )}

      <div className="mb-6">
        <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          今日放送
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">{bjDate} · 按北京时间排序</p>
      </div>

      {isFallback && (
        <div className="mb-6 rounded-md bg-primary-2 px-4 py-3 text-sm text-text-secondary">
          当前季度暂无数据，以下为 {season.year} 年第 {season.quarter} 季的放送信息。
        </div>
      )}

      {subjects.length === 0 ? (
        <EmptyState
          title="今天没有检索到放送条目"
          hint="也许今天恰好没有更新，或数据仍在整理中。"
          action={{ href: seasonHref, label: `查看 ${season.year} 第 ${season.quarter} 季排期` }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {subjects.map((s, i) => (
              <TodayCard key={s.id} subject={s} priority={i < 4} />
            ))}
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <p className="text-sm text-text-tertiary">
              共 {subjects.length} 部今日更新 · 时间为北京时间
            </p>
            <Link
              href={seasonHref}
              className="rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
            >
              查看完整周历 →
            </Link>
          </div>
        </>
      )}

      {posts.length > 0 && (
        <section aria-label="最新研究" className="mt-12">
          {/* 区头：OpenAI 式 text-h4 标题 + 胶囊「查看更多」文字链 */}
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-h4 text-text-emphasis">研究</h2>
            <Link
              href="/research"
              className="inline-flex min-h-8 items-center rounded-[2.5rem] px-3 text-nowrap text-cta text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
            >
              查看更多
            </Link>
          </div>
          {/* 最新动态行样式：双列网格，行 = 1:1 占位方块 + 标题/元信息，整行可点 */}
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {posts.map((p) => (
              <li key={p.id} className="group relative">
                <Link
                  href={`/research/${p.slug}`}
                  className="flex w-full items-center overflow-hidden rounded-md"
                >
                  <div className="relative aspect-square shrink-0 flex-[0_0_7.5rem] overflow-hidden rounded-md bg-primary-12 transition-transform duration-medium ease-curve-c group-hover:scale-[1.04] motion-reduce:transition-none md:flex-[0_0_10rem]">
                    {p.coverUrl ? (
                      <CoverImage
                        src={p.coverUrl}
                        alt={p.title}
                        sizes="(max-width: 768px) 120px, 160px"
                        className="transition-transform duration-medium ease-curve-c group-hover:scale-[1.04] motion-reduce:transition-none"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="absolute inset-0 flex items-center justify-center text-h4 text-primary-100"
                      >
                        研
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-auto ps-5 md:ps-6">
                    <h3 className="mb-4 line-clamp-2 text-h5 text-text-emphasis">{p.title}</h3>
                    <p className="flex flex-wrap gap-x-3 gap-y-2 text-meta">
                      <span className="text-text-emphasis">研究</span>
                      <time className="text-nowrap text-primary-60">{formatDateCn(p.publishedAt)}</time>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {blogList.length > 0 && (
        <section aria-label="最新博文" className="mt-12">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-h4 text-text-emphasis">博文</h2>
            <Link
              href="/blog"
              className="inline-flex min-h-8 items-center rounded-[2.5rem] px-3 text-nowrap text-cta text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
            >
              查看更多
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {blogList.map((p) => (
              <li key={p.id} className="group relative">
                <Link
                  href={`/blog/${p.slug}`}
                  className="flex w-full items-center overflow-hidden rounded-md"
                >
                  <div className="relative aspect-square shrink-0 flex-[0_0_7.5rem] overflow-hidden rounded-md bg-primary-12 transition-transform duration-medium ease-curve-c group-hover:scale-[1.04] motion-reduce:transition-none md:flex-[0_0_10rem]">
                    {p.coverUrl ? (
                      <CoverImage
                        src={p.coverUrl}
                        alt={p.title}
                        sizes="(max-width: 768px) 120px, 160px"
                        className="transition-transform duration-medium ease-curve-c group-hover:scale-[1.04] motion-reduce:transition-none"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="absolute inset-0 flex items-center justify-center text-h4 text-primary-100"
                      >
                        文
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-auto ps-5 md:ps-6">
                    <h3 className="mb-4 line-clamp-2 text-h5 text-text-emphasis">{p.title}</h3>
                    <p className="flex flex-wrap gap-x-3 gap-y-2 text-meta">
                      <span className="text-text-emphasis">博文</span>
                      <time className="text-nowrap text-primary-60">{formatDateCn(p.publishedAt)}</time>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notices.length > 0 && (
        <section aria-label="最新公告" className="mt-12">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-h4 text-text-emphasis">公告</h2>
            <Link
              href="/announcements"
              className="inline-flex min-h-8 items-center rounded-[2.5rem] px-3 text-nowrap text-cta text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
            >
              查看更多
            </Link>
          </div>
          <ul className="mt-4 flex flex-col">
            {notices.map((a) => (
              <li key={a.id} className="border-b border-hairline py-3 first:pt-0 last:border-b-0">
                <Link
                  href={`/announcements/${a.slug}`}
                  className="group flex items-baseline gap-3"
                >
                  <span className="shrink-0 text-xs text-text-tertiary">
                    {formatDateCn(a.publishedAt)}
                  </span>
                  <span className="min-w-0 truncate text-sm text-text-secondary transition-colors duration-short ease-curve-a group-hover:text-text-emphasis motion-reduce:transition-none">
                    {a.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
