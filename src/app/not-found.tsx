import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-24 text-center">
      <p className="text-4xl font-extrabold text-sky-600">404</p>
      <p className="text-sm text-neutral-500">
        页面不存在或条目尚未发布。
      </p>
      <Link
        href="/"
        className="rounded-full bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
      >
        返回首页
      </Link>
    </div>
  );
}
