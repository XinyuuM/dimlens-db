"use client";

import { useState } from "react";
import { SearchIcon } from "./icons";

type Props = {
  defaultValue?: string;
  placeholder?: string;
  autoFocus?: boolean;
};

/** 胶囊搜索输入框：GET 提交到 /search；字号 16px（iOS 聚焦缩放底线） */
export function SearchInput({
  defaultValue = "",
  placeholder = "搜索番剧、研究、博文…",
  autoFocus,
}: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <form action="/search" role="search" className="relative w-full">
      <SearchIcon
        width={15}
        height={15}
        className={`pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 transition-colors duration-short ease-curve-a ${
          focused ? "text-text-secondary" : "text-text-tertiary"
        }`}
      />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        maxLength={64}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="h-9 w-full rounded-full border border-hairline bg-transparent ps-9 pe-4 text-[16px] text-text-emphasis placeholder:text-text-tertiary transition-colors duration-short ease-curve-a focus:border-primary-44 focus:outline-none motion-reduce:transition-none"
      />
    </form>
  );
}
