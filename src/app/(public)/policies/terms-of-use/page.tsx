import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "使用条款",
  alternates: { canonical: "/policies/terms-of-use" },
};

export default function TermsOfUsePage() {
  return (
    <div className="container-gutter py-10 max-md:py-6">
      <h1 className="text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-medium leading-tight tracking-[-0.015em] text-text-emphasis">
        使用条款
      </h1>
      <p className="mt-3 text-xs text-text-tertiary">最近更新：2026 年 12 月 6 日</p>

      <div className="mt-8 max-w-160 space-y-8 text-sm leading-relaxed text-text-secondary">
        <section>
          <h2 className="text-lg font-medium text-text-emphasis">一、服务内容</h2>
          <p className="mt-3">
            DimLens黑板报（以下简称「本站」）提供番剧季度排期、条目资料、评分与 PV 的聚合展示服务。
            本站按「现状」提供，不承诺服务不间断或完全无错误；我们可能随时调整、暂停或终止部分功能。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">二、数据来源与版权</h2>
          <p className="mt-3">
            本站条目元数据与评分来自 Bangumi 番组计划，PV 视频来自 bilibili，相关权利归原平台及权利方所有；
            作品内容版权归原制作委员会所有，本站仅作信息聚合与展示，不代表任何官方立场。
            如权利方认为展示内容侵犯其权益，可通过下述渠道联系我们处理。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">三、用户行为</h2>
          <ul className="mt-3 list-disc space-y-1.5 ps-5">
            <li>不得以自动化手段高频抓取本站数据，或以其他方式影响服务正常运行</li>
            <li>不得攻击、破坏本站基础设施或篡改站内数据</li>
            <li>后台管理区仅限授权管理员访问，非授权访问将被记录并追究责任</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">四、免责声明</h2>
          <p className="mt-3">
            站内播出时间均已换算为北京时间（UTC+8），可能存在延档、时间调整等变动，请以官方公告为准；
            对因数据误差或第三方来源（Bangumi、bilibili 等）内容引起的争议，本站不承担相关责任。
            本站指向外部网站的链接不代表对其内容的认可，外部站点内容责任归原站。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">五、条款变更</h2>
          <p className="mt-3">
            本条款可能随时修订，修订后的版本在本页面公布即生效。继续使用本站即视为接受修订后的条款。
          </p>
        </section>

        <section>
          <h2 className="text-lg font-medium text-text-emphasis">六、联系方式</h2>
          <p className="mt-3">
            对本条款或本站内容有任何疑问，欢迎在{" "}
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
