"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  src?: string | null;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
};

/**
 * 封面图：失败或缺失回退站点水印占位。
 * 未配置 CDN 域名时退化为 unoptimized（避免 next/image 远程域校验拦截）。
 */
export function CoverImage({ src, alt, sizes, priority, className }: Props) {
  const [failed, setFailed] = useState(false);
  const unoptimized = !process.env.NEXT_PUBLIC_CDN_HOST;

  if (!src || failed) return <CoverPlaceholder className={className} alt={alt} />;

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes ?? "(max-width: 768px) 50vw, 240px"}
      priority={priority}
      onError={() => setFailed(true)}
      unoptimized={unoptimized}
      className={`object-cover ${className ?? ""}`}
    />
  );
}

export function CoverPlaceholder({ className, alt }: { className?: string; alt: string }) {
  return (
    <div
      role="img"
      aria-label={alt ? `${alt} 的封面占位` : "封面占位"}
      className={`flex items-center justify-center bg-surface-tertiary ${className ?? ""}`}
    >
      <Image
        src="/logo.svg"
        alt=""
        width={32}
        height={32}
        className="opacity-25"
      />
    </div>
  );
}
