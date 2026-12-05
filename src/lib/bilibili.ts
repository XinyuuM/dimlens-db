// B 站公开接口客户端：链接/BV 号解析 + 视频信息拉取（免 Cookie 的 view 接口）
// 国内直连（fetch 默认不走代理）；模块级 300ms 间隔限速

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

let lastCallAt = 0;

/** 模块级限速：相邻两次 API 调用间隔 ≥ 300ms */
async function throttle() {
  const wait = lastCallAt + 300 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCallAt = Date.now();
}

/**
 * 解析用户输入的 B 站链接 / BV 号 / av 号。
 * 支持：BV 号裸串、av 号裸串、bilibili.com 视频 URL、b23.tv 短链（跟随跳转）。
 */
export async function parseBilibiliLink(
  input: string,
): Promise<{ videoId: string } | null> {
  const t = input.trim();
  if (!t) return null;

  // 短链：先展开再提取
  if (/^https?:\/\/(www\.)?b23\.tv\//i.test(t)) {
    try {
      const res = await fetch(t, {
        redirect: "follow",
        signal: AbortSignal.timeout(10_000),
        headers: { "User-Agent": UA },
      });
      return extractVideoId(res.url);
    } catch {
      return null;
    }
  }
  return extractVideoId(t);
}

function extractVideoId(input: string): { videoId: string } | null {
  const bv = input.match(/BV[0-9A-Za-z]{8,12}/);
  if (bv) return { videoId: bv[0] };
  const av = input.match(/av(\d{1,15})/i);
  if (av) return { videoId: `av${av[1]}` };
  return null;
}

export type BilibiliVideo = {
  bvid: string;
  aid: string;
  title: string;
  cover: string | null;
  uploaderMid: string | null;
  uploaderName: string | null;
  publishedAt: Date | null;
  durationSec: number | null;
};

/** 拉取视频信息（view 接口）。videoId 支持 BV 号或 av 号 */
export async function biliGetVideo(videoId: string): Promise<BilibiliVideo> {
  await throttle();
  const query = videoId.startsWith("BV")
    ? `bvid=${encodeURIComponent(videoId)}`
    : `aid=${videoId.replace(/^av/i, "")}`;
  const res = await fetch(`https://api.bilibili.com/x/web-interface/view?${query}`, {
    headers: { "User-Agent": UA, Referer: "https://www.bilibili.com/" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`B 站接口请求失败（HTTP ${res.status}）`);
  const json = (await res.json()) as {
    code: number;
    message?: string;
    data?: {
      bvid: string;
      aid: number;
      title: string;
      pic?: string;
      owner?: { mid?: number; name?: string };
      pubdate?: number;
      duration?: number;
    } | null;
  };
  if (json.code !== 0 || !json.data) {
    throw new Error(`B 站接口返回错误：${json.message ?? `code ${json.code}`}`);
  }
  const d = json.data;
  return {
    bvid: d.bvid,
    aid: String(d.aid),
    title: d.title,
    cover: d.pic ?? null,
    uploaderMid: d.owner?.mid != null ? String(d.owner.mid) : null,
    uploaderName: d.owner?.name ?? null,
    publishedAt: d.pubdate ? new Date(d.pubdate * 1000) : null,
    durationSec: d.duration ?? null,
  };
}
