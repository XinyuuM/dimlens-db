import { beijingNow, quarterToSlug } from "@/lib/format";
import { listSeasonOptions, searchSubjects } from "@/lib/queries/public";
import { SearchInput } from "@/components/search-input";
import { SearchFilters } from "@/components/search-filters";
import { SubjectCard } from "@/components/subject-card";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "搜索",
  robots: { index: false, follow: true },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function str(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" ? v : undefined;
}

const SORTS = ["relevance", "score", "date"] as const;
type Sort = (typeof SORTS)[number];

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (str(sp.q) ?? "").trim().slice(0, 64);
  const medium = str(sp.medium);
  const quarter = str(sp.quarter);
  const rawSort = str(sp.sort);
  const sort = (SORTS.includes(rawSort as Sort) ? rawSort : "relevance") as Sort;
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const bj = beijingNow();
  const seasonHref = `/schedule/${bj.year}/${quarterToSlug(bj.quarter)}`;

  // 无关键词：搜索引导页
  if (!q) {
    return (
      <div className="container-gutter flex flex-col items-center py-24 max-md:py-16">
        <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2rem)] font-medium tracking-[-0.015em] text-text-emphasis">
          搜索番剧
        </h1>
        <p className="mt-2 text-sm text-text-tertiary">支持中文、日文原名与英文罗马字</p>
        <div className="mt-8 w-full max-w-[640px]">
          <SearchInput autoFocus placeholder="输入番名，例如「葬送的芙莉莲」…" />
        </div>
        <a
          href={seasonHref}
          className="mt-8 rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          浏览本季新番 →
        </a>
      </div>
    );
  }

  const result = await searchSubjects({ q, medium, quarter, sort, page });
  const seasons = await listSeasonOptions();

  // 分页链接：保留全部筛选 query
  const searchHref = (p: number) => {
    const params = new URLSearchParams();
    params.set("q", q);
    if (medium) params.set("medium", medium);
    if (quarter) params.set("quarter", quarter);
    if (sort !== "relevance") params.set("sort", sort);
    if (p > 1) params.set("page", String(p));
    return `/search?${params.toString()}`;
  };

  return (
    <div className="container-gutter py-10 max-md:py-6">
      <div className="mx-auto max-w-[640px]">
        <SearchInput defaultValue={q} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-tertiary" role="status">
          「{q}」共 {result.total} 条结果
        </p>
        <SearchFilters medium={medium} quarter={quarter} sort={sort} seasons={seasons} />
      </div>

      {result.rows.length === 0 ? (
        <div className="mt-12">
          <EmptyState
            title="没有找到相关条目"
            hint="试试更短的关键词，或换用原名 / 罗马字。"
            action={{ href: seasonHref, label: "去逛本季新番" }}
          />
        </div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {result.rows.map((s, i) => (
              <SubjectCard
                key={s.id}
                subject={s}
                priority={i < 6}
                summaryLine={s.summary ?? undefined}
              />
            ))}
          </div>

          <div className="mt-10">
            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              buildHref={searchHref}
            />
          </div>
        </>
      )}
    </div>
  );
}
