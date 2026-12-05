// 后台单管理员会话：口令派生 token（口令不落 cookie），仅依赖 Web Crypto，
// 可同时被 src/proxy.ts（edge）与 server actions（node）使用。

export const ADMIN_COOKIE = "dimlens_admin_session";
const TOKEN_PREFIX = "dimlens-admin-session-v1";

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 会话 token = SHA-256(口令 + 前缀)：口令变更即全员登出 */
export function sessionToken(): Promise<string> {
  return sha256Hex(`${process.env.ADMIN_PASSCODE ?? ""}::${TOKEN_PREFIX}`);
}

/** 定长恒时比较，避免逐字节短路 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  return timingSafeEqualStr(token, await sessionToken());
}

// ============ 登录失败限流（进程内存版，单管理员场景足够） ============

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;

const buckets = new Map<string, { count: number; resetAt: number }>();

function sweep(now: number) {
  for (const [key, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(key);
  }
}

/** 超过限流阈值返回 true（应拒绝尝试） */
export function isRateLimited(key: string): boolean {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key);
  return b != null && b.count >= MAX_FAILURES && b.resetAt > now;
}

export function recordFailure(key: string) {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key);
  if (b == null || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    b.count += 1;
  }
}

export function clearFailures(key: string) {
  buckets.delete(key);
}
