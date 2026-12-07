// 后台组件配方（§5.4）：DataTable / StatusDot / FormField / 按钮配方 / 确认对话框 / Tabs
import Link from "next/link";
import type { ChangeEvent, ReactNode } from "react";

// ---- 状态点配色（§5.4 StatusDot）----

const DOT_COLOR: Record<string, string> = {
  pending: "bg-primary-60",
  created: "bg-primary-60",
  draft: "bg-primary-60",
  staged: "bg-[#3a843f] dark:bg-hue-lime",
  valid: "bg-[#3a843f] dark:bg-hue-lime",
  success: "bg-[#3a843f] dark:bg-hue-lime",
  confirmed: "bg-[#3a843f] dark:bg-hue-lime",
  invalid: "bg-hue-red",
  failed: "bg-hue-red",
  rejected: "bg-hue-red",
  hidden: "bg-hue-red",
  running: "bg-hue-blue",
  validating: "bg-hue-blue",
  reviewing: "bg-hue-blue",
  imported: "bg-primary-100 dark:bg-secondary-100",
  published: "bg-primary-100 dark:bg-secondary-100",
};

const DOT_TEXT: Record<string, string> = {
  pending: "text-text-secondary",
  created: "text-text-secondary",
  draft: "text-text-secondary",
  staged: "text-[#3a843f] dark:text-hue-lime",
  valid: "text-[#3a843f] dark:text-hue-lime",
  success: "text-[#3a843f] dark:text-hue-lime",
  confirmed: "text-[#3a843f] dark:text-hue-lime",
  invalid: "text-hue-red",
  failed: "text-hue-red",
  rejected: "text-hue-red",
  hidden: "text-hue-red",
  running: "text-hue-blue",
  validating: "text-hue-blue",
  reviewing: "text-hue-blue",
  imported: "text-text-emphasis",
  published: "text-text-emphasis",
};

const STATUS_LABEL: Record<string, string> = {
  created: "已创建",
  pending: "待处理",
  staged: "已暂存",
  validating: "校验中",
  reviewing: "复核中",
  imported: "已入库",
  failed: "失败",
  rolled_back: "已回滚",
  valid: "有效",
  invalid: "无效",
  skipped: "已忽略",
  candidate: "候选",
  confirmed: "已确认",
  rejected: "已拒绝",
  draft: "草稿",
  published: "已发布",
  hidden: "已下架",
  running: "运行中",
  success: "成功",
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

/** 6px 圆点 + 12px/500 文字（§5.4） */
export function StatusDot({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${DOT_TEXT[status] ?? "text-text-secondary"}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${DOT_COLOR[status] ?? "bg-primary-60"}`} aria-hidden />
      {label ?? statusLabel(status)}
    </span>
  );
}

// ---- DataTable（§5.4）----

const TH = "px-3 py-2 text-start text-xs font-medium text-text-secondary whitespace-nowrap";
const TD = "px-3 py-2 text-sm text-text-secondary align-middle";

/** 表格壳：表头 12px + 行 hover bg-primary-2 + 发丝分割线 + rounded-md */
export function AdminTable({
  head,
  children,
  className,
}: {
  head: ReactNode; // <tr> 内容
  children: ReactNode; // <tbody> 内的行
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto rounded-md border border-hairline ${className ?? ""}`}>
      <table className="w-full border-collapse">
        <thead className="border-b border-hairline bg-surface-secondary">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-hairline">{children}</tbody>
      </table>
    </div>
  );
}

export { TH, TD };

// ---- 按钮配方（§5.4，h-9）----

