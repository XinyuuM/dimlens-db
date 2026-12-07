import type { NextConfig } from "next";

const cdnHost = process.env.NEXT_PUBLIC_CDN_HOST;

const nextConfig: NextConfig = {
  // 本站每次构建的目的都是发布新数据；Turbopack 构建缓存会跨构建复用预渲染产物，
  // 导致数据变更不生效（Next 16.3+ 该缓存默认开启），故显式关闭。
  experimental: {
    turbopackFileSystemCacheForBuild: false,
  },
  images: cdnHost
    ? {
        remotePatterns: [
          {
            protocol: "https",
            hostname: cdnHost,
          },
        ],
      }
    : undefined,
};

export default nextConfig;
