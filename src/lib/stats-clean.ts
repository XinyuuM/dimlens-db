// 统计页聚合与清洗：改编来源归类、标签元数据排除/合并、播放电视台归一化、季度切片构建。
// 清洗只发生在聚合层，不修改库内原始数据（原始 tag / infobox 保持 sync 原样）。

// ---------- 改编来源 ----------

/** 未注明（改编来源无标签 / 平台无渠道信息共用） */
export const UNCATEGORIZED = "未注明";

/**
 * 改编来源标签变体 → 归一类别。
 * 精确匹配（而非子串正则），避免误伤「死亡游戏」「动态漫画」等含关键词的内容标签。
 * 变体全集来自全库 published 标签扫描（2026-12）。
 */
const SOURCE_TAG_MAP: Readonly<Record<string, string>> = {
  // 漫改（含韩漫/BL 漫等变体）
  漫改: "漫改",
  漫画改: "漫改",
  漫画改编: "漫改",
  韩漫改: "漫改",
  韩国漫画改编: "漫改",
  BL漫画改: "漫改",
  R17漫改: "漫改",
  日本漫画改: "漫改",
  "类型:漫改": "漫改",
  // 轻小说改
  轻小说改: "轻小说改",
  轻改: "轻小说改",
  輕改: "轻小说改",
  // 小说改
  小说改: "小说改",
  小说改编: "小说改",
  小説原作: "小说改",
  // 游戏改
  游戏改: "游戏改",
  游改: "游戏改",
  遊戲改: "游戏改",
  游戏改编: "游戏改",
  GAL改: "游戏改",
  乙游改: "游戏改",
  手游改: "游戏改",
  RPG改: "游戏改",
  国游改: "游戏改",
  // 原创
  原创: "原创",
  オリジナル: "原创",
  原创动画: "原创",
  半原创: "原创",
  // 低频特殊改编（音乐/影视/舞台剧等）→ 其他
  音乐改: "其他",
  影视改: "其他",
  特摄改: "其他",
  剧改: "其他",
  朗读剧改: "其他",
  舞台剧改: "其他",
  综艺改: "其他",
  综艺改编: "其他",
  名著改: "其他",
  绘本改: "其他",
  美漫改: "其他",
  IP改: "其他",
  改编: "其他",
  历史改编: "其他",
  魔改: "其他",
  中国原作改编: "其他",
  韩国原作改编: "其他",
  日本改编中国作品: "其他",
  英国原作改编: "其他",
};

/** 改编类别稳定展示顺序（堆叠图 series 顺序） */
export const SOURCE_ORDER: ReadonlyArray<string> = [
  "漫改",
  "轻小说改",
  "小说改",
  "游戏改",
  "原创",
  "其他",
  UNCATEGORIZED,
];

/** 一条目多改编标签时的判定优先级 */
const SOURCE_PRIORITY: ReadonlyArray<string> = [
  "轻小说改",
  "漫改",
  "小说改",
  "游戏改",
  "原创",
  "其他",
];

/** 一条目的改编来源由其标签集判定；无命中为未注明 */
export function classifySource(tags: ReadonlyArray<{ name: string }>): string {
  const hits = new Set<string>();
  for (const t of tags) {
    const cat = SOURCE_TAG_MAP[t.name];
    if (cat) hits.add(cat);
  }
  for (const cat of SOURCE_PRIORITY) {
    if (hits.has(cat)) return cat;
  }
  return UNCATEGORIZED;
}

// ---------- 标签清洗 ----------

/** 元标签：平台/媒介/改编来源等非内容标签，不参与内容标签统计 */
export const META_TAG_EXCLUDE: ReadonlySet<string> = new Set([
  "TV",
  "日本",
  "日本动画",
  "日漫",
  "TVA",
  "动画",
  "WEB",
  "OVA",
  "剧场版",
  "未定档",
  "续作",
  "季番",
  // 改编来源标签已独立为统计维度，不再混入内容标签
  ...Object.keys(SOURCE_TAG_MAP),
]);

