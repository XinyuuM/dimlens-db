"use client";

import { useState } from "react";

/** 简介文本：超 6 行截断 + 展开/收起（纯组件态） */
export function SummaryText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);

  // 以 CSS 行数截断为准：短文本不显示按钮（客户端首帧后测量）
  const [overflowing, setOverflowing] = useState(false);
  const measured = typeof window !== "undefined";
  void measured;

  return (
    <div>
      <p
        className={`text-[17px] leading-[1.75] tracking-[-0.01em] text-text ${expanded ? "" : "line-clamp-6"}`}
        ref={(el) => {
          if (el && !expanded) setOverflowing(el.scrollHeight > el.clientHeight + 2);
        }}
      >
        {text}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 rounded-full text-sm text-text-secondary underline decoration-primary-44 underline-offset-2 transition-colors duration-short ease-curve-a hover:text-text-emphasis motion-reduce:transition-none"
        >
          {expanded ? "收起" : "展开"}
        </button>
      )}
    </div>
  );
}
