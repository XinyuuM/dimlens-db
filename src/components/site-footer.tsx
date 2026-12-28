import Image from "next/image";
import Link from "next/link";

type FooterLink = { href: string; label: string; external?: boolean };

const EXPLORE: FooterLink[] = [
  { href: "/", label: "首页" },
  { href: "/schedule", label: "排期" },
  { href: "/research", label: "研究" },
  { href: "/announcements", label: "公告" },
  { href: "/search", label: "搜索" },
];

// 「数据与来源」列直接引用公告「数据援引声明」（/announcements/source-lenstv）
const RESOURCES: FooterLink[] = [{ href: "/announcements/source-lenstv", label: "数据援引声明" }];

const SUPPORT: FooterLink[] = [
  { href: "/stats", label: "数据统计" },
  { href: "https://status.hakufox.com/", label: "服务状态", external: true },
  { href: "https://hakufox.yuque.com/r/organizations/homepage", label: "帮助中心", external: true },
];

const POLICIES: FooterLink[] = [{ href: "/policies/terms-of-use", label: "使用条款" }];

const ORGANIZATION: FooterLink[] = [{ href: "/about", label: "关于我们" }];

const linkCls =
  "text-sm text-text-tertiary transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none";

/** 页脚链接列：external 为真时新标签页打开 */
function FooterColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-text-secondary">{title}</h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            {l.external ? (
              <a href={l.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
                {l.label}
              </a>
            ) : (
              <Link href={l.href} className={linkCls}>
                {l.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 页脚：链接列（浏览 / 数据与来源 / 支持 / 条款与政策 / 组织）+ 署名与备案；居中窄版 */
export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-hairline">
      <div className="mx-auto w-full max-w-272 px-5 py-12 max-md:py-9">
        <div className="grid grid-cols-2 gap-8 max-md:gap-9 md:grid-cols-3 lg:grid-cols-5">
          <FooterColumn title="浏览" links={EXPLORE} />
          <FooterColumn title="支持" links={SUPPORT} />
          <FooterColumn title="组织" links={ORGANIZATION} />
          <FooterColumn title="数据与来源" links={RESOURCES} />
          <FooterColumn title="条款与政策" links={POLICIES} />
        </div>

        <div className="mt-12 flex flex-col gap-1.5 border-t border-hairline pt-6 text-xs leading-relaxed text-text-tertiary max-md:mt-9">
          <p>© 2026 Hakufox · XinyuuDB · H萌 保留所有权利</p>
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
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors duration-short ease-curve-a hover:text-text-secondary motion-reduce:transition-none"
            >
              鄂ICP备2025165652号-3
            </a>
            <a
              href="https://beian.mps.gov.cn/#/query/webSearch?code=42132102000211"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors duration-short ease-curve-a hover:text-text-secondary motion-reduce:transition-none"
            >
              <Image src="/beian.png" alt="" width={14} height={16} />
              鄂公网安备42132102000211号
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
