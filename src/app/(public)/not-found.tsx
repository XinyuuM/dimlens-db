import Image from "next/image";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-gutter py-16">
      <Image
        src="/404-haku.png"
        alt=""
        width={512}
        height={475}
        priority
        className="w-32 max-md:w-24"
      />
      <p className="mt-4 text-4xl font-medium tracking-[-0.02em] text-text-emphasis">404</p>
      <p className="mt-3 text-sm text-text-secondary">页面不存在，或内容尚未发布。</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full border border-hairline px-4 py-1.5 text-sm text-text-secondary transition-colors duration-short ease-curve-a hover:bg-primary-4 hover:text-text-emphasis motion-reduce:transition-none"
      >
        返回首页
      </Link>
    </div>
  );
}