/** 近义标签合并：键 → 归一后的展示名 */
export const TAG_MERGE: Readonly<Record<string, string>> = {
  泡面: "泡面番",
  喜剧: "搞笑",
};

/** 年份/月份/季度/年代类元标签：2023、2023年、2023年10月、10月、2027冬、2027年冬季、冬季、2020s */
const META_TAG_PATTERNS: ReadonlyArray<RegExp> = [
  /^(?:19|20)\d{2}(?:年(?:\d{1,2}月)?)?$/,
  /^(?:0?[1-9]|1[0-2])月$/,
  /^(?:(?:19|20)\d{2}年?)?[春夏秋冬]季?$/,
  /^(?:19|20)\d0s$/,
];

/** 内容标签归一：返回 null 表示排除（元标签），否则返回合并后的名字 */
export function canonicalTag(name: string): string | null {
  if (META_TAG_EXCLUDE.has(name)) return null;
  if (META_TAG_PATTERNS.some((re) => re.test(name))) return null;
  return TAG_MERGE[name] ?? name;
}

// ---------- 播放电视台归一化 ----------

/** 归一类别（按优先级依次匹配；一条目取首渠道单归属，对标 Steam 单选份额） */
const BROADCASTER_RULES: ReadonlyArray<{ label: string; re: RegExp }> = [
  // 流媒体：ABEMA/prime 等含字母组合，须在地面波（含 ABC）之前判定
  {
    label: "流媒体",
    re: /netflix|amazon|prime|dアニメ|hulu|abema|u-next|ニコニコ|fod|バンダイチャンネル|disney|tver/i,
  },
  { label: "NHK", re: /nhk/i },
  // BS/CS 须在地面波之前，否则 BS-TBS 会误判为 TBS 系
  { label: "BS/CS 卫星", re: /BS[\d-]|CS[\d-]|AT-X|AT−X/i },
  {
    label: "地面波系",
    re: /日テレ|日本テレビ|テレ東|テレビ東京|テレ朝|テレビ朝日|朝日放送|TBS|フジテレビ|カンテレ|MBS|CBC|ABCテレビ|テレビ愛知|テレビ大阪|TVQ|テレビ北海道|tvk/i,
  },
  {
    label: "独立局",
    re: /tokyo mx|サンテレビ|チバテレ|テレビ埼玉|KBS京都|群馬テレビ|とちぎテレビ/i,
  },
];

/** 平台类别稳定展示顺序 */
export const PLATFORM_ORDER: ReadonlyArray<string> = [
  "地面波系",
  "NHK",
  "BS/CS 卫星",
  "独立局",
  "流媒体",
  UNCATEGORIZED,
];

/** 取首渠道 token 并归一为类别 */
export function classifyBroadcaster(raw: string): string {
  const token = raw.split(/[/／・、,，]/)[0].trim();
  for (const rule of BROADCASTER_RULES) {
    if (rule.re.test(token)) return rule.label;
  }
  return UNCATEGORIZED;
}

/** infobox value（JSON）→ 首个文本；容错 string / string[] 两种形态 */
export function firstStationText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

/** infobox value（JSON）→ 全部渠道文本（string / string[] 兼容，多渠道以 " / " 连接） */
export function allChannelText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts = value.filter((x): x is string => typeof x === "string");
    if (parts.length > 0) return parts.join(" / ");
  }
  return null;
}

// ---------- 渠道信息来源 ----------

/**
 * 渠道类 infobox key 清单（2026-12 全库 key 分布摸底定稿）。
 * 播放电视台之外，「其他电视台」1102 条、「在线播放平台」107 条及若干配信类 key
 * 均含流媒体渠道信息（扩展后 Netflix 19→83 / ABEMA 5→57 / U-NEXT 0→17）。
 * 顺序即合并优先级（播放电视台最前，地面波首 token 归一依赖此序）。
 */
