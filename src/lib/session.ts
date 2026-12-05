// 管理员会话令牌：HMAC-SHA256 签名的 {payload}.{signature}（base64url）
// 仅用 Web Crypto 实现，Edge middleware 与 Node server actions 均可使用。

const SESSION_COOKIE = "dl_session";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 天，期间不滑动续期

export { SESSION_COOKIE, SESSION_TTL_SECONDS };

type SessionPayload = { v: 1; exp: number };

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET 未配置或长度不足 32 字节");
  }
  return secret;
}

function bytesToBase64url(bytes: Uint8Array<ArrayBuffer>): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const buf = new ArrayBuffer(bin.length);
  const arr = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** 签发会话令牌 */
export async function signSession(): Promise<string> {
  const payload: SessionPayload = {
    v: 1,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const body = bytesToBase64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), new TextEncoder().encode(body));
  return `${body}.${bytesToBase64url(new Uint8Array(sig))}`;
}

/** 校验会话令牌：签名正确且未过期返回 true */
export async function verifySession(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return false;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      base64urlToBytes(sig),
      new TextEncoder().encode(body),
    );
    if (!valid) return false;
    const payload = JSON.parse(new TextDecoder().decode(base64urlToBytes(body))) as SessionPayload;
    return payload.v === 1 && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

/** 仅允许站内相对路径，防开放重定向 */
export function safeNextPath(next: string | undefined | null, fallback = "/admin"): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return fallback;
}
