import type { Metadata } from "next";
import { LensIcon } from "@/components/icons";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "后台登录",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <LensIcon className="h-9 w-9 text-sky-600" />
          <h1 className="text-xl font-extrabold tracking-tight text-neutral-900">
            DimLens 后台
          </h1>
          <p className="text-sm text-neutral-500">
            单管理员口令登录，仅限运维与数据校对使用
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
