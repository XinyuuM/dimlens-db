import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "成为贡献者",
  alternates: { canonical: "/contributor" },
};

export default function ContributorPage() {
  return (
    <div className="container-gutter py-10 max-md:py-6">
      <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
        成为贡献者
      </h1>

      <div className="mt-8 max-w-160 space-y-8 text-sm leading-relaxed text-text-secondary">
        <p>
          DMRing 动漫羚的数据与功能由社区共同维护，欢迎以以下方式参与：
        </p>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">数据纠错</h2>
          <p className="mt-3">
            发现排期时间、条目资料或系列归属有误？请在{" "}
            <a
              href="https://github.com/XinyuuM/dimlens-db/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-emphasis"
            >
              GitHub 仓库
            </a>{" "}
            提交 issue，注明条目名称与具体问题，我们会尽快核对修正。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">撰写研究博文</h2>
          <p className="mt-3">
            「研究」栏目收录数据筛选标准、评分解读与方法论长文。如果你对季度数据有分析角度，
            可以在 issue 中附上选题与提纲，通过审核后由编辑协作发布。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">参与开发</h2>
          <p className="mt-3">
            站点基于 Next.js + TypeScript + Prisma 开发，源码开源于{" "}
            <a
              href="https://github.com/XinyuuM/dimlens-db"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-emphasis"
            >
              github.com/XinyuuM/dimlens-db
            </a>
            。欢迎提交 PR：修复缺陷、改进界面或新增功能；提交前请阅读仓库 README 并通过类型检查。
          </p>
        </section>
      </div>
    </div>
  );
}