export const CHANNEL_INFOBOX_KEYS: ReadonlyArray<string> = [
  "播放电视台",
  "其他电视台",
  "播放电视网",
  "电视台",
  "在线播放平台",
  "在线平台",
  "播放平台",
  "播放网站",
  "网络配信",
  "网路配信",
  "网络平台",
  "配信平台",
  "配信网站",
  "先行配信",
];

/** 国内平台 bilibili/爱奇艺/腾讯视频等不在渠道信息内（仅出现在製作名单与 PV 托管，非播出渠道） */

// ---------- 线上流媒体平台 ----------

/**
 * 线上流媒体平台识别清单（2026-12 全库 Subject.platform + 渠道类 infobox 扫描定稿）。
 * 渠道主源 = Subject.platform（1615 条非空，站内详情页 meta 行同源）：
 * 国内平台哔哩哔哩 304 / 爱奇艺 71 / 腾讯视频 47 / AcFun 39 / 优酷 39 / 芒果TV 1，
 * 日方流媒体 Netflix 77 / ABEMA 40 / Crunchyroll 20 等。清单顺序即图例顺序。
 * 一条目命中多个平台时分别计入（同平台天然去重）。
 */
const STREAMING_PLATFORMS: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: "哔哩哔哩", re: /哔哩哔哩|bilibili/i },
  { name: "AcFun", re: /acfun/i },
  { name: "爱奇艺", re: /爱奇艺|iqiyi/i },
  { name: "腾讯视频", re: /腾讯视频|腾讯动漫/ },
  { name: "优酷", re: /优酷|youku/i },
  { name: "芒果TV", re: /芒果TV/i },
  { name: "Netflix", re: /netflix/i },
  { name: "Amazon Prime", re: /amazon|prime video|プライム/i },
  { name: "dアニメストア", re: /dアニメ/i },
  { name: "Hulu", re: /hulu/i },
  { name: "ABEMA", re: /abema/i },
  { name: "U-NEXT", re: /u-next|u next/i },
  { name: "ニコニコ", re: /ニコニコ|niconico/i },
  { name: "FOD", re: /fod/i },
  { name: "バンダイチャンネル", re: /バンダイチャンネル/i },
  { name: "Disney+", re: /disney|ディズニー/i },
  { name: "TVer", re: /tver/i },
  { name: "TELASA", re: /telasa/i },
  { name: "Lemino", re: /lemino|dtv/i }, // dTV 为 Lemino 前身，历史渠道文本仍有 dTV
  { name: "DMM TV", re: /dmm/i },
  { name: "アニメ放題", re: /アニメ放題/i },
  { name: "Crunchyroll", re: /crunchyroll/i },
  { name: "YouTube", re: /youtube/i },
];

/** 渠道全文 → 命中的流媒体平台名列表 */
export function detectStreamingPlatforms(text: string): string[] {
  return STREAMING_PLATFORMS.filter((p) => p.re.test(text)).map((p) => p.name);
}

// ---------- 形式分布 ----------

const MEDIUM_LABEL: Readonly<Record<string, string>> = {
  tv: "TV",
  ona: "ONA",
  ova: "OVA",
  movie: "剧场版",
  web: "WEB",
};

export function mediumLabel(medium: string): string {
  return MEDIUM_LABEL[medium] ?? "其他";
}

// ---------- 聚合 ----------

export type StatsInputRow = {
  season: { year: number; quarter: number; label: string } | null;
  medium: string;
  nsfw: boolean;
  tags: Array<{ name: string }>;
  /** 站内渠道主源（Subject.platform，详情页 meta 行同源） */
  platform: string | null;
  /** 渠道类 infobox（CHANNEL_INFOBOX_KEYS 命中的键值） */
  infoboxes: Array<{ key: string; value: unknown }>;
};

export type StatItem = { name: string; n: number; pct: number; delta: number | null };

export type SeasonSlice = {
  year: number;
  quarter: number;
  label: string;
  /** 当季已发布条目数 */
  count: number;
  /** 当季有播放渠道信息的条目数（平台占比分母） */
  stationCount: number;
  tags: StatItem[];
  platforms: StatItem[];
};

