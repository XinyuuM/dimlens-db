import Link from "next/link";

/** 分页：保留全部现有 query 参数 */
export function Pagination({
  page,
  totalPages,
  buildHref,
}: {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  // 页码窗口：当前页 ±2，首尾始终可见
  const pages: Array<number | "…"> = [];
  const push = (p: number | "…") => pages.push(p);
  const windowStart = Math.max(2, page - 2);
  const windowEnd = Math.min(totalPages - 1, page + 2);

  push(1);
  if (windowStart > 2) push("…");
  for (let p = windowStart; p <= windowEnd; p++) push(p);
  if (windowEnd < totalPages - 1) push("…");
  if (totalPages > 1) push(totalPages);

  return (
    <nav aria-label="分页" className="mt-10 flex items-center justify-center gap-1.5">
      {page > 1 && (
        <Link
          href={buildHref(page - 1)}
          className="h-9 rounded-full border border-hairline px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          上一页
        </Link>
      )}
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`ellipsis-${i}`} className="px-1.5 text-sm text-text-tertiary">
            …
          </span>
        ) : p === page ? (
          <span
            key={p}
            aria-current="page"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-medium text-secondary-100"
          >
            {p}
          </span>
        ) : (
          <Link
            key={p}
            href={buildHref(p)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages && (
        <Link
          href={buildHref(page + 1)}
          className="h-9 rounded-full border border-hairline px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          下一页
        </Link>
      )}
    </nav>
  );
}
