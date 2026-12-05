"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { PV_GROUP_ORDER, PV_TYPE_LABEL } from "@/lib/format";
import { CoverPlaceholder } from "./cover-image";

export type PvItem = {
  id: number;
  title: string;
  type: string;
  sequenceNo: number | null;
  label: string | null;
  source: string;
  videoId: string;
  url: string | null;
  isPrimary: boolean;
};

function embedSrc(item: PvItem): string {
  if (item.source === "youtube") {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.videoId)}?autoplay=0`;
  }
  // bilibili
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(item.videoId)}&autoplay=0&danmaku=0&high_quality=1`;
}

/**
 * PV 区（唯一重客户端组件）：
 * - 初始选中：?pv= 深链 > is_primary > 第一条；URL 读取走 useSyncExternalStore
 *   （hydration 先按服务端快照渲染保证一致，随后以客户端快照自动重渲，无 effect/setState）
 * - 切换：history.replaceState 更新 URL，不触发服务端导航；仅替换 iframe src
 */
export function PvPlayer({ items }: { items: PvItem[] }) {
  const groups = useMemo(() => {
    const map = new Map<string, PvItem[]>();
    for (const item of items) {
      const key = item.type === "teaser" ? "pv" : item.type === "nced" ? "ncop" : item.type === "special" ? "interview" : item.type;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return PV_GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({
      key: g,
      label: PV_TYPE_LABEL[g] ?? g,
      items: map.get(g)!,
    }));
  }, [items]);

  const [clickedId, setClickedId] = useState<number | null>(null);
  // 快照 = 当前 URL 查询串；不订阅变更（select 走 replaceState，无事件），仅挂载时读取一次
  const urlSearch = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const urlPvId = Number(new URLSearchParams(urlSearch).get("pv"));

  const selected =
    items.find((i) => i.id === clickedId) ??
    (Number.isInteger(urlPvId) ? items.find((i) => i.id === urlPvId) : undefined) ??
    items.find((i) => i.isPrimary) ??
    items[0];

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="aspect-video w-full max-w-200 overflow-hidden rounded-xl">
          <CoverPlaceholder className="h-full w-full" alt="PV 占位" />
        </div>
        <p className="text-sm text-text-tertiary">暂无 PV</p>
      </div>
    );
  }

  function select(id: number) {
    setClickedId(id);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("pv", String(id));
      window.history.replaceState(null, "", url);
    } catch {
      /* 忽略 URL 更新失败 */
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* 播放器 */}
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-hairline bg-black">
        <iframe
          key={selected.id}
          src={embedSrc(selected)}
          title={selected.title}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="h-full w-full"
        />
      </div>

      {/* 当前标题行 */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[15px] font-medium text-text-emphasis">{selected.title}</p>
        <div className="flex items-center gap-2 text-xs text-text-tertiary">
          {selected.label && <span>{selected.label}</span>}
          {selected.url && (
            <a
              href={selected.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-primary-44 underline-offset-2 hover:text-text-secondary"
            >
              原站打开 ↗
            </a>
          )}
        </div>
      </div>

      {/* 分组 pill */}
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <div key={g.key}>
            {groups.length > 1 && (
              <p className="mb-1.5 text-xs text-text-tertiary">{g.label}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {g.items.map((item) => {
                const active = item.id === selected.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => select(item.id)}
                    aria-pressed={active}
                    className={`h-8 rounded-full border px-3.5 text-sm transition-colors duration-short ease-curve-a motion-reduce:transition-none ${
                      active
                        ? "border-transparent bg-primary-100 text-secondary-100"
                        : "border-hairline bg-surface text-text-secondary hover:bg-primary-4 hover:text-text-emphasis"
                    }`}
                  >
                    {item.label || item.title}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