/** 趋势序列：counts 与 seasons（旧 → 新）对齐 */
export type TrendSeries = { name: string; counts: number[] };

export type StatsData = {
  /** 旧 → 新 */
  seasons: SeasonSlice[];
  mediumDist: StatItem[];
  nsfwDist: StatItem[];
  /** 全库累计 Top 20 内容标签的季度出现次数 */
  tagTrend: TrendSeries[];
  /** 改编来源季度条目数 */
  sourceTrend: TrendSeries[];
  /** 形式季度条目数（顺序沿用全库形式分布） */
  mediumTrend: TrendSeries[];
  /** 线上流媒体平台季度收录数（一条目多平台分别计入） */
  platformTrend: TrendSeries[];
};

const round1 = (x: number) => Math.round(x * 10) / 10;

/** 季度排序键：旧 → 新 */
const seasonSortKey = (s: { year: number; quarter: number }) => s.year * 4 + s.quarter;

const TOP_TAGS = 10;
const TOP_TREND_TAGS = 20;

/** 与上一季同名项占比差（pp）；首季无环比 */
function deltaFor(current: StatItem[], name: string, prev: StatItem[] | undefined): number | null {
  if (!prev) return null;
  const prevPct = prev.find((p) => p.name === name)?.pct ?? 0;
  const curPct = current.find((p) => p.name === name)?.pct ?? 0;
  return round1(curPct - prevPct);
}

/**
 * 从已发布条目原始行构建统计页数据：
 * - 季度切片（收录数 / Top10 内容标签 / 平台份额，含环比 pp）
 * - 全库形式分布与 NSFW 分布
 * - 标签 / 改编来源 / 形式的季度趋势序列（堆叠面积图数据）
 */
