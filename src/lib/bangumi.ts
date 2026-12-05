// Bangumi API v0 客户端（api.bgm.tv）：仅后台匹配 / 同步脚本使用，页面运行时不请求第三方。
// 规范同 scripts/sync/lib/http.mjs：串行限速、超时、429/5xx 退避重试、固定 UA。
// 网络说明：api.bgm.tv 直连可能被墙，Node fetch 不走系统代理，
// 故配置了 HTTPS_PROXY / HTTP_PROXY 时经 undici ProxyAgent 出网。

import { ProxyAgent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from "undici";

const API_BASE = "https://api.bgm.tv";
const UA = process.env.BANGUMI_UA ?? "DimLens/0.1 (contact@example.com)";
const MIN_INTERVAL_MS = Number(process.env.BANGUMI_MIN_INTERVAL_MS ?? 500);
const TIMEOUT_MS = Number(process.env.BANGUMI_TIMEOUT_MS ?? 10000);
const MAX_RETRIES = 3;

const PROXY_URL =
  process.env.HTTPS_PROXY ??
  process.env.https_proxy ??
  process.env.HTTP_PROXY ??
  process.env.http_proxy ??
  null;
const dispatcher = PROXY_URL ? new ProxyAgent(PROXY_URL) : undefined;

export type BgmImages = {
  small?: string;
  medium?: string;
  large?: string;
  common?: string;
};

export type BgmSubject = {
  id: number;
  type: number;
  name: string;
  name_cn: string | null;
  summary?: string | null;
  date?: string | null;
  images?: BgmImages | null;
  eps?: number | null;
  total_episodes?: number | null;
  platform?: string | null;
  rating?: {
    rank?: number | null;
    total?: number | null;
    count?: Record<string, number> | null;
    score?: number | null;
  } | null;
  collection?: Record<string, number> | null;
  infobox?: { key: string; value: unknown }[];
};

class BgmHttpError extends Error {
  statusCode: number | undefined;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

const retryable = (status: number | undefined) =>
  status == null || status === 429 || status >= 500;

// 模块级串行队列 + 最小间隔（同 http.mjs，多请求不并发轰炸 API）
let chain: Promise<unknown> = Promise.resolve();
let lastAt = 0;

async function once(path: string, init?: RequestInit): Promise<unknown> {
  const res = await undiciFetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...init?.headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    dispatcher,
  } as UndiciRequestInit);
  if (res.status === 404) throw new BgmHttpError(`HTTP 404: ${path}`, 404);
  if (!res.ok) throw new BgmHttpError(`HTTP ${res.status}: ${path}`, res.status);
  return res.json();
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const gap = MIN_INTERVAL_MS - (Date.now() - lastAt);
  if (gap > 0) await new Promise((r) => setTimeout(r, gap));
  let lastErr: unknown;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    lastAt = Date.now();
    try {
      return await once(path, init);
    } catch (err) {
      lastErr = err;
      const status =
        err instanceof BgmHttpError ? err.statusCode : undefined;
      if (!retryable(status)) throw err;
      if (attempt < MAX_RETRIES - 1) {
        await new Promise((r) => setTimeout(r, 2 ** attempt * 1000));
      }
    }
  }
  throw lastErr;
}

function enqueue(path: string, init?: RequestInit): Promise<unknown> {
  const task = request(path, init);
  chain = chain.then(() => task.catch(() => {}));
  return task;
}

/** 条目详情；不存在返回 null */
export async function bgmGetSubject(id: number): Promise<BgmSubject | null> {
  try {
    return (await enqueue(`/v0/subjects/${id}`)) as BgmSubject;
  } catch (err) {
    if (err instanceof BgmHttpError && err.statusCode === 404) return null;
    throw err;
  }
}

/** 按关键词搜索动画条目（type=2），返回 slim 列表 */
export async function bgmSearchSubjects(
  keyword: string,
  limit = 10,
): Promise<BgmSubject[]> {
  const body = JSON.stringify({
    keyword,
    filter: { type: [2] },
    limit,
  });
  const res = (await enqueue("/v0/search/subjects", {
    method: "POST",
    body,
  })) as { data?: BgmSubject[] } | BgmSubject[];
  const list = Array.isArray(res) ? res : (res.data ?? []);
  return list.filter((s) => typeof s?.id === "number");
}
