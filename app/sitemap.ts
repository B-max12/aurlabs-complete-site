import type { MetadataRoute } from "next";
import { defaultContent } from "@/lib/content";
import { readContent } from "@/lib/server";
import { productPath } from "@/lib/discovery";
import { SITE } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATIC_LAST_MODIFIED = new Date("2026-12-22T00:00:00Z");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [
    "/",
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
  let d = defaultContent;
  try {
    d = await readContent(false);
  } catch {
    /* fallback to defaultContent when storage is unavailable */
  }
  const latestOf = (dates: (string | number | undefined)[]) => {
    let best = STATIC_LAST_MODIFIED.getTime();
    for (const v of dates) {
      if (!v) continue;
      const t = typeof v === "number" ? v : Date.parse(v);
      if (!Number.isNaN(t) && t > best) best = t;
    }
    return new Date(best);
  };
  const latestJournal = latestOf(d.journal.filter((a) => a.published).map((a) => a.publishedAt || a.date));
  const latestResearch = latestOf(d.research.filter((a) => a.published).map((a) => a.publishedAt || a.date));
  const latestColumns = latestOf(d.columns.filter((a) => a.published).map((a) => a.publishedAt || a.date));
  const latestProducts = latestOf(d.products.filter((p) => p.published).map((p) => p.updatedAt));
  const latestSite = latestOf([
    latestJournal.getTime(),
    latestResearch.getTime(),
    latestColumns.getTime(),
    latestProducts.getTime(),
  ]);
  const sectionLastMod: Record<string, Date> = {
    "/": latestSite,
    "/products": latestProducts,
    "/discovery": latestProducts,
    "/journal": latestJournal,
    "/research": latestResearch,
    "/columns": latestColumns,
  };
  const items: MetadataRoute.Sitemap = pages.map((p) => ({
    url: SITE + p,
    lastModified: sectionLastMod[p] || STATIC_LAST_MODIFIED,
    changeFrequency: "weekly",
    priority: p === "/" ? 1 : p === "/privacy" || p === "/terms" ? 0.3 : 0.7,
  }));
  for (const p of d.products.filter((item) => item.published)) {
    const lastModified = p.updatedAt ? new Date(p.updatedAt) : STATIC_LAST_MODIFIED;
    // Canonical product URLs live at /<slug> (proxy.ts 301-redirects /products/<slug> -> /<slug>).
    // Per-product legal pages (/<slug>/privacy, /terms, /support) remain live and crawlable via
    // robots.txt and product page links for OAuth/store verification, but are omitted from
    // sitemap.xml so boilerplate legal subpages don't dilute crawl budget.
    items.push({
      url: SITE + productPath(p),
      lastModified,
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
