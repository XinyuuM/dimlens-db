// 展示层格式化与字典：数据库字段 → 中文展示

export const QUARTER_SLUGS = ["winter", "spring", "summer", "fall"] as const;
export type QuarterSlug = (typeof QUARTER_SLUGS)[number];

/** season.quarter 1-4 ↔ URL 季度 winter/spring/summer/fall */
export const QUARTER_BY_SLUG: Record<QuarterSlug, number> = {
  winter: 1,
  spring: 2,
  summer: 3,
  fall: 4,
};

export const QUARTER_NAME_CN: Record<number, string> = {
  1: "冬",
  2: "春",
  3: "夏",
  4: "秋",
};

export function quarterToSlug(quarter: number): QuarterSlug {
  return QUARTER_SLUGS[quarter - 1];
}

export function seasonPath(year: number, quarter: number): string {
  return `/schedule/${year}/${quarterToSlug(quarter)}`;
}

/** 相对当前季度偏移 delta 个季度（-1 上一季 / +1 下一季） */
export function shiftSeason(
  year: number,
  quarter: number,
  delta: number,
): { year: number; quarter: number } {
  let q = quarter + delta;
  let y = year;
  if (q < 1) {
    q = 4;
    y -= 1;
  }
  if (q > 4) {
    q = 1;
    y += 1;
  }
  return { year: y, quarter: q };
}

/** 周一至周日，下标 weekday-1 */
export const WEEKDAY_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 本地时区的今天：JS 0=周日 转为库内 1=周一 … 7=周日 */
export function todayWeekday(now: Date = new Date()): number {
  const day = now.getDay();
  return day === 0 ? 7 : day;
}

export const MEDIUM_LABEL: Record<string, string> = {
  tv: "TV",
  movie: "剧场版",
  ova: "OVA",
  ona: "ONA",
  special: "特别篇",
  other: "其他",
};

export const PV_TYPE_LABEL: Record<string, string> = {
  pv: "主 PV",
  teaser: "特报",
  cm: "CM",
  ncop: "NCOP",
  nced: "NCED",
  interview: "访谈",
  special: "特番",
  other: "其他",
};

export const PV_GROUP_LABEL: Record<string, string> = {
  pv: "主 PV / 预告",
  teaser: "特报",
  cm: "CM",
  ncop: "NCOP",
  nced: "NCED",
  interview: "访谈 / 特番",
  special: "特番",
  other: "其他",
};

export const PV_STATUS_LABEL: Record<string, string> = {
  candidate: "候选",
  confirmed: "已确认",
  rejected: "已拒绝",
};

export const PV_SOURCE_LABEL: Record<string, string> = {
  bilibili: "B站",
  youtube: "YouTube",
};

export const ROLE_LABEL: Record<string, string> = {
  main: "主角",
  support: "配角",
  background: "客串",
};

/** DATE 列（UTC 零点）→ YYYY-MM-DD */
export function formatDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** DATETIME 列 → YYYY-MM-DD HH:mm（服务器本地时区，后台展示用） */
export function formatDateTime(date: Date | null | undefined): string | null {
  if (!date) return null;
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${mo}-${d} ${h}:${mi}`;
}

/** TIME 列转 wall-clock 时分（Prisma 以 1970-01-01 UTC 承载） */
function timeParts(t: Date): { h: number; m: number } {
  if (t.getUTCFullYear() === 1970 && t.getUTCMonth() === 0 && t.getUTCDate() === 1) {
    return { h: t.getUTCHours(), m: t.getUTCMinutes() };
  }
  return { h: t.getHours(), m: t.getMinutes() };
}

/**
 * 放送时间展示：JST 转北京时间并标注；其他时区原样展示并带时区名。
 * 返回形如 "22:00 (北京时间)" 或 "23:00 (JST)"。
 */
export function formatAirTimeCn(
  airTime: Date | null | undefined,
  airTimezone: string,
): string | null {
  if (!airTime) return null;
  const { h, m } = timeParts(airTime);
  const hm = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  if (airTimezone === "Asia/Tokyo") {
    const cnH = (h + 23) % 24;
    return `${String(cnH).padStart(2, "0")}:${String(m).padStart(2, "0")}（北京时间）`;
  }
  return `${hm}（${airTimezone}）`;
}
