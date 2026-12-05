import Link from "next/link";
import type { ReactNode } from "react";

/** 胶囊徽标 */
export function Badge({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "danger";
}) {
  const tones = {
    default: "bg-primary-4 text-text-secondary",
    accent: "bg-primary-100 text-secondary-100",
    danger:
      "bg-[color-mix(in_oklab,var(--oai-hue-red)_12%,transparent)] text-[var(--oai-hue-red)]",
  };
  return (
    <span
      className={`inline-flex h-5.5 items-center rounded-full px-2 text-xs whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** 评分胶囊（无评分返回 null） */
export function ScoreChip({ score }: { score: string | number | null | undefined }) {
  if (score == null) return null;
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-primary-100 px-1.5 py-0.5 text-xs font-medium text-secondary-100">
      <StarGlyph /> {n.toFixed(1)}
    </span>
  );
}

function StarGlyph() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="m12 3 2.65 5.37 5.93.86-4.29 4.18 1.01 5.9L12 16.45l-5.3 2.86 1.01-5.9-4.29-4.18 5.93-.86Z" />
    </svg>
  );
}

/** 统一空态 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-hairline bg-surface py-14 text-center">
      <p className="text-[17px] text-text-secondary">{title}</p>
      {hint && <p className="max-w-90 text-sm text-text-tertiary">{hint}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-1 rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** 页面标题区 */
export function PageHeader({
  title,
  caption,
  children,
}: {
  title: ReactNode;
  caption?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
          {title}
        </h1>
        {caption && <p className="mt-2 text-sm text-text-tertiary">{caption}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

/** 区块小标题 */
export function SectionTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-[19px] font-medium tracking-[-0.015em] text-text-emphasis">
        {children}
      </h2>
      {action}
    </div>
  );
}
