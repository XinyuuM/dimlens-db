import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = {
  title: "关于我们",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="container-gutter py-10 max-md:py-6">
      <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
        关于我们
      </h1>

      {/* 宣言：Hakufox 是什么 */}
      <div className="mt-10 grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_18rem] max-md:mt-8">
        <div>
          <p className="text-[clamp(1.375rem,1.15rem+1.3vw,2.25rem)] font-medium leading-snug tracking-[-0.02em] text-text-emphasis">
            Hakufox（雪狐）是一个 ACGN 文化研究小组。
          </p>
          <p className="mt-2 text-[clamp(1.375rem,1.15rem+1.3vw,2.25rem)] font-medium leading-snug tracking-[-0.02em] text-text-secondary">
            由动画（Anime）开始，不止于动画。
          </p>
        </div>

        <Image
          src="/about-hakufox.png"
          alt="Hakufox（雪狐）的 Q 版形象"
          width={640}
          height={640}
          priority
          className="w-36 justify-self-start rounded-full md:w-full md:justify-self-end"
        />
      </div>

      <div className="mt-10 max-w-160 space-y-8 text-sm leading-relaxed text-text-secondary max-md:mt-8">
        <p className="mt-3">
          以ACG(Anime/Comic/Galgame)为核心，逐步延伸至亚文化研究、社会洞察等更广阔的领域。用数据的严谨与评论的温度，记录这个时代的变迁。
        </p>
      </div>

      {/* 视觉区：黑板合照（文案待补） */}
      <section className="mt-16 max-md:mt-12">
        <div className="overflow-hidden rounded-2xl border border-hairline">
          <Image
            src="/about-group.webp"
            alt="Hakufox 成员们的黑板粉笔合照"
            width={1600}
            height={686}
            className="h-auto w-full"
          />
        </div>
      </section>
    </div>
  );
}
