// 收集表字段归一化与校验（设计稿《数据库与入库表单设计》第 5 节）
// 校验顺序：必填与类型 → 归一化 → 批次内去重 → 季度一致性（警告）
// 合法行 valid + warnings；非法行 invalid + errors；均保留原始行

import type { ParsedTables, SheetTable } from "./parse";

const MAX_TOTAL_ROWS = 2000;

export type RawRecord = Record<string, string>;

export type StagingRowDraft = {
  rowNo: number;
  kind: "entry" | "pv";
  record: RawRecord; // 原始行（原始表头 → 原始值）
  normalized: Record<string, unknown> | null;
  status: "valid" | "invalid";
  errors: string[];
  warnings: string[];
};

export type BatchSeason = { year: number; quarter: number };

// ---- 表头工具：忽略空格 / 大小写差异 ----

function normKey(k: string): string {
  return k.replace(/\s+/g, "").toLowerCase();
}

function lookup(record: RawRecord, ...names: string[]): string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(record)) map.set(normKey(k), v);
  for (const n of names) {
    const v = map.get(normKey(n));
    if (v !== undefined && v !== "") return v;
  }
  return "";
}

function isEmptyRecord(record: RawRecord): boolean {
  return Object.values(record).every((v) => !v);
}

// ---- 各字段归一化 ----

function splitList(s: string): string[] {
  return [...new Set(s.split(/[|｜、]/).map((x) => x.trim()).filter(Boolean))];
}

function normUrl(value: string, warnings: string[], label: string): string | null {
  const t = value.trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t) && t.length <= 512) return t;
  warnings.push(`${label}不是有效的 http/https 链接或超过 512 字符，已忽略`);
  return null;
}

