// Bangumi 匹配与补全（设计稿第 6/7 节）：自动匹配 → 建议候选 → 人工确认；
// 补全原则「只补空字段与未锁定字段」——本阶段只生成 fills（提升入库时合并写 subject）。

import { bgmGetSubject, bgmSearchSubjects, type BgmSubject } from "@/lib/bangumi";

export const AUTO_CONFIRM_SCORE = 0.95; // 搜索命中 ≥ 此值自动确认
export const SUGGEST_MIN_SCORE = 0.4; // 低于此值不产生建议候选

export type BgmCandidate = {
  id: number;
  name: string;
  name_cn: string | null;
  image: string | null;
  date: string | null;
  eps: number | null;
  score: number;
};

export type BangumiState = {
  matched: boolean;
  bgm_id: number | null;
  bgm_name: string | null;
  bgm_name_cn: string | null;
  bgm_image: string | null;
  bgm_date: string | null;
  bgm_eps: number | null;
  by: "id" | "search" | "manual" | null;
  score: number | null;
  matched_at: string | null;
  completed_at: string | null;
  fills: Record<string, unknown> | null;
  suggestion: BgmCandidate | null;
  error: string | null;
};

export function emptyBangumiState(): BangumiState {
  return {
    matched: false,
    bgm_id: null,
    bgm_name: null,
    bgm_name_cn: null,
    bgm_image: null,
    bgm_date: null,
    bgm_eps: null,
    by: null,
    score: null,
    matched_at: null,
    completed_at: null,
    fills: null,
    suggestion: null,
    error: null,
  };
}

/** JSON 列安全还原 */
export function parseBangumiState(v: unknown): BangumiState | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.matched !== "boolean") return null;
  return { ...emptyBangumiState(), ...(o as Partial<BangumiState>) };
}

// ---- 名称相似度 ----

/** 归一化：全角→半角、小写、去空白与常见标点 */
function normName(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s'’\-·.。,，:：!！?？~〜()（）\[\]【】「」『』]+/g, "");
}

function eq(a: string, b: string): boolean {
  const na = normName(a);
  const nb = normName(b);
  return na.length > 0 && na === nb;
}

function contains(a: string, b: string): boolean {
  const na = normName(a);
  const nb = normName(b);
  return na.length >= 2 && nb.length >= 2 && (na.includes(nb) || nb.includes(na));
}

/** 行信息（原名/中文名/别名）与 Bangumi 条目打分：1 > 0.95 精确 > 0.7 包含 */
export function scoreMatch(
  row: { name?: string | null; name_cn?: string | null; aliases?: string[] | null },
  subject: { name: string; name_cn: string | null },
): number {
  const rowNames = [row.name, row.name_cn, ...(row.aliases ?? [])].filter(
    (x): x is string => Boolean(x),
  );
  const subjNames = [subject.name, subject.name_cn ?? ""].filter(Boolean);
  let best = 0;
  for (const r of rowNames) {
    for (const s of subjNames) {
      let sc = 0;
      if (eq(r, s)) sc = 1;
      else if (contains(r, s)) sc = 0.7;
      if (sc > best) best = sc;
    }
  }
  return best;
}

// ---- 补全（只补空字段） ----

export type EntryNormalized = {
  name?: string | null;
  name_cn?: string | null;
  aliases?: string[];
  cover_url?: string | null;
  hero_url?: string | null;
  date?: string | null;
  air_weekday?: number | null;
  air_time?: string | null;
  total_episodes?: number | null;
  medium?: string | null;
  studios?: string[];
  website?: string | null;
  bangumi_id?: number | null;
};

/** infobox 取值：value 可能是字符串 / {v}[{k,v}] 数组，取首值转字符串 */
function infoboxValue(
  infobox: { key: string; value: unknown }[] | undefined,
  keys: string[],
): string | null {
  if (!infobox) return null;
  for (const key of keys) {
    const item = infobox.find((i) => i.key === key || i.key === key.replace(/\s+/g, " "));
    if (!item) continue;
    const v = item.value;
    if (typeof v === "string" && v.trim()) return v.trim();
    if (Array.isArray(v) && v.length > 0) {
      const first = v[0] as { v?: unknown } | string;
      const s = typeof first === "string" ? first : String(first.v ?? "");
      if (s.trim()) return s.trim();
    }
  }
  return null;
}

