// 收集表解析与归一化（§8.4）：xlsx「条目 / PV清单」两 Sheet，或条目 CSV + PV CSV 两文件。
// 只读单元格值，≤10MB、≤2000 行；必填仅「原名、类型」。
import "server-only";
import * as XLSX from "xlsx";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 2000;

export type PvHint = {
  title: string;
  type: string;
  video_id: string;
  source: "bilibili" | "youtube";
  url: string | null;
  label: string | null;
  sequence_no: number | null;
};

export type NormalizedRow = {
  name: string;
  name_cn: string | null;
  medium: string;
  date: string | null; // YYYY-MM-DD
  eps: number | null;
  total_episodes: number | null;
  platform: string | null;
  cover_url: string | null;
  hero_url: string | null;
  bangumi_id: number | null;
  summary: string | null;
  studio: string | null;
  aliases: string[];
  air_weekday: number | null;
  air_time: string | null; // HH:mm
  note: string | null;
  pv_hints: PvHint[];
};

export type ParsedRow = { rowNo: number; raw: Record<string, unknown>; normalized: NormalizedRow | null };
export type ParsedError = { code: string; message: string };

export type ParseResult =
  | { ok: true; rows: ParsedRow[] }
  | { ok: false; message: string };

const MEDIUM_CN: Record<string, string> = {
  tv: "tv",
  "tv动画": "tv",
  剧场版: "movie",
  movie: "movie",
  电影: "movie",
  ova: "ova",
  ona: "ona",
  特别篇: "special",
  special: "special",
  sp: "special",
  其他: "other",
  other: "other",
};

const PV_TYPE_CN: Record<string, string> = {
  pv: "pv",
  预告: "pv",
  teaser: "teaser",
  cm: "cm",
  广告: "cm",
  ncop: "ncop",
  nced: "nced",
  访谈: "interview",
  interview: "interview",
  特番: "special",
  其他: "other",
  other: "other",
};

const WEEKDAY_CN: Record<string, number> = {
  周一: 1, 周二: 2, 周三: 3, 周四: 4, 周五: 5, 周六: 6, 周日: 7,
  星期一: 1, 星期二: 2, 星期三: 3, 星期四: 4, 星期五: 5, 星期六: 6, 星期日: 7,
};

/** 从单元格值提取文本 */
function cellText(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

/**
 * 解析别名单元格：常规「、|，；换行」分隔文本之外，兼容收集表偶发的
 * Python dict 序列化片段（如 [{'v': '神渣☆偶像'}, {'v': 'Kami Kuzu☆Idol'}]，
 * 源自 AI 抓取 Bangumi infobox 时未展开结构），提取每个 dict 的 v 值作别名。
 */
function parseAliases(raw: string): string[] {
  if (!raw) return [];
  const out: string[] = [];
  const dictRe = /\{[^{}]*'v'\s*:\s*'((?:[^'\\]|\\.)*)'[^{}]*\}/g;
  let m: RegExpExecArray | null;
  while ((m = dictRe.exec(raw)) !== null) {
    const v = m[1].replace(/\\'/g, "'").trim();
    if (v) out.push(v);
  }
  const rest = raw.replace(/\[\s*\{[^{}]*'v'[\s\S]*?\}\s*(,\s*\{[^{}]*'v'[^{}]*\}\s*)*\]/g, "、");
  for (const seg of rest.split(/[、|｜,，;；\n]/)) {
    const a = seg.trim();
    if (a) out.push(a);
  }
  return [...new Set(out)];
}

