import { readContent } from "@/lib/server";
import { cleanDisplayText, defaultContent, type EditorialKind } from "@/lib/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const esc = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c] as string));

export async function GET() {
  let content = defaultContent;
  try {
    content = await readContent(false);
  } catch {
    /* fall back to seed content if storage is temporarily unreachable */
  }
  const siteUrl = "https://aurlabs.online";
  const entries = [
    ...content.journal.filter((a) => a.published).map((a) => ({ ...a, section: "journal" as EditorialKind })),
    ...content.research.filter((a) => a.published).map((a) => ({ ...a, section: "research" as EditorialKind })),
    ...content.columns.filter((a) => a.published).map((a) => ({ ...a, section: "columns" as EditorialKind })),
  ].sort((a, b) => (b.publishedAt || b.date).localeCompare(a.publishedAt || a.date));

  const items = entries
    .map((item) => {
      const link = `${siteUrl}/${item.section}/${item.slug}`;
      const dateLine = item.publishedAt
        ? `  <pubDate>${new Date(item.publishedAt).toUTCString()}</pubDate>`
        : `  <dc:date>${esc(item.date)}</dc:date>`;
      const opinionCat =
        item.section === "columns" && item.tag.toLowerCase() !== "opinion"
          ? `\n  <category>Opinion</category>`
          : "";
      return `<item>
  <title>${esc(cleanDisplayText(item.title))}</title>
  <link>${esc(link)}</link>
  <guid isPermaLink="true">${esc(link)}</guid>
${dateLine}
  <category>${esc(item.tag)}</category>${opinionCat}
  <description>${esc(cleanDisplayText(item.seoDescription || item.summary))}</description>
</item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>${esc(content.settings.name)}</title>
  <link>${siteUrl}</link>
  <description>${esc(cleanDisplayText(content.settings.heroDescription))}</description>
  <language>en</language>
  <atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