function weekdayOf(date: string | null | undefined): number | null {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * 由 Bangumi 详情生成补全字段（fills）。
 * 收集表已有值的字段不覆盖（设计稿「只补空字段」原则）；
 * 评分 / 收藏 / 简介收集表没有，总是补。
 */
export function buildFills(
  subject: BgmSubject,
  normalized: EntryNormalized | null,
): Record<string, unknown> {
  const fills: Record<string, unknown> = {};
  const rowEmpty = (v: unknown) =>
    v == null || v === "" || (Array.isArray(v) && v.length === 0);

  if (rowEmpty(normalized?.name_cn) && subject.name_cn) fills.name_cn = subject.name_cn;
  if (rowEmpty(normalized?.cover_url)) {
    const img = subject.images?.common || subject.images?.large || subject.images?.medium;
    if (img) fills.cover_url = img;
  }
  if (rowEmpty(normalized?.date) && subject.date) fills.date = subject.date;
  if (rowEmpty(normalized?.air_weekday)) {
    const wd = weekdayOf(subject.date);
    if (wd != null) fills.air_weekday = wd;
  }
  if (rowEmpty(normalized?.total_episodes)) {
    const eps = subject.eps ?? subject.total_episodes;
    if (eps != null && eps > 0) fills.total_episodes = eps;
  }
  if (rowEmpty(normalized?.website)) {
    const site = infoboxValue(subject.infobox, ["官方网站", "官网"]);
    if (site) fills.website = site;
  }
  if (rowEmpty(normalized?.studios)) {
    const studio = infoboxValue(subject.infobox, ["动画制作", "制作公司", "制作"]);
    if (studio) fills.studios = studio.split(/[/、，,]/).map((s) => s.trim()).filter(Boolean);
  }
  if (subject.summary?.trim()) fills.summary = subject.summary.trim();
  if (subject.rating?.score != null) fills.rating_score = subject.rating.score;
  if (subject.rating?.total != null) fills.rating_total = subject.rating.total;
  if (subject.rating?.rank != null) fills.rating_rank = subject.rating.rank;
  if (subject.rating?.count && Object.keys(subject.rating.count).length > 0) {
    fills.rating_count = subject.rating.count;
  }
  if (subject.collection && Object.keys(subject.collection).length > 0) {
    fills.collection = subject.collection;
  }
  return fills;
}

function subjectImage(s: BgmSubject): string | null {
  return s.images?.small || s.images?.medium || s.images?.common || s.images?.large || null;
}

function candidateOf(s: BgmSubject, score: number): BgmCandidate {
  return {
    id: s.id,
    name: s.name,
    name_cn: s.name_cn ?? null,
    image: subjectImage(s),
    date: s.date ?? null,
    eps: s.eps ?? s.total_episodes ?? null,
    score,
  };
}

// ---- 匹配动作结果 ----

export type MatchOutcome = {
  state: BangumiState;
  note: string; // 写入 match_note 的人类可读说明
  score: number | null; // 写入 match_score
};

const nowIso = () => new Date().toISOString();

/** 按 Bangumi ID 直接匹配（收集表提供的 ID 优先级最高） */
export async function matchById(
  bgmId: number,
  normalized: EntryNormalized | null,
): Promise<MatchOutcome> {
  const subject = await bgmGetSubject(bgmId);
  if (!subject) {
    return {
      state: { ...emptyBangumiState(), error: `Bangumi ID ${bgmId} 不存在或已删除` },
      note: `Bangumi ID ${bgmId} 不存在`,
      score: null,
    };
  }
  const fills = buildFills(subject, normalized);
  return {
    state: {
      ...emptyBangumiState(),
      matched: true,
      bgm_id: subject.id,
      bgm_name: subject.name,
      bgm_name_cn: subject.name_cn ?? null,
      bgm_image: subjectImage(subject),
      bgm_date: subject.date ?? null,
      bgm_eps: subject.eps ?? subject.total_episodes ?? null,
      by: "id",
      score: 1,
      matched_at: nowIso(),
      completed_at: nowIso(),
      fills,
    },
    note: "按 Bangumi ID 直接匹配",
    score: 1,
  };
}

/** 搜索匹配：返回精确命中（自动确认）或建议候选 */
export async function matchBySearch(
  normalized: EntryNormalized | null,
): Promise<MatchOutcome> {
  const keywords = [normalized?.name, normalized?.name_cn].filter(
    (x): x is string => Boolean(x && x.trim()),
  );

  let best: { subject: BgmSubject; score: number } | null = null;
  for (const kw of keywords) {
    let list: BgmSubject[];
    try {
      list = await bgmSearchSubjects(kw.trim(), 10);
    } catch {
      return {
        state: { ...emptyBangumiState(), error: "Bangumi 搜索请求失败，请稍后重试" },
        note: "搜索请求失败",
        score: null,
      };
    }
    for (const s of list) {
      const score = scoreMatch(normalized ?? {}, s);
      if (!best || score > best.score) best = { subject: s, score };
    }
    if (best && best.score >= 1) break; // 精确命中即止
  }

  if (!best || best.score < SUGGEST_MIN_SCORE) {
    return {
      state: {
        ...emptyBangumiState(),
        error: `搜索「${keywords[0] ?? ""}」无接近候选`,
      },
      note: "搜索无接近候选",
      score: null,
    };
  }

  if (best.score >= AUTO_CONFIRM_SCORE) {
    const subject = await bgmGetSubject(best.subject.id); // 搜索结果是 slim，拉详情补全
    if (!subject) {
      return {
        state: { ...emptyBangumiState(), error: `候选 #${best.subject.id} 详情获取失败` },
        note: "候选详情获取失败",
        score: null,
      };
    }
    const fills = buildFills(subject, normalized);
    return {
      state: {
        ...emptyBangumiState(),
        matched: true,
        bgm_id: subject.id,
        bgm_name: subject.name,
        bgm_name_cn: subject.name_cn ?? null,
        bgm_image: subjectImage(subject),
        bgm_date: subject.date ?? null,
        bgm_eps: subject.eps ?? subject.total_episodes ?? null,
        by: "search",
        score: best.score,
        matched_at: nowIso(),
        completed_at: nowIso(),
        fills,
      },
      note:
        best.score >= 1
          ? "搜索名称精确命中（自动确认）"
          : `搜索归一化命中（相似度 ${best.score.toFixed(2)}，自动确认）`,
      score: best.score,
    };
  }

  return {
    state: {
      ...emptyBangumiState(),
      suggestion: candidateOf(best.subject, best.score),
      error: null,
    },
    note: `建议候选「${best.subject.name_cn || best.subject.name}」(#${best.subject.id}，相似度 ${best.score.toFixed(2)})`,
    score: best.score,
  };
}

/** 人工确认（搜索结果 / 建议候选 / 手动输入 ID）：拉详情并补全 */
export async function matchConfirm(
  bgmId: number,
  normalized: EntryNormalized | null,
  by: "search" | "manual",
  score: number | null,
): Promise<MatchOutcome> {
  const subject = await bgmGetSubject(bgmId);
  if (!subject) {
    return {
      state: { ...emptyBangumiState(), error: `Bangumi ID ${bgmId} 不存在或已删除` },
      note: `Bangumi ID ${bgmId} 不存在`,
      score: null,
    };
  }
  const fills = buildFills(subject, normalized);
  return {
    state: {
      ...emptyBangumiState(),
      matched: true,
      bgm_id: subject.id,
      bgm_name: subject.name,
      bgm_name_cn: subject.name_cn ?? null,
      bgm_image: subjectImage(subject),
      bgm_date: subject.date ?? null,
      bgm_eps: subject.eps ?? subject.total_episodes ?? null,
      by,
      score: score ?? 1,
      matched_at: nowIso(),
      completed_at: nowIso(),
      fills,
    },
    note: `人工确认匹配「${subject.name_cn || subject.name}」(#${subject.id})`,
    score: score ?? 1,
  };
}

/** 重新补全：保持匹配关系，仅重拉详情刷新 fills；note 沿用 currentNote */
export async function refreshCompletion(
  state: BangumiState,
  normalized: EntryNormalized | null,
  currentNote: string | null,
): Promise<MatchOutcome | null> {
  if (!state.matched || state.bgm_id == null) return null;
  const subject = await bgmGetSubject(state.bgm_id);
  if (!subject) {
    return {
      state: { ...state, error: `Bangumi ID ${state.bgm_id} 详情获取失败` },
      note: currentNote ?? "详情获取失败",
      score: state.score,
    };
  }
  return {
    state: {
      ...state,
      bgm_name: subject.name,
      bgm_name_cn: subject.name_cn ?? null,
      bgm_image: subjectImage(subject),
      bgm_date: subject.date ?? null,
      bgm_eps: subject.eps ?? subject.total_episodes ?? null,
      completed_at: nowIso(),
      fills: buildFills(subject, normalized),
      error: null,
    },
    note: currentNote ?? "人工确认匹配",
    score: state.score,
  };
}
