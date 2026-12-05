import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdminAuthed } from "@/lib/auth";
import { safeNextPath } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "登录" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await isAdminAuthed()) redirect(safeNextPath(next));

  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-5">
      <LoginForm next={safeNextPath(next)} />
    </div>
  );
}
