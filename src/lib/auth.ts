// 管理员鉴权（Node runtime 专用，argon2 为原生模块）
import { verify } from "@node-rs/argon2";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, signSession, verifySession } from "./session";

const ARGON2_OPTS = { memorySize: 19456, tCost: 2, parallelism: 1 }; // OWASP 推荐

export async function isAdminAuthed(): Promise<boolean> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdminAuthed())) redirect("/admin/login");
}

// 防时序侧信道：哈希缺失/未配置时也对固定哑哈希做一次验证
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$ZGltbGVuc2R1bW15c2FsdA$3q2+7wKJhEoNHFzXdq1cV1G0DlYQn9xOeGkZ4SmhL1I";

/** 校验管理员口令；未配置 ADMIN_PASSWORD_HASH 时恒为 false */
export async function verifyAdminPassword(password: string): Promise<boolean> {
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  if (!passwordHash) {
    await verify(DUMMY_HASH, password, ARGON2_OPTS).catch(() => {});
    return false;
  }
  return verify(passwordHash, password, ARGON2_OPTS).catch(() => false);
}

export async function createSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, await signSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

// ---- 登录限流：按 IP+UA 指纹，10 分钟窗口内 5 次失败即锁定 ----
// 单管理员自用场景，进程内 Map 足够；多实例部署时应换共享存储。

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;
const buckets = new Map<string, { count: number; resetAt: number }>();

async function clientFingerprint(): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  const ua = h.get("user-agent") ?? "";
  return createHash("sha256").update(`${ip}|${ua}`).digest("hex");
}

export async function checkRateLimit(): Promise<{ locked: boolean; retryAfterSec: number }> {
  const key = await clientFingerprint();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= Date.now() || bucket.count < MAX_FAILURES) {
    return { locked: false, retryAfterSec: 0 };
  }
  return {
    locked: true,
    retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000)),
  };
}

export async function recordLoginFailure(): Promise<void> {
  const key = await clientFingerprint();
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  bucket.count += 1;
}

export function clearLoginFailures(): void {
  buckets.clear();
}
