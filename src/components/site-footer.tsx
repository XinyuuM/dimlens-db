import Image from "next/image";
import Link from "next/link";

const EXPLORE = [
  { href: "/", label: "今日放送" },
  { href: "/schedule", label: "季度排期" },
  { href: "/search", label: "搜索" },
  { href: "/announcements", label: "公告" },
];

const RESOURCES = [
  { href: "/announcements", label: "数据说明" },
  { href: "/schedule", label: "条目示例" },
  { href: "/admin", label: "管理后台" },
];

/** 页脚：品牌定位 + 快捷导航 + 数据来源署名；居中窄版 */
export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-hairline">
      <div className="mx-auto w-full max-w-272 px-5 py-12 max-md:py-9">
        <div className="grid grid-cols-3 gap-8 max-md:grid-cols-1 max-md:gap-9">
          {/* 品牌定位 */}
          <div>
            <div className="flex items-center gap-2.5">
              <Image src="/logo.svg" alt="" width={32} height={32} />
              <span className="text-[19px] font-medium tracking-tight text-text-emphasis">
                DimLens
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-text-tertiary">
              自建数据的番剧排期、评分与 PV 资料库
            </p>
          </div>

          {/* 浏览 */}
          <div>
            <h3 className="text-sm font-medium text-text-secondary">浏览</h3>
            <ul className="mt-4 space-y-2.5">
              {EXPLORE.map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    className="text-sm text-text-tertiary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 数据与来源 */}
          <div>
            <h3 className="text-sm font-medium text-text-secondary">数据与来源</h3>
            <ul className="mt-4 space-y-2.5">
              {RESOURCES.map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    className="text-sm text-text-tertiary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-1.5 border-t border-hairline pt-6 text-xs leading-relaxed text-text-tertiary max-md:mt-9">
          <p>
            条目元数据与评分来自
            <a
              href="https://bangumi.tv"
              target="_blank"
              rel="noopener noreferrer"
              className="mx-1 underline decoration-primary-44 underline-offset-2 hover:text-text-secondary"
            >
              Bangumi
            </a>
            ，PV 视频来自
            <a
              href="https://www.bilibili.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mx-1 underline decoration-primary-44 underline-offset-2 hover:text-text-secondary"
            >
              bilibili
            </a>
            ，版权归原制作委员会所有。
          </p>
          <p>条目播出的「天 / 时间」均已转换为北京时间（UTC+8）。</p>
        </div>
      </div>
    </footer>
  );
}
