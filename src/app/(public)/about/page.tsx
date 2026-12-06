import type { Metadata } from "next";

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

      <div className="mt-8 max-w-160 space-y-8 text-sm leading-relaxed text-text-secondary">
        <section>
          <h2 className="text-lg font-medium text-text-emphasis">DMRing 动漫羚 是什么</h2>
          <p className="mt-3">
            DMRing 动漫羚是一个自建数据的番剧排期、评分与 PV 资料库。我们按季度整理新番的播出时间、条目资料与宣传视频，
            并将日本标准时间（JST）统一换算为北京时间（UTC+8）展示，方便中文观众追番。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">我们提供</h2>
          <ul className="mt-3 list-disc space-y-1.5 ps-5">
            <li>季度排期：日历与列表双视图，支持按星期检索今日放送</li>
            <li>条目资料：制作信息、章节、角色、关联系列与 PV 合集</li>
            <li>系列聚合：跨季续播作品按系列归档，便于完整追看</li>
            <li>研究博文：数据筛选标准、评分解读与方法论长文</li>
            <li>站点公告：功能上线与数据修正的重要通知</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">数据与版权</h2>
          <p className="mt-3">
            条目元数据与评分来自{" "}
            <a
              href="https://bgm.tv"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-emphasis"
            >
              Bangumi 番组计划
            </a>
            ，PV 视频来自{" "}
            <a
              href="https://www.bilibili.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-emphasis"
            >
              bilibili
            </a>
            。相关作品的版权归原制作委员会及权利方所有，本站仅作信息聚合与展示。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">联系我们</h2>
          <p className="mt-3">
            站点由 XinyuuDB 与 H萌 维护。如发现数据错误或功能问题，欢迎在{" "}
            <a
              href="https://github.com/XinyuuM/dimlens-db/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-emphasis"
            >
              GitHub 仓库
            </a>{" "}
            提交 issue。
          </p>
        </section>
      </div>
    </div>
  );
}
