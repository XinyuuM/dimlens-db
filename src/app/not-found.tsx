import Image from "next/image";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-gutter flex flex-col items-center py-24 max-md:py-16">
      <Image
        src="/404-haku.png"
        alt=""
        width={512}
        height={475}
        priority
        className="mb-2 w-36 max-md:w-28"
      />
      <p className="text-[clamp(2.5rem,2rem+2vw,4rem)] font-medium tracking-[-0.02em] text-text-emphasis">
        404
      </p>
      <p className="mt-3 text-sm text-text-secondary">页面不存在，或内容尚未发布。</p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/"
          className="rounded-full bg-primary-100 px-4 py-1.5 text-sm font-medium text-secondary-100 transition-opacity duration-short ease-curve-a hover:opacity-85 motion-reduce:transition-none"
        >
          返回首页
        </Link>
        <Link
          href="/search"
          className="rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
        >
          搜索番剧
        </Link>
      </div>
    </div>
  );
}
