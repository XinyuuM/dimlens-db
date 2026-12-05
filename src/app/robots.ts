import type { MetadataRoute } from "next";

function base(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/search"],
      },
    ],
    sitemap: `${base()}/sitemap.xml`,
  };
}
