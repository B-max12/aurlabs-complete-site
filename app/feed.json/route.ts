import { readContent } from "@/lib/server";
import { cleanDisplayText, defaultContent, type EditorialKind } from "@/lib/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let content = defaultContent;
  try {
    content = await readContent(false);
  } catch {
    /* fall back to seed content if storage is temporarily unreachable */
  }
  const siteUrl = "https://aurlabs.online";
  const articleItems = [
    ...content.journal.filter((a) => a.published).map((a) => ({ ...a, section: "journal" as EditorialKind })),
    ...content.research.filter((a) => a.published).map((a) => ({ ...a, section: "research" as EditorialKind })),
    ...content.columns.filter((a) => a.published).map((a) => ({ ...a, section: "columns" as EditorialKind })),
  ]
    .sort((a, b) => (b.publishedAt || b.date).localeCompare(a.publishedAt || a.date))
    .map((item) => {
      const tags = [item.tag];
      if (item.section === "columns" && !tags.some((t) => t.toLowerCase() === "opinion")) {
        tags.unshift("Opinion");
      }
      return {
        id: `${siteUrl}/${item.section}/${item.slug}`,
        url: `${siteUrl}/${item.section}/${item.slug}`,
        title: cleanDisplayText(item.title),
        summary: cleanDisplayText(item.seoDescription || item.summary),
        content_text: cleanDisplayText(item.body),
        date_published: item.publishedAt || item.date,
        tags,
        authors: [{ name: item.author }],
        ...(item.cover
          ? { image: item.cover.startsWith("/") ? siteUrl + item.cover : item.cover }
          : {}),
      };
    });

  const productItems = content.products
    .filter((p) => p.published && !p.communityCreator && p.status === "released")
    .map((p) => ({
      id: `${siteUrl}/${p.slug}`,
      url: `${siteUrl}/${p.slug}`,
      title: `${p.name} (${p.platforms.join(", ")})`,
      summary: cleanDisplayText(p.tagline),
      content_text: cleanDisplayText(p.description),
      tags: [p.category, ...p.platforms],
    }));

  const payload = {
    version: "https://jsonfeed.org/version/1.1",
    title: content.settings.name,
    home_page_url: siteUrl,
    feed_url: `${siteUrl}/feed.json`,
    description: cleanDisplayText(content.settings.heroDescription),
    language: "en",
    items: [...articleItems, ...productItems],
  };

  return Response.json(payload, {
    headers: {
      "Content-Type": "application/feed+json; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
