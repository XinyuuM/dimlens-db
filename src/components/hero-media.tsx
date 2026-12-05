"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  src: string;
  alt: string;
  /** 容器高度类（含响应式断点） */
  className?: string;
};

/** 竖图判定阈值：宽高比 < 1.15 视为竖版封面（Bangumi 封面 ≈ 0.71） */
const PORTRAIT_MAX_ASPECT = 1.15;
/** 图片加载前的占位宽高比（≈ 2:3） */
const DEFAULT_ASPECT = 2 / 3;

/**
 * 头图媒体区：竖图 → 模糊背板 + 居中海报卡；横图 → 全幅裁切。
 * 横竖在图片加载后判定（SSR 默认按竖图渲染，站内主要素材为竖版封面，无闪烁）。
 */
export function HeroMedia({ src, alt, className = "h-[240px] md:h-[400px]" }: Props) {
  const [aspect, setAspect] = useState<number | null>(null);
  const unoptimized = !process.env.NEXT_PUBLIC_CDN_HOST;
  const portrait = aspect == null || aspect < PORTRAIT_MAX_ASPECT;

  const onLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) setAspect(naturalWidth / naturalHeight);
  };

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-surface-tertiary ${className}`}
    >
      {portrait ? (
        <>
          <Image
            src={src}
            alt=""
            fill
            sizes="100vw"
            aria-hidden
            onLoad={onLoad}
            unoptimized={unoptimized}
            className="scale-125 object-cover opacity-50 blur-2xl"
          />
          {/* 背板底部渐隐（在海报卡下层，卡片保持清晰） */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-[var(--oai-background)] to-transparent" />
          <div
            className="relative h-full overflow-hidden rounded-lg shadow-xl ring-1 ring-hairline"
            style={{ aspectRatio: aspect ?? DEFAULT_ASPECT }}
          >
            <Image
              src={src}
              alt={alt}
              fill
              priority
              onLoad={onLoad}
              sizes="(max-width: 768px) 45vw, 300px"
              unoptimized={unoptimized}
              className="object-cover"
            />
          </div>
        </>
      ) : (
        <>
          <Image
            src={src}
            alt={alt}
            fill
            priority
            sizes="100vw"
            onLoad={onLoad}
            unoptimized={unoptimized}
            className="object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-[var(--oai-background)] to-transparent" />
        </>
      )}
    </div>
  );
}
