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
/** 正文栏最大宽度（68rem = 272 × 0.25rem，与 .container-gutter 对齐；海报卡左缘与标题块同一竖轴） */
const CONTENT_MAX_W = "max-w-272";

/**
 * 头图媒体区：竖图 → 模糊背板 + 海报卡；横图 → 全幅裁切。
 * 竖图海报卡左缘对齐正文栏（max-w-68rem），与下方标题块同一竖轴，
 * 避免海报居中漂浮在超宽背板上造成的比例失衡。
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
    <div className={`relative overflow-hidden bg-surface-tertiary ${className}`}>
      {portrait ? (
        <>
          {/* 背板：封面放大模糊铺满媒体区，作为整体色调 */}
          <Image
            src={src}
            alt=""
            fill
            sizes="100vw"
            aria-hidden
            loading="eager"
            onLoad={onLoad}
            unoptimized={unoptimized}
            className="scale-125 object-cover opacity-55 blur-2xl"
          />
          {/* 底部渐隐：媒体区过渡到正文底色 */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-[var(--oai-background)] to-transparent" />
          {/* 海报卡：左缘对齐正文栏，垂直居中 */}
          <div className={`relative mx-auto flex h-full w-full ${CONTENT_MAX_W} items-center`}>
            <div
              className="relative h-[86%] w-auto shrink-0 overflow-hidden rounded-lg shadow-xl ring-1 ring-hairline"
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