function normDate(value: string): string | null {
  const t = value.trim();
  if (!t) return null;
  const m = t.match(/^(\d{4})[年/\-.](\d{1,2})(?:[月/\-.](\d{1,2})[日号]?)?$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = m[3] ? Number(m[3]) : 1;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** 日期 → 季度 key（冬 1–3 月 / 春 4–6 月 / 夏 7–9 月 / 秋 10–12 月） */
export function dateSeasonKey(date: string): string | null {
  const m = date.match(/^(\d{4})-(\d{2})-/);
  if (!m) return null;
  const month = Number(m[2]);
  const quarter = month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4;
  return `${m[1]}-Q${quarter}`;
}

const ZH_WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const EN_WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function normWeekday(value: string): number | null {
  const t = value.trim().toLowerCase();
  if (!t) return null;
  if (/^[1-7]$/.test(t)) return Number(t);
  const zh = t.match(/(?:周|星期|礼拜)?([一二三四五六日天])$/u);
  if (zh) {
    if (zh[1] === "天") return 7;
    const idx = ZH_WEEKDAYS.indexOf(zh[1]);
    if (idx >= 0) return idx + 1;
  }
  const en = EN_WEEKDAYS.findIndex((w) => t.startsWith(w));
  if (en >= 0) return en + 1;
  return null;
}

function normTime(value: string): string | null {
  const m = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

function normEpisodes(value: string): number | null {
  const t = value.trim();
  if (!t) return null;
  if (/\+|未|？|\?|定/.test(t)) return null; // 12+ / 未定 → 空（不告警）
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1 || n > 999) return null;
  return n;
}

function normMedium(value: string): "tv" | "movie" | "ova" | "ona" | "special" | "other" | null {
  const t = value.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  if (t === "tv" || t === "tv动画" || t === "tv動畫") return "tv";
  if (t === "movie" || t === "剧场版" || t === "劇場版" || t === "电影" || t === "電影")
    return "movie";
  if (t === "ova") return "ova";
  if (t === "ona") return "ona";
  if (t === "special" || t === "特别篇" || t === "特別篇" || t === "sp") return "special";
  if (t === "other" || t === "其他") return "other";
  return null;
}

function normBangumiId(value: string): number | null {
  const t = value.trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

const PV_TYPES = ["pv", "teaser", "cm", "ncop", "nced", "interview", "special", "other"] as const;
type PvType = (typeof PV_TYPES)[number];

function normPvType(value: string): PvType | null {
  const t = value.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  if (PV_TYPES.includes(t as PvType)) return t as PvType;
  if (/^(pv|予告|预告|預告|本予告|本预告)/.test(t)) return "pv";
  if (/^(特报|特報|ティザー|teaser|先导|先導|前瞻)/.test(t)) return "teaser";
  if (/^(cm|广告|廣告|スポット)/.test(t)) return "cm";
  if (/^(ncop|无字幕op|無字幕op|ノンクレジットop)/.test(t)) return "ncop";
  if (/^(nced|无字幕ed|無字幕ed|ノンクレジットed)/.test(t)) return "nced";
  if (/^(访谈|訪談|インタビュー|interview)/.test(t)) return "interview";
  if (/^(特番|スペシャル)/.test(t)) return "special";
  return null; // 其余无法识别 → null（报错）
}

function normPvSeq(value: string): number | null {
  const t = value.trim();
  if (!t) return null;
  const m = t.match(/(?:pv|第)?(\d+)\s*(?:弾|弹|nd|rd|th)?/i);
  return m ? Number(m[1]) : null;
}

/** 视频链接 → 来源 + video_id + url（提升入库时解析 PV 线索复用） */
export function normVideoLink(
  value: string,
): { source: "bilibili" | "youtube"; videoId: string; url: string | null } | null {
  const t = value.trim();
  if (!t) return null;
  const bv = t.match(/BV[0-9A-Za-z]{8,12}/);
  if (bv) {
    const url = t.startsWith("http") ? t : `https://www.bilibili.com/video/${bv[0]}`;
    return { source: "bilibili", videoId: bv[0], url };
  }
  const av = t.match(/\bav(\d+)\b/i);
  if (av) {
    const url = t.startsWith("http") ? t : `https://www.bilibili.com/video/av${av[1]}`;
    return { source: "bilibili", videoId: `av${av[1]}`, url };
  }
  if (/bilibili\.com/i.test(t) || /b23\.tv/i.test(t)) {
    const b = t.match(/BV[0-9A-Za-z]{8,12}/) ?? t.match(/\bav(\d+)\b/i);
    if (b) return normVideoLink(b[0]);
    return null;
  }
  const yt = t.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
  if (yt) return { source: "youtube", videoId: yt[1], url: t.startsWith("http") ? t : null };
  if (/^[\w-]{11}$/.test(t)) return { source: "youtube", videoId: t, url: null };
  return null;
}

function normLang(value: string): "ja" | "zh" | "en" {
  const t = value.trim().toLowerCase();
  if (t === "zh" || t === "中文" || t === "中配") return "zh";
  if (t === "en" || t === "英文" || t === "英语") return "en";
  return "ja"; // 默认 ja
}

function isTruthyFlag(value: string): boolean {
  const t = value.trim().toLowerCase();
  return ["是", "true", "1", "y", "yes"].includes(t);
}

// ---- 行构建 ----

type BuiltRow = Omit<StagingRowDraft, "rowNo">;

function buildEntryRows(table: SheetTable, batchSeason: BatchSeason | null): BuiltRow[] {
  const rows: BuiltRow[] = [];
  const seenBangumi = new Map<number, number>();
  const seenNameDate = new Map<string, number>();
  const seenAliases = new Map<string, number>();

  for (const record of table.rows) {
    if (isEmptyRecord(record)) continue;
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = lookup(record, "原名").trim();
    if (!name) errors.push("「原名」为必填");
    const mediumRaw = lookup(record, "类型");
    const medium = normMedium(mediumRaw);
    if (!mediumRaw) errors.push("「类型」为必填");
    else if (!medium) errors.push(`无法识别的「类型」：${mediumRaw}`);

    const aliases = splitList(lookup(record, "别名"));
    const coverUrl = normUrl(lookup(record, "海报链接"), warnings, "海报链接");
    const heroUrl = normUrl(lookup(record, "头图链接"), warnings, "头图链接");
    const website = normUrl(lookup(record, "官方网站"), warnings, "官方网站");

    const dateRaw = lookup(record, "放送日期");
    const date = normDate(dateRaw);
    if (dateRaw && !date) {
      warnings.push(`放送日期「${dateRaw}」无法解析（需 YYYY-MM-DD），已忽略，将归入未定档`);
    }

    const weekdayRaw = lookup(record, "放送星期");
    const airWeekday = normWeekday(weekdayRaw);
    if (weekdayRaw && airWeekday == null) {
      warnings.push(`放送星期「${weekdayRaw}」无法识别，已忽略`);
    }

    const timeRaw = lookup(record, "放送时间");
    const airTime = normTime(timeRaw);
    if (timeRaw && !airTime) warnings.push(`放送时间「${timeRaw}」无法解析（需 HH:mm），已忽略`);

    const epRaw = lookup(record, "话数");
    const totalEpisodes = normEpisodes(epRaw);
    if (epRaw && totalEpisodes == null && !/\+|未|？|\?|定/.test(epRaw)) {
      warnings.push(`话数「${epRaw}」无法解析（需 1–999 整数），已忽略`);
    }

    const bangumiRaw = lookup(record, "BangumiID", "Bangumi ID");
    const bangumiId = normBangumiId(bangumiRaw);
    if (bangumiRaw && bangumiId == null) {
      warnings.push(`Bangumi ID「${bangumiRaw}」无法解析，已忽略`);
    }

    let seasonKey: string | null = null;
    if (date && batchSeason) {
      seasonKey = dateSeasonKey(date);
      if (seasonKey && seasonKey !== `${batchSeason.year}-Q${batchSeason.quarter}`) {
        const quarterName = ["冬", "春", "夏", "秋"][batchSeason.quarter - 1];
        warnings.push(
          `放送日期对应 ${seasonKey.replace("-Q", " 年第 ")} 季，与批次季度（${batchSeason.year} 年${quarterName}季）不一致，请人工确认`,
        );
      }
    }

    // 批次内去重：Bangumi ID → 原名+放送日期 → 别名（设计稿 5 节校验顺序 3）
    const selfIdx = rows.length;
    if (bangumiId != null && seenBangumi.has(bangumiId)) {
      errors.push(`与第 ${seenBangumi.get(bangumiId)} 行重复（Bangumi ID 相同）`);
    }
    const nameDateKey = `${name}|${date ?? ""}`;
    if (name && seenNameDate.has(nameDateKey)) {
      errors.push(`与第 ${seenNameDate.get(nameDateKey)} 行重复（原名 + 放送日期相同）`);
    }
    for (const alias of [name, ...aliases]) {
      if (!alias) continue;
      const prev = seenAliases.get(alias);
      if (prev !== undefined && prev !== selfIdx) {
        errors.push(`名称/别名「${alias}」与第 ${prev} 行冲突`);
        break;
      }
    }

    rows.push({
      kind: "entry",
      record,
      normalized: {
        kind: "entry",
        name: name || null,
        name_cn: lookup(record, "中文名").trim() || null,
        aliases,
        cover_url: coverUrl,
        hero_url: heroUrl,
        date,
        season_key: seasonKey,
        air_weekday: airWeekday,
        air_time: airTime,
        total_episodes: totalEpisodes,
        medium,
        studios: splitList(lookup(record, "制作公司")),
        website,
        bangumi_id: bangumiId,
        pv_hint: lookup(record, "PV线索", "PV 线索").trim() || null,
        franchise_hint: lookup(record, "系列提示").trim() || null,
        note: lookup(record, "备注").trim() || null,
      },
      status: errors.length > 0 ? "invalid" : "valid",
      errors,
      warnings,
    });

    // 登记去重键（含非法行，防止同坏数据重复刷屏）
    if (bangumiId != null && !seenBangumi.has(bangumiId)) seenBangumi.set(bangumiId, selfIdx + 1);
    if (name && !seenNameDate.has(nameDateKey)) seenNameDate.set(nameDateKey, selfIdx + 1);
    for (const alias of [name, ...aliases]) {
      if (alias && !seenAliases.has(alias)) seenAliases.set(alias, selfIdx + 1);
    }
  }
  return rows;
}

function buildPvRows(table: SheetTable, entryRows: BuiltRow[]): BuiltRow[] {
  // 条目匹配索引：Bangumi ID 优先，其次原名（设计稿 AI 归类规则）
  const byBangumi = new Map<number, { idx: number; name: string }>();
  const byName = new Map<string, { idx: number; nameCn: string }>();
  entryRows.forEach((r, idx) => {
    const n = r.normalized as { name?: string | null; name_cn?: string | null; bangumi_id?: number | null };
    if (n.bangumi_id != null && !byBangumi.has(n.bangumi_id)) {
      byBangumi.set(n.bangumi_id, { idx, name: n.name ?? "" });
    }
    if (n.name && !byName.has(n.name)) byName.set(n.name, { idx, nameCn: n.name_cn ?? "" });
  });

  const hasPrimary = new Set<number>(); // 已声明主 PV 的条目下标

  return table.rows.flatMap((record): BuiltRow[] => {
    if (isEmptyRecord(record)) return [];
    const errors: string[] = [];
    const warnings: string[] = [];

    const entryName = lookup(record, "条目原名").trim();
    if (!entryName) errors.push("「条目原名」为必填");
    const pvTypeRaw = lookup(record, "PV类型", "PV 类型");
    if (!pvTypeRaw) errors.push("「PV类型」为必填");
    const pvType = normPvType(pvTypeRaw);
    if (pvTypeRaw && !pvType) errors.push(`无法识别的「PV类型」：${pvTypeRaw}`);

    const linkRaw = lookup(record, "链接或BV号", "链接或 BV 号", "链接");
    if (!linkRaw) errors.push("「链接或BV号」为必填");
    const video = normVideoLink(linkRaw);
    if (linkRaw && !video) errors.push(`无法识别的视频链接：${linkRaw}`);

    // 匹配主表条目：Bangumi ID 优先，其次「条目原名 + 中文名」
    const bangumiId = normBangumiId(lookup(record, "BangumiID", "Bangumi ID"));
    let entryIdx = -1;
    if (bangumiId != null && byBangumi.has(bangumiId)) {
      entryIdx = byBangumi.get(bangumiId)!.idx;
    } else if (entryName && byName.has(entryName)) {
      entryIdx = byName.get(entryName)!.idx;
    } else if (entryName) {
      errors.push(`主表「条目」中未找到：${entryName}（请检查原名是否一致，同名作品请填 Bangumi ID）`);
    }

    const isPrimaryRaw = lookup(record, "是否主PV", "是否主 PV");
    const wantPrimary = isTruthyFlag(isPrimaryRaw);
    let isPrimary = false;
    if (wantPrimary && entryIdx >= 0) {
      if (pvType === "pv" || pvType === "teaser") {
        if (!hasPrimary.has(entryIdx)) {
          isPrimary = true;
          hasPrimary.add(entryIdx);
        } else {
          errors.push("该条目已存在主 PV，一个条目最多一条主 PV");
        }
      } else {
        errors.push(`「${pvType}」类型不能设为主 PV（仅 pv / teaser 可以）`);
      }
    }

    const langRaw = lookup(record, "语言");
    const seqRaw = lookup(record, "序号");

    return [
      {
        kind: "pv",
        record,
        normalized: {
          kind: "pv",
          entry_name: entryName || null,
          entry_name_cn: lookup(record, "条目中文名").trim() || null,
          bangumi_id: bangumiId,
          type: pvType,
          sequence_no: normPvSeq(seqRaw),
          label: lookup(record, "标签").trim() || null,
          version: lookup(record, "版本").trim() || null,
          source: video?.source ?? null,
          video_id: video?.videoId ?? null,
          url: video?.url ?? null,
          lang: normLang(langRaw),
          is_primary: isPrimary,
          note: lookup(record, "备注").trim() || null,
        },
        status: errors.length > 0 ? "invalid" : "valid",
        errors,
        warnings,
      },
    ];
  });
}

/**
 * 由解析后的表格构建暂存行草稿。
 * 行号：条目从 1 连续编号，PV 清单紧随其后（批次内唯一，满足幂等覆盖）。
 */
export function buildStagingRows(
  tables: ParsedTables,
  batchSeason: BatchSeason | null,
): StagingRowDraft[] {
  const entryTable = tables.entries ?? { headers: [], rows: [] };
  const entries = buildEntryRows(entryTable, batchSeason);
  const pvs = tables.pvList ? buildPvRows(tables.pvList, entries) : [];

  const total = entries.length + pvs.length;
  if (total > MAX_TOTAL_ROWS) {
    throw new Error(`单文件数据行超过 ${MAX_TOTAL_ROWS} 行上限`);
  }

  return [
    ...entries.map((r, i) => ({ ...r, rowNo: i + 1 })),
    ...pvs.map((r, i) => ({ ...r, rowNo: entries.length + i + 1 })),
  ];
}

/** 上传时的原始行 payload（存入 raw_row，供重新校验 / 详情展示） */
export function rawRowPayload(
  kind: "entry" | "pv",
  sourceFile: string,
  record: RawRecord,
): Record<string, unknown> {
  return { kind, source_file: sourceFile, record };
}

/** 从 raw_row payload 还原（重新校验用） */
export function parseRawRowPayload(payload: unknown): {
  kind: "entry" | "pv";
  sourceFile: string;
  record: RawRecord;
} | null {
  if (typeof payload !== "object" || payload === null) return null;
  const o = payload as Record<string, unknown>;
  const kind = o.kind === "pv" ? "pv" : o.kind === "entry" ? "entry" : null;
  if (!kind || typeof o.record !== "object" || o.record === null) return null;
  const record: RawRecord = {};
  for (const [k, v] of Object.entries(o.record as Record<string, unknown>)) {
    record[k] = v == null ? "" : String(v);
  }
  return { kind, sourceFile: String(o.source_file ?? ""), record };
}

/**
 * 重新校验：按已存的 raw_row 重建全部行（校验动作 / 跳过恢复共用）。
 * 按行号排序处理，保证去重与主 PV 归属的确定性与上传时一致。
 */
export function revalidateRows(
  payloads: { rowNo: number; raw: unknown }[],
  batchSeason: BatchSeason | null,
): StagingRowDraft[] {
  const parsed = payloads
    .map((p) => ({ rowNo: p.rowNo, ...parseRawRowPayload(p.raw) }))
    .filter((p): p is { rowNo: number; kind: "entry" | "pv"; sourceFile: string; record: RawRecord } =>
      Boolean(p.kind),
    );

  const entryRecords = parsed.filter((p) => p.kind === "entry");
  const pvRecords = parsed.filter((p) => p.kind === "pv");

  const entryTable: SheetTable = {
    headers: [...new Set(entryRecords.flatMap((p) => Object.keys(p.record)))],
    rows: entryRecords.map((p) => p.record),
  };
  const pvTable: SheetTable = {
    headers: [...new Set(pvRecords.flatMap((p) => Object.keys(p.record)))],
    rows: pvRecords.map((p) => p.record),
  };

  const entries = buildEntryRows(entryTable, batchSeason);
  const pvs = buildPvRows(pvTable, entries);

  const byKind = new Map<string, BuiltRow[]>();
  byKind.set("entry", entries);
  byKind.set("pv", pvs);

  return parsed.map((p) => {
    const list = byKind.get(p.kind) ?? [];
    const built = list.shift();
    return { ...built!, rowNo: p.rowNo };
  });
}
