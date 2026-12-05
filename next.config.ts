import type { NextConfig } from "next";

const cdnHost = process.env.NEXT_PUBLIC_CDN_HOST;

const nextConfig: NextConfig = {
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