/** Excel 日期（序列号 / Date / 字符串）→ YYYY-MM-DD */
function cellDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(s)) {
    const [y, m, d] = s.split("/").map(Number);
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const num = Number(s);
  if (Number.isFinite(num) && num > 20000 && num < 80000) {
    // Excel 序列号（1900 起算）
    const d = new Date(Date.UTC(1899, 11, 30) + num * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function cellInt(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).trim());
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** BVID / YouTube ID / 完整链接 → (source, videoId) */
function parseVideoId(raw: string): { source: "bilibili" | "youtube"; videoId: string } | null {
  const s = raw.trim();
  if (!s) return null;
  const bvid = s.match(/(BV[0-9A-Za-z]{10})/);
  if (bvid) return { source: "bilibili", videoId: bvid[1] };
  const yt =
    s.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([0-9A-Za-z_-]{11})/) ??
    s.match(/^([0-9A-Za-z_-]{11})$/);
  if (yt) return { source: "youtube", videoId: yt[1] };
  return null;
}

/** 行对象（表头 → 值）→ normalized；返回 null 表示整行无可识别内容 */
function normalizeRow(raw: Record<string, unknown>): NormalizedRow | null {
  const get = (...keys: string[]): unknown => {
    for (const k of keys) {
      const v = raw[k];
      if (v != null && String(v).trim() !== "") return v;
    }
    return null;
  };

  const name = cellText(get("原名", "name", "名称"));
  const mediumRaw = cellText(get("类型", "medium")).toLowerCase();
  const medium = MEDIUM_CN[mediumRaw] ?? MEDIUM_CN[cellText(get("类型", "medium"))] ?? mediumRaw;
  if (!name && !medium) return null;

  const aliasesRaw = cellText(get("别名", "aliases"));
  const airTimeRaw = cellText(get("放送时间", "air_time"));
  const airTime = /^\d{1,2}:\d{2}$/.test(airTimeRaw)
    ? airTimeRaw.padStart(5, "0")
    : null;

  const weekdayRaw = cellText(get("每周星期", "放送星期", "air_weekday"));
  const weekdayNum = cellInt(weekdayRaw);
  const airWeekday =
    weekdayNum && weekdayNum >= 1 && weekdayNum <= 7
      ? weekdayNum
      : WEEKDAY_CN[weekdayRaw] ?? null;

  return {
    name,
    name_cn: cellText(get("中文名", "name_cn")) || null,
    medium,
    date: cellDate(get("首播日期", "date", "放送开始日期")),
    eps: cellInt(get("话数", "eps")),
    total_episodes: cellInt(get("总话数", "total_episodes")),
    platform: cellText(get("平台", "platform")) || null,
    cover_url: cellText(get("封面", "cover_url", "封面URL")) || null,
    hero_url: cellText(get("大图", "hero_url", "大图URL")) || null,
    bangumi_id: cellInt(get("Bangumi ID", "bangumi_id", "bgm_id")),
    summary: cellText(get("简介", "summary")) || null,
    studio: cellText(get("制作", "studio", "制作公司")) || null,
    aliases: parseAliases(aliasesRaw),
    air_weekday: airWeekday,
    air_time: airTime,
    note: cellText(get("备注", "note")) || null,
    pv_hints: [],
  };
}

function normalizePvRow(raw: Record<string, unknown>): PvHint | ParsedError {
  const get = (...keys: string[]): unknown => {
    for (const k of keys) {
      const v = raw[k];
      if (v != null && String(v).trim() !== "") return v;
    }
    return null;
  };
  const title = cellText(get("标题", "title"));
  const videoRaw = cellText(get("视频地址", "视频", "video", "url"));
  const vid = parseVideoId(videoRaw);
  if (!vid) return { code: "pv_invalid_video", message: `无法识别视频地址：${videoRaw || "（空）"}` };
  const typeRaw = cellText(get("类型", "type")).toLowerCase();
  const type = PV_TYPE_CN[typeRaw] ?? PV_TYPE_CN[cellText(get("类型", "type"))] ?? "other";
  return {
    title: title || vid.videoId,
    type,
    video_id: vid.videoId,
    source: vid.source,
    url: /^https?:\/\//.test(videoRaw) ? videoRaw : null,
    label: cellText(get("说明", "label")) || null,
    sequence_no: cellInt(get("序号", "sequence_no")),
  };
}

/** 解析 xlsx（条目 + PV清单 两 Sheet） */
export function parseXlsx(buf: Buffer): ParseResult {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  } catch {
    return { ok: false, message: "无法解析文件，请上传有效的 .xlsx 文件。" };
  }
  const entrySheet = wb.Sheets["条目"];
  if (!entrySheet) {
    return { ok: false, message: "缺少「条目」Sheet（需包含表头：原名、类型等）。" };
  }
  const entryJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(entrySheet, { defval: null });
  if (entryJson.length > MAX_ROWS) {
    return { ok: false, message: `条目行数超过上限（${MAX_ROWS} 行）。` };
  }
  const pvSheet = wb.Sheets["PV清单"];
  const pvJson = pvSheet
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(pvSheet, { defval: null })
    : [];

  return assemble(entryJson, pvJson);
}

/** 解析条目 CSV */
export function parseCsv(buf: Buffer): ParseResult {
  let json: Record<string, unknown>[];
  try {
    const wb = XLSX.read(buf, { type: "buffer", raw: false });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  } catch {
    return { ok: false, message: "无法解析 CSV 文件。" };
  }
  if (json.length > MAX_ROWS) return { ok: false, message: `行数超过上限（${MAX_ROWS} 行）。` };
  return assemble(json, []);
}

