import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (
      (context.parentURL?.endsWith("/seo.ts") || context.parentURL?.endsWith("/validation.ts")) &&
      ["./content", "./social", "./discovery", "./seo"].includes(specifier)
    ) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});

const { defaultContent } = await import("../lib/content.ts");
const {
  SITE,
  sanitizeSameOriginUrl,
  articleTitle,
  articleDescription,
  generateProductGraphJsonLd,
  generateWebPageJsonLd,
} = await import("../lib/seo.ts");
const { articleSchema } = await import("../lib/validation.ts");

// 1. Same-origin UTM & tracking sanitization
assert.equal(
  sanitizeSameOriginUrl("https://aurlabs.online/?utm_source=chatgpt.com"),
  "https://aurlabs.online/"
);
assert.equal(
  sanitizeSameOriginUrl("http://www.aurlabs.online/dear-diary?utm_source=x&utm_medium=social"),
  "https://aurlabs.online/dear-diary"
);
assert.equal(
  sanitizeSameOriginUrl("https://aurlabs.online/journal?page=2&utm_campaign=test"),
  "https://aurlabs.online/journal?page=2"
);
assert.equal(
  sanitizeSameOriginUrl("https://github.com/B-max12/dear_diary?utm_source=keep-external"),
  "https://github.com/B-max12/dear_diary?utm_source=keep-external"
);

// Validation schema strips same-origin utm_* on save
const parsedArticle = articleSchema.parse({
  id: "test-utm-strip",
  slug: "test-utm-strip",
  title: "Testing Reference Sanitization",
  summary: "Ensuring same-origin UTM links are stripped cleanly before storage.",
  body: "This article body has enough content to pass validation cleanly.",
  tag: "Engineering",
  author: "Aur Labs",
  date: "2026-12-23",
  cover: "",
  published: true,
  references: [
    { label: "Aur Labs", url: "https://aurlabs.online/?utm_source=chatgpt.com" },
    { label: "GitHub", url: "https://github.com/B-max12/dear_diary" },
  ],
});
assert.equal(parsedArticle.references[0].url, "https://aurlabs.online/");
assert.equal(parsedArticle.references[1].url, "https://github.com/B-max12/dear_diary");

// 2. Title & description length clamping
const longArticle = {
  ...defaultContent.journal[0],
  seoTitle: "Rehearse Your Chrome Extension Release Before API v1 Goes Away",
  seoDescription:
    "An in-depth examination of grader reliability in AI alignment evaluations, showing why edge cases and scoring rubrics matter more than headline benchmark numbers.",
};
assert.ok(articleTitle(longArticle).length <= 60, `Expected <=60 chars, got ${articleTitle(longArticle).length}`);
assert.ok(
  articleDescription(longArticle).length <= 155,
  `Expected <=155 chars, got ${articleDescription(longArticle).length}`
);

// 3. Unified product @graph JSON-LD (no retired HowTo)
const product = defaultContent.products[0];
const productLd = generateProductGraphJsonLd(product);
assert.equal(productLd["@context"], "https://schema.org");
assert.ok(Array.isArray(productLd["@graph"]));
const types = productLd["@graph"].map((n) => n["@type"]);
assert.ok(types.includes("SoftwareApplication"));
assert.ok(types.includes("BreadcrumbList"));
assert.ok(types.includes("Organization"));
assert.equal(types.includes("HowTo"), false);
assert.equal(productLd["@graph"][0]["@id"], `${SITE}/${product.slug}#software`);

// 4. WebPage / AboutPage / ContactPage JSON-LD for static pages
const aboutLd = generateWebPageJsonLd(
  "/about",
  "About Aur Labs — Independent Non-Profit Software Lab",
  "Aur Labs is an independent non-profit software lab.",
  "AboutPage",
  defaultContent.settings,
  defaultContent.team
);
assert.equal(aboutLd["@graph"][0]["@type"], "AboutPage");
assert.equal(aboutLd["@graph"][0]["@id"], `${SITE}/about#webpage`);
assert.ok(Array.isArray(aboutLd["@graph"][1].member));
assert.ok(aboutLd["@graph"][1].member.length >= 2);

const contactLd = generateWebPageJsonLd(
  "/contact",
  "Contact Aur Labs — Support, Feedback & Collaboration",
  "Contact the Aur Labs team.",
  "ContactPage",
  defaultContent.settings
);
assert.equal(contactLd["@graph"][0]["@type"], "ContactPage");

// 5. llms.txt structure & absolute URLs
const root = process.cwd();
const llmsPath = path.join(root, "public/llms.txt");
assert.equal(fs.existsSync(llmsPath), true, "public/llms.txt must exist");
const llmsText = fs.readFileSync(llmsPath, "utf8");
assert.match(llmsText, /^# Aur Labs/m);
assert.match(llmsText, /^> /m);
assert.ok(llmsText.includes("## Flagship Software"));
assert.ok(llmsText.includes("https://aurlabs.online/dear-diary/release.json"));
assert.equal(/\]\(\//.test(llmsText), false, "llms.txt must only use absolute URLs");

// 6. Product legal H1 uniqueness & site.tsx crawlable pagination / author bio
const legalSrc = fs.readFileSync(path.join(root, "app/product-legal.tsx"), "utf8");
assert.ok(legalSrc.includes("{product.name} {meta.label}"), "Product legal pages must use unique H1");
const siteSrc = fs.readFileSync(path.join(root, "app/site.tsx"), "utf8");
assert.ok(siteSrc.includes("EDITORIAL_PAGE_SIZE=24"), "Editorial indexes should expose up to 24 articles per page");
assert.ok(siteSrc.includes('headingLevel="h2"'), "Section index article cards must render h2 to prevent h1->h3 skip");
assert.ok(siteSrc.includes("article-author-card"), "Article detail must render author bio card");
assert.ok(siteSrc.includes("footer-products-nav"), "Footer must link flagship products");

// 7. GSC legacy Aurelis -> GrabIt redirect + Lighthouse A11y/image guards
const proxySrc = fs.readFileSync(path.join(root, "proxy.ts"), "utf8");
assert.ok(proxySrc.includes('aurelis: "/grabit"'), "proxy.ts must redirect legacy aurelis URLs to /grabit");
assert.ok(proxySrc.includes('"aureli-s": "/grabit"'), "proxy.ts must redirect legacy aureli-s URLs to /grabit");
const mediaImgSrc = fs.readFileSync(path.join(root, "app/media-image.tsx"), "utf8");
assert.ok(mediaImgSrc.includes("intrinsicWidth") && mediaImgSrc.includes("intrinsicHeight"), "MediaImage must emit intrinsic width/height");
const ghStarSrc = fs.readFileSync(path.join(root, "app/github-star.tsx"), "utf8");
assert.ok(ghStarSrc.includes('className="gh-star-count" aria-hidden="true"'), "GitHubStarButton count badge must be aria-hidden to preserve label-content-name match");

console.log("All SEO & GEO audit fix assertions passed.");