export function buildStatsData(rows: StatsInputRow[]): StatsData {
  // 季度分组
  const groups = new Map<number, { season: NonNullable<StatsInputRow["season"]>; rows: StatsInputRow[] }>();
  for (const row of rows) {
    if (!row.season) continue;
    const key = seasonSortKey(row.season);
    let g = groups.get(key);
    if (!g) {
      g = { season: row.season, rows: [] };
      groups.set(key, g);
    }
    g.rows.push(row);
  }

  const mediumCounts = new Map<string, number>();
  let nsfwCount = 0;

  const seasons: SeasonSlice[] = [];
  // 每季趋势计数（与 seasons 对齐）
  const seasonTagCounts: Array<Map<string, number>> = [];
  const seasonSourceCounts: Array<Map<string, number>> = [];
  const seasonMediumCounts: Array<Map<string, number>> = [];
  const seasonStreamingCounts: Array<Map<string, number>> = [];
  const sortedKeys = [...groups.keys()].sort((a, b) => a - b);
  let prevTags: StatItem[] | undefined;
  let prevPlatforms: StatItem[] | undefined;

  for (const key of sortedKeys) {
    const { season, rows: groupRows } = groups.get(key)!;
    const count = groupRows.length;

    // 内容标签：行内 Set 去重后计数（近义合并 + 元/改编标签排除）
    const tagCounts = new Map<string, number>();
    // 播放渠道归一计数
    const platCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();
    const mediumSeasonCounts = new Map<string, number>();
    const streamCounts = new Map<string, number>();
    let stationCount = 0;

    for (const row of groupRows) {
      const medium = mediumLabel(row.medium);
      mediumCounts.set(medium, (mediumCounts.get(medium) ?? 0) + 1);
      mediumSeasonCounts.set(medium, (mediumSeasonCounts.get(medium) ?? 0) + 1);
      if (row.nsfw) nsfwCount += 1;

      const source = classifySource(row.tags);
      sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);

      const seen = new Set<string>();
      for (const t of row.tags) {
        const canonical = canonicalTag(t.name);
        if (!canonical || seen.has(canonical)) continue;
        seen.add(canonical);
        tagCounts.set(canonical, (tagCounts.get(canonical) ?? 0) + 1);
      }

      // 渠道文本：platform 字段为主源，合并全部渠道类 infobox（按 CHANNEL_INFOBOX_KEYS 优先级排序）
      const boxes = [...row.infoboxes].sort(
        (a, b) =>
          CHANNEL_INFOBOX_KEYS.indexOf(a.key) - CHANNEL_INFOBOX_KEYS.indexOf(b.key),
      );
      const texts = [row.platform, ...boxes.map((b) => allChannelText(b.value))].filter(
        (t): t is string => t !== null && t !== "",
      );
      const text = texts.length > 0 ? texts.join(" / ") : null;
      if (text) {
        stationCount += 1;
        const label = classifyBroadcaster(text);
        platCounts.set(label, (platCounts.get(label) ?? 0) + 1);
        // 流媒体平台收录数：渠道全文匹配，一条目可同时计入多个平台
        for (const platform of detectStreamingPlatforms(text)) {
          streamCounts.set(platform, (streamCounts.get(platform) ?? 0) + 1);
        }
      }
    }

    // Top10 内容标签（条目数 desc，同名次按名称稳定排序）
    const tags: StatItem[] = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOP_TAGS)
      .map(([name, n]) => ({ name, n, pct: round1((n / count) * 100), delta: null }));
    for (const item of tags) item.delta = deltaFor(tags, item.name, prevTags);

    // 平台份额：分母 = 当季有播放渠道信息的条目
    const platforms: StatItem[] = PLATFORM_ORDER.filter((l) => platCounts.has(l)).map((label) => {
      const n = platCounts.get(label)!;
      return { name: label, n, pct: stationCount ? round1((n / stationCount) * 100) : 0, delta: null };
    });
    if (stationCount > 0) {
      for (const item of platforms) item.delta = deltaFor(platforms, item.name, prevPlatforms);
    }

    seasons.push({
      year: season.year,
      quarter: season.quarter,
      label: season.label,
      count,
      stationCount,
      tags,
      platforms,
    });
    seasonTagCounts.push(tagCounts);
    seasonSourceCounts.push(sourceCounts);
    seasonMediumCounts.push(mediumSeasonCounts);
    seasonStreamingCounts.push(streamCounts);

    prevTags = tags;
    prevPlatforms = platforms;
  }

  // 全库形式分布（含未挂季条目）
  const mediumDist: StatItem[] = [...mediumCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, n]) => ({ name, n, pct: round1((n / rows.length) * 100), delta: null }));

  const nsfwDist: StatItem[] = [
    { name: "全年龄", n: rows.length - nsfwCount, pct: 0, delta: null },
    { name: "NSFW", n: nsfwCount, pct: 0, delta: null },
  ];
  for (const item of nsfwDist) item.pct = round1((item.n / rows.length) * 100);

  // 标签趋势：全库累计 Top 20 → 各季计数序列
  const globalTagCounts = new Map<string, number>();
  for (const m of seasonTagCounts) {
    for (const [name, n] of m) globalTagCounts.set(name, (globalTagCounts.get(name) ?? 0) + n);
  }
  const tagTrend: TrendSeries[] = [...globalTagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_TREND_TAGS)
    .map(([name]) => ({ name, counts: seasonTagCounts.map((m) => m.get(name) ?? 0) }));

  // 趋势序列按稳定顺序输出；完全未出现过的类别跳过
  const trendBy = (order: ReadonlyArray<string>, list: Array<Map<string, number>>): TrendSeries[] =>
    order
      .filter((name) => list.some((m) => m.has(name)))
      .map((name) => ({ name, counts: list.map((m) => m.get(name) ?? 0) }));

  return {
    seasons,
    mediumDist,
    nsfwDist,
    tagTrend,
    sourceTrend: trendBy(SOURCE_ORDER, seasonSourceCounts),
    mediumTrend: trendBy(mediumDist.map((m) => m.name), seasonMediumCounts),
    platformTrend: trendBy(
      STREAMING_PLATFORMS.map((p) => p.name),
      seasonStreamingCounts,
    ),
  };
}