export const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary-100 px-3.5 text-sm font-medium text-secondary-100 transition-colors duration-short ease-curve-a hover:bg-[var(--oai-bg-primary-solid-hover)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

export const btnGhost =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface px-3.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-2 hover:text-text-emphasis disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

export const btnDanger =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface px-3.5 text-sm text-hue-red transition-colors duration-short ease-curve-a hover:bg-[color-mix(in_oklab,var(--oai-hue-red)_8%,transparent)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

// ---- FormField（§5.4）----

export const inputCls =
  "h-9 w-full rounded-md border border-hairline bg-surface px-3 text-base text-text-emphasis placeholder:text-text-tertiary transition-colors duration-short focus:border-primary-44 focus:outline-none motion-reduce:transition-none";

export const textareaCls =
  "w-full rounded-md border border-hairline bg-surface p-3 text-base leading-relaxed text-text-emphasis placeholder:text-text-tertiary transition-colors duration-short focus:border-primary-44 focus:outline-none motion-reduce:transition-none";

export const selectCls =
  "select-chevron h-9 rounded-md border border-hairline bg-surface px-2.5 pe-8 text-sm text-text-emphasis transition-colors duration-short focus:border-primary-44 focus:outline-none motion-reduce:transition-none";

/** label 12px/500 置顶 + 错误/辅助说明 */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-text-secondary">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-hue-red">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-text-secondary">{hint}</p>
      ) : null}
    </div>
  );
}

// ---- SeasonSelect（季度下拉：按年分组、当前季标记与默认选中）----

export type SeasonOption = { id: string; year: number; quarter: number; label: string };

const QUARTER_CN = ["", "冬", "春", "夏", "秋"];

/**
 * 季度下拉：年份 <optgroup> 分组（新→旧），当前季标「（当前）」并默认选中。
 * defaultValue 优先于当前季；传 value + onChange 则转为受控模式。
 * currentId 由调用方（server）按北京时间算好传入，组件不做时钟依赖。
 */
export function SeasonSelect({
  seasons,
  currentId,
  name,
  id,
  className,
  includeAll = false,
  allLabel = "全部季度",
  defaultValue,
  value,
  onChange,
  ariaLabel,
}: {
  seasons: SeasonOption[];
  currentId?: string;
  name?: string;
  id?: string;
  className?: string;
  includeAll?: boolean;
  allLabel?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void;
  ariaLabel?: string;
}) {
  const fallback = defaultValue ?? currentId ?? seasons[0]?.id ?? "";
  // seasons 已按 year desc / quarter desc 排序，按相邻年份聚组即保序
  const groups: { year: number; items: SeasonOption[] }[] = [];
  for (const s of seasons) {
    const last = groups[groups.length - 1];
    if (last && last.year === s.year) last.items.push(s);
    else groups.push({ year: s.year, items: [s] });
  }
  return (
    <select
      name={name}
      id={id}
      className={className}
      aria-label={ariaLabel}
      {...(onChange ? { value, onChange } : { defaultValue: fallback })}
    >
      {includeAll && <option value="">{allLabel}</option>}
      {groups.map((g) => (
        <optgroup key={g.year} label={String(g.year)}>
          {g.items.map((s) => (
            <option key={s.id} value={s.id}>
              {`${QUARTER_CN[s.quarter] ?? s.quarter}季${s.id === currentId ? "（当前）" : ""}`}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

// ---- 区块卡片（bg-surface + 发丝描边 + rounded-md）----

export function SectionCard({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-md border border-hairline bg-surface ${className ?? ""}`}>
      <header className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
        <h2 className="text-sm font-medium text-text-emphasis">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

// ---- 页头 ----

export function AdminPageHeader({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-medium tracking-tight text-text-emphasis">{title}</h1>
        {caption && <p className="mt-1 text-sm text-text-secondary">{caption}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </header>
  );
}

// ---- Tabs：墨底白字胶囊 active（§5.4 后台统一）----

export function AdminTabs({
  tabs,
  activeKey,
  param = "status",
  basePath,
}: {
  tabs: { key: string; label: string }[];
  activeKey: string;
  param?: string;
  basePath: string;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="tablist">
      {tabs.map((t) => {
        const active = t.key === activeKey;
        const href = t.key === "" ? basePath : `${basePath}?${param}=${encodeURIComponent(t.key)}`;
        return (
          <Link
            key={t.key || "_all"}
            href={href}
            role="tab"
            aria-selected={active}
            scroll={false}
            className={`h-8 rounded-full px-3.5 text-sm leading-8 transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
              active
                ? "bg-primary-100 font-medium text-secondary-100"
                : "text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
