"use server";

import { redirect } from "next/navigation";
import {
  checkRateLimit,
  clearLoginFailures,
  createSessionCookie,
  recordLoginFailure,
  verifyAdminPassword,
} from "@/lib/auth";
import { safeNextPath } from "@/lib/session";

export type LoginState = { error?: string };

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const password = String(formData.get("password") ?? "");

  const { locked, retryAfterSec } = await checkRateLimit();
  if (locked) {
    return {
      error: `尝试次数过多，请约 ${Math.ceil(retryAfterSec / 60)} 分钟后再试`,
    };
  }
  if (!password) return { error: "请输入管理员口令" };

  const ok = await verifyAdminPassword(password);
  if (!ok) {
    await recordLoginFailure();
    return { error: "口令不正确" };
  }

  clearLoginFailures();
  await createSessionCookie();
  redirect(next);
}
