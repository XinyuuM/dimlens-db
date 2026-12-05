"use client";

// PV 审核卡片（§8.8）：默认封面占位，点「预览」后挂载 iframe（避免整页 50 个播放器）
import { useState } from "react";
import { confirmPvAction, rejectPvAction, revokePvAction } from "./actions";
import { btnGhost, btnPrimary, StatusDot } from "@/components/admin-ui";

export type PvCardData = {
  id: string;
  title: string;
  type: string;
  label: string | null;
  lang: string | null;
  source: string;
  videoId: string;
  url: string | null;
  status: string;
  uploaderName: string | null;
  publishedAt: string | null;
  episodeId: string | null;
  subject: {
    id: string;
    slug: string;
    name: string;
    episodes: { id: string; type: string; sort: string; name: string | null }[];
  };
};

const PV_TYPE_LABEL: Record<string, string> = {
  pv: "主 PV", teaser: "预告", cm: "CM", ncop: "NCOP", nced: "NCED", interview: "访谈", special: "特番", other: "其他",
};

function previewEmbed(pv: PvCardData): string | null {
  if (pv.source === "bilibili") return `https://player.bilibili.com/player.html?bvid=${pv.videoId}&autoplay=0&danmaku=0`;
  if (pv.source === "youtube") return `https://www.youtube.com/embed/${pv.videoId}`;
  return null;
}

export function PvCard({ pv }: { pv: PvCardData }) {
  const [previewing, setPreviewing] = useState(false);
  const embed = previewEmbed(pv);
  const isCandidate = pv.status === "candidate";
  const hasOpEd = pv.subject.episodes.length > 0;

  return (
    <article className="rounded-md border border-hairline bg-surface">
      <div className="flex gap-4 p-4">
        {/* 预览区：点击后才挂 iframe */}
        <div className="w-56 shrink-0">
          {previewing && embed ? (
            <div className="aspect-video overflow-hidden rounded-md border border-hairline">
              <iframe src={embed} className="h-full w-full" allowFullScreen title={pv.title} loading="lazy" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPreviewing(true)}
              disabled={!embed}
              className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface-tertiary text-text-tertiary transition-colors duration-short hover:border-primary-44 hover:text-text-secondary motion-reduce:transition-none disabled:cursor-default"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <circle cx="12" cy="12" r="9" /><path d="m10 8.5 6 3.5-6 3.5z" fill="currentColor" stroke="none" />
              </svg>
              <span className="text-xs">{embed ? "预览" : pv.source}</span>
            </button>
          )}
        </div>

        {/* 信息区 */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusDot status={pv.status} />
            <span className="rounded-sm bg-primary-2 px-1.5 py-0.5 text-xs font-medium text-text-secondary">{PV_TYPE_LABEL[pv.type] ?? pv.type}</span>
            {pv.lang && <span className="rounded-sm bg-primary-2 px-1.5 py-0.5 text-xs text-text-secondary">{pv.lang}</span>}
            {pv.episodeId && <span className="text-xs text-text-tertiary">已绑话</span>}
          </div>
          <h3 className="truncate text-sm font-medium text-text-emphasis" title={pv.title}>{pv.title}</h3>
          <p className="text-sm text-text-secondary">
            条目：
            <a href={`/admin/subjects/${pv.subject.id}`} className="text-text-secondary underline-offset-2 hover:text-text-emphasis hover:underline">
              {pv.subject.name}
            </a>
          </p>
          <p className="text-xs text-text-tertiary">
            {pv.uploaderName ?? "未知 UP"} · {pv.publishedAt ?? "时间未知"} · <span className="font-mono">{pv.videoId}</span>
          </p>

          {/* 操作区（pvId 用 hidden input 传递：React 19 会把带 formAction 按钮的 name 占用为 action 编码） */}
          {isCandidate ? (
            <form className="flex flex-wrap items-center gap-2 pt-1">
              <input type="hidden" name="pvId" value={pv.id} />
              {hasOpEd && (
                <select
                  name="episodeId"
                  defaultValue=""
                  className="select-chevron h-9 max-w-56 rounded-md border border-hairline bg-surface ps-2 pe-8 text-sm text-text-emphasis transition-colors duration-short focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
                  aria-label="关联 OP / ED"
                >
                  <option value="">不关联话</option>
                  {pv.subject.episodes.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.type === "op" ? "OP" : "ED"} {e.sort} {e.name ?? ""}
                    </option>
                  ))}
                </select>
              )}
              <button formAction={confirmPvAction} type="submit" className={btnPrimary}>
                确认
              </button>
              <button formAction={rejectPvAction} type="submit" className={btnGhost + " text-hue-red"}>
                拒绝
              </button>
            </form>
          ) : (
            <form className="pt-1">
              <input type="hidden" name="pvId" value={pv.id} />
              <button formAction={revokePvAction} type="submit" className={btnGhost}>
                撤销回候选
              </button>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
