import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    // Legal pages (/<product>/privacy, /terms, /support) must stay crawlable:
    // Google OAuth branding verification fetches them and fails if robots.txt blocks them.
    rules: [{ userAgent: "*", allow: ["/", "/api/media/"], disallow: ["/admin", "/api/"] }],
    sitemap: SITE + "/sitemap.xml",
    host: SITE,
  };
}