/** 解析 PV 清单 CSV，返回 hints + 孤儿行错误（按行号） */
export function parsePvCsv(buf: Buffer): { hints: PvHint[]; orphans: string[] } {
  let json: Record<string, unknown>[] = [];
  try {
    const wb = XLSX.read(buf, { type: "buffer", raw: false });
    json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: null });
  } catch {
    return { hints: [], orphans: ["PV 清单 CSV 无法解析"] };
  }
  const hints: PvHint[] = [];
  const orphans: string[] = [];
  for (const raw of json) {
    const host = cellText(raw["条目原名"] ?? raw["原名"]);
    const bgm = cellInt(raw["Bangumi ID"] ?? raw["bangumi_id"]);
    const hint = normalizePvRow(raw);
    if ("code" in hint) {
      orphans.push(`「${host || "?"}」：${hint.message}`);
      continue;
    }
    if (host) (hint as PvHint & { _host?: string })._host = host;
    else if (bgm) (hint as PvHint & { _bgm?: number })._bgm = bgm;
    else {
      orphans.push(`「${hint.title}」：缺少宿主条目（条目原名 / Bangumi ID）`);
      continue;
    }
    hints.push(hint as PvHint);
  }
  return { hints, orphans };
}

/** 组装：条目行 + PV hints 按宿主并入；孤儿 PV 行单独生成 invalid 行 */
function assemble(
  entryJson: Record<string, unknown>[],
  pvJson: Record<string, unknown>[],
): ParseResult {
  const rows: ParsedRow[] = [];
  let rowNo = 0;
  for (const raw of entryJson) {
    rowNo += 1;
    const normalized = normalizeRow(raw);
    if (!normalized) continue; // 整行空白
    rows.push({ rowNo, raw, normalized });
  }
  if (rows.length === 0) {
    return { ok: false, message: "「条目」Sheet 中没有可识别的数据行（必填列：原名、类型）。" };
  }

  // PV 行并入宿主（按原名 / Bangumi ID）
  for (const raw of pvJson) {
    const host = cellText(raw["条目原名"] ?? raw["原名"]);
    const bgm = cellInt(raw["Bangumi ID"] ?? raw["bangumi_id"]);
    const hint = normalizePvRow(raw);
    if ("code" in hint) {
      rows.push({
        rowNo: 0, // 孤儿 PV 行统一编号为 0 起（负数区），避免覆盖条目行
        raw,
        normalized: null,
      });
      continue;
    }
    const hostRow =
      rows.find((r) => r.normalized && host && r.normalized.name === host) ??
      rows.find((r) => r.normalized && bgm && r.normalized.bangumi_id === bgm);
    if (hostRow?.normalized) {
      hostRow.normalized.pv_hints.push(hint);
    } else {
      rows.push({ rowNo: 0, raw, normalized: null });
    }
  }

  // 孤儿 / 未匹配 PV 行重新编号到尾部，并标记 pv_orphan
  let orphanNo = 100000;
  for (const r of rows) {
    if (r.rowNo === 0) {
      r.rowNo = orphanNo++;
      (r as ParsedRow & { orphan?: boolean }).orphan = true;
    }
  }

  return { ok: true, rows };
}

/** 行级校验（validateBatch 用）：必填 / 枚举 / URL / 日期 / 整数 */
export function validateNormalized(n: NormalizedRow): ParsedError[] {
  const errors: ParsedError[] = [];
  if (!n.name) errors.push({ code: "required", message: "必填列缺失：原名" });
  if (!n.medium || !(n.medium in MEDIUM_LABEL_SET)) {
    errors.push({ code: "enum", message: `类型无效：${n.medium || "（空）"}（允许 tv / movie / ova / ona / special / other 或中文）` });
  }
  for (const [label, url] of [
    ["封面", n.cover_url],
    ["大图", n.hero_url],
  ] as const) {
    if (url && !/^https?:\/\/\S+$/.test(url)) {
      errors.push({ code: "url", message: `${label} URL 无效：${url}` });
    }
  }
  if (n.date && !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) {
    errors.push({ code: "date", message: `首播日期无法解析：${n.date}` });
  }
  if (n.air_weekday == null && n.air_time) {
    // 时间有值但星期无效不阻塞（未定档分组）；仅提示
  }
  return errors;
}

const MEDIUM_LABEL_SET: Record<string, true> = {
  tv: true,
  movie: true,
  ova: true,
  ona: true,
  special: true,
  other: true,
};
