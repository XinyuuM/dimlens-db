"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  ADMIN_COOKIE,
  clearFailures,
  isRateLimited,
  recordFailure,
  sessionToken,
  timingSafeEqualStr,
  verifySessionToken,
} from "@/lib/admin-auth";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 天

async function clientKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip || "local";
}

export type LoginState = { error?: string };

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const passcode = String(formData.get("passcode") ?? "");
  const key = await clientKey();

  if (isRateLimited(key)) {
    return { error: "失败次数过多，请 10 分钟后再试" };
  }

  const expected = process.env.ADMIN_PASSCODE ?? "";
  if (!expected) {
    return { error: "服务端未配置 ADMIN_PASSCODE，无法登录" };
  }
  if (!passcode || !timingSafeEqualStr(passcode, expected)) {
    recordFailure(key);
    return { error: "口令错误" };
  }

  clearFailures(key);
  const store = await cookies();
  store.set(ADMIN_COOKIE, await sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/admin");
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

export type CreateBatchState = { error?: string; ok?: boolean };

export async function createBatchAction(
  _prev: CreateBatchState,
  formData: FormData,
): Promise<CreateBatchState> {
  const store = await cookies();
  if (!(await verifySessionToken(store.get(ADMIN_COOKIE)?.value))) {
    redirect("/admin/login");
  }

  const seasonId = String(formData.get("seasonId") ?? "");
  const filename = String(formData.get("filename") ?? "").trim();
  const sourceRaw = String(formData.get("source") ?? "manual");

  let seasonBigInt: bigint;
  try {
    seasonBigInt = BigInt(seasonId);
  } catch {
    return { error: "请选择季度" };
  }
  const season = await prisma.season.findUnique({
    where: { id: seasonBigInt },
    select: { id: true },
  });
  if (!season) return { error: "季度不存在" };

  const source =
    sourceRaw === "ai" || sourceRaw === "mixed" ? sourceRaw : "manual";

  await prisma.importBatch.create({
    data: {
      seasonId: seasonBigInt,
      filename: filename || null,
      source,
      status: "created",
      operator: "admin",
    },
  });

  revalidatePath("/admin/import");
  revalidatePath("/admin");
  return { ok: true };
}
