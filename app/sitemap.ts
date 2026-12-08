import type { MetadataRoute } from "next";
import { defaultContent } from "@/lib/content";
import { readContent } from "@/lib/server";
import { productPath } from "@/lib/discovery";
import { SITE } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [
    "",
    "/products",
    "/discovery",
    "/about",
    "/journal",
    "/research",
    "/columns",
    "/join",
    "/support",
    "/contact",
    "/privacy",
    "/terms",
  ];
  const items: MetadataRoute.Sitemap = pages.map((p) => ({
    url: SITE + p,
    changeFrequency: "weekly",
    priority: p === "" ? 1 : p === "/privacy" || p === "/terms" ? 0.3 : 0.7,
  }));
  let d = defaultContent;
  try {
    d = await readContent(false);
  } catch {
    /* fallback to defaultContent when storage is unavailable */
  }
  for (const p of d.products.filter((item) => item.published)) {
    const lastModified = p.updatedAt ? new Date(p.updatedAt) : undefined;
    // Canonical product URLs live at /<slug> (proxy.ts 301-redirects /products/<slug> -> /<slug>).
    // Per-product legal pages (/<slug>/privacy, /terms, /support) remain live and crawlable via
    // robots.txt and product page links for OAuth/store verification, but are omitted from
    // sitemap.xml so boilerplate legal subpages don't dilute crawl budget.
    items.push({
      url: SITE + productPath(p),
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }
  for (const a of d.journal.filter((item) => item.published)) {
    items.push({
      url: `${SITE}/journal/${a.slug}`,
      lastModified: new Date(a.publishedAt || a.date),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }
  for (const a of d.research.filter((item) => item.published)) {
    items.push({
      url: `${SITE}/research/${a.slug}`,
      lastModified: new Date(a.publishedAt || a.date),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }
  for (const a of d.columns.filter((item) => item.published)) {
    items.push({
      url: `${SITE}/columns/${a.slug}`,
      lastModified: new Date(a.publishedAt || a.date),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }
  return items;
}
