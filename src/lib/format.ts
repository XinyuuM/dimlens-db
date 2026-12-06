// 展示格式化：北京时间换算、日期文案、季度词等
// air_time 存日本时区（air_timezone 默认 Asia/Tokyo）；JST=UTC+9、BJT=UTC+8，两边均无夏令时，固定 -1h。

export const WEEKDAY_CN = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"] as const;

const QUARTER_WORD = ["", "冬", "春", "夏", "秋"] as const;
const QUARTER_SLUG = ["", "winter", "spring", "summer", "fall"] as const;

export function quarterWord(quarter: number): string {
  return QUARTER_WORD[quarter] ?? "";
}

export function quarterToSlug(quarter: number): string {
  return QUARTER_SLUG[quarter] ?? "";
}

export function slugToQuarter(slug: string): number {
  const i = (QUARTER_SLUG as readonly string[]).indexOf(slug);
  return i > 0 ? i : 0;
}

/** 北京时间当前日期与季度推导 */
export function beijingNow(): {
  year: number;
  month: number;
  day: number;
  weekday: number; // 1=周一 … 7=周日
  quarter: number; // 1冬 2春 3夏 4秋
  date: Date;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = parts.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const jsDay = date.getUTCDay(); // 0=周日
  const weekday = jsDay === 0 ? 7 : jsDay;
  const quarter = month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4;
  return { year, month, day, weekday, quarter, date };
}

export function formatDateCn(d: Date | null | undefined): string {
  if (!d) return "";
  const t = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).format(d);
  return `${t.split("/")[0]}年${t.split("/")[1]}月${t.split("/")[2]}日`;
}

export function formatDateDash(d: Date | null | undefined): string {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(d);
}

/** TIME 列（Prisma 读为 epoch 起算的 Date）→ 北京时间分钟数，可跨 24 点（如 25:30） */
export function airTimeToBeijingMinutes(airTime: Date | null | undefined): number | null {
  if (!airTime) return null;
  const minutes = Math.round(airTime.getTime() / 60000);
  if (minutes < 0 || minutes > 24 * 60 * 35) return null; // 容错：异常 TIME 值
  const bj = minutes - 60; // JST → BJT 固定 -1h
  return bj < 0 ? bj + 1440 : bj; // 深夜番 JST 00:00–00:59 → 北京时间前一天 23 点段
}

/** 「24:30」样式（允许小时 ≥24） */
export function formatAirTimeBJ(airTime: Date | null | undefined): string | null {
  const m = airTimeToBeijingMinutes(airTime);
  if (m === null) return null;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${String(h).padStart(2, "0")}:${mm}`;
}

/** 放送时间展示「{时间}（北京时间）」 */
export function formatAirTimeLabel(airTime: Date | null | undefined): string | null {
  const t = formatAirTimeBJ(airTime);
  return t ? `${t}（北京时间）` : null;
}

/** 首播日期 + 星期 + 时间的 meta 文案：「2026年1月10日 · 周六 20:00（北京时间）」 */
export function formatAirMeta(s: {
  date: Date | null;
  airWeekday: number | null;
  airTime: Date | null;
}): string {
  const parts: string[] = [];
  const d = formatDateCn(s.date);
  if (d) parts.push(d);
  if (s.airWeekday) {
    const seg = WEEKDAY_CN[s.airWeekday] ?? "";
    const t = formatAirTimeBJ(s.airTime);
    parts.push(t ? `${seg} ${t}（北京时间）` : seg);
  }
  return parts.join(" · ");
}

/** 万级计数：1234 → 1234、12000 → 1.2万 */
export function formatCount(n: number | null | undefined): string {
  if (n == null) return "0";
  if (n < 10000) return String(n);
  const w = n / 10000;
  return `${w >= 100 ? Math.round(w) : Math.round(w * 10) / 10}万`;
}

export const MEDIUM_LABEL: Record<string, string> = {
  tv: "TV",
  movie: "剧场版",
  ova: "OVA",
  ona: "ONA",
  special: "特别篇",
  other: "其他",
};

export const ENTRY_TYPE_LABEL: Record<string, string> = {
  tv: "TV",
  movie: "剧场版",
  ova: "OVA",
  ona: "ONA",
  special: "特别篇",
  spinoff: "衍生",
};

export const PV_TYPE_LABEL: Record<string, string> = {
  pv: "主 PV / 预告",
  teaser: "主 PV / 预告",
  cm: "CM",
  ncop: "NCOP / NCED",
  nced: "NCOP / NCED",
  interview: "访谈 / 特番",
  special: "访谈 / 特番",
  other: "其他",
};

/** PV 分组顺序（§7.3） */
export const PV_GROUP_ORDER = ["pv", "teaser", "cm", "ncop", "nced", "interview", "special", "other"] as const;

/** 评分展示：DECIMAL(3,1) → 「7.5」 */
export function formatScore(score: string | number | null | undefined): string | null {
  if (score == null) return null;
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n.toFixed(1);
}
