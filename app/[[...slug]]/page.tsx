import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicContent } from "@/lib/server";
import { defaultContent, type Article, type EditorialKind, type Product, type SiteContent } from "@/lib/content";
import {
  SITE,
  articleDescription,
  articleTitle,
  clip,
  generateArticleJsonLd,
  generateBreadcrumbJsonLd,
  generateCollectionJsonLd,
  generateFaqJsonLd,
  generateHowToJsonLd,
  generateProductJsonLd,
  jsonLdScript,
  organizationJsonLd,
  productDescription,
  productTitle,
} from "@/lib/seo";
import { ProductTemplate } from "@/app/product-templates";
import Site from "../site";
import { isDiscoveryProduct, productPath } from "@/lib/discovery";

export const revalidate = 60;

type Props = { params: Promise<{ slug?: string[] }> };

const sectionTitles: Record<string, string> = {
  products: "The collection",
  discovery: "Discovery",
  about: "Our story",
  journal: "Inside the lab",
  research: "Research & explorations",
  columns: "Columns & opinion",
  join: "Build with us",
  support: "Support the mission",
  contact: "Start a conversation",
  privacy: "Privacy notice",
  terms: "Terms of use",
  admin: "Admin studio",
};

const sectionDescriptions: Record<string, string> = {
  discovery: "Find useful open-source projects from independent creators, with official downloads and links to the original GitHub repositories.",
  products:
    "Free software, apps and command-line tools from Aur Labs, an independent non-profit lab. Browse what we are building and download released tools.",
  about:
    "Aur Labs is a small independent, non-profit team building useful free software. Read our story, values and how we work.",
  journal:
    "Notes from the lab: how Aur Labs designs and builds free software, and what we are learning along the way.",
  research:
    "Questions and explorations behind Aur Labs tools: the research directions that shape what we build next.",
  columns:
    "Opinion columns and perspectives from Aur Labs on accessible software, digital tools, and independent technology.",
  join:
    "Join Aur Labs as a volunteer. Bring your craft, curiosity or a problem worth solving to an independent non-profit software lab.",
  support:
    "Support Aur Labs and help keep useful software free. Learn how donations keep the lab moving forward.",
  contact:
    "Contact Aur Labs. Share a problem, a bug, a partnership idea or a question with our small team.",
  privacy: "How Aur Labs handles your information, in plain language.",
  terms: "The terms for using the Aur Labs website and software.",
  admin: "Admin studio",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const segments = slug || [];

  let content = defaultContent;
  try {
    content = await getPublicContent();
  } catch {
    // Fallback to defaultContent when storage is unavailable
  }

  const productSlug =
    segments.length === 1
      ? segments[0]
      : segments.length === 2 && (segments[0] === "products" || segments[0] === "discovery")
        ? segments[1]
        : null;

  if (productSlug) {
    const product = content.products.find((p) => p.slug === productSlug && p.published && isDiscoveryProduct(p) === (segments[0] === "discovery"));
    if (product) {
      const title = productTitle(product);
      const description = clip(productDescription(product), 155);
      const canonicalUrl = `${SITE}${productPath(product)}`;
      const images =
        product.screenshots.length > 0
          ? product.screenshots.map((s, idx) => ({
              url: s.startsWith("/") ? SITE + s : s,
              alt:
                idx === 0
                  ? `${product.name} — ${product.tagline}`
                  : `${product.name} screenshot ${idx + 1}`,
            }))
          : [
              {
                url: `${SITE}/og-aur-labs.jpg`,
                width: 1200,
                height: 630,
                alt: `${product.name} by ${product.communityCreator || "Aur Labs"}`,
              },
            ];
      return {
        title,
        description,
        keywords: product.keyword || product.name,
        openGraph: {
          title,
          description,
          url: canonicalUrl,
          siteName: "Aur Labs",
          locale: "en_US",
          images,
          type: "website",
        },
        twitter: {
          card: "summary_large_image",
          title,
          description,
          images: images.map((i) => i.url),
        },
        alternates: {
          canonical: canonicalUrl,
        },
      };
    }
  }

  const canonicalPath = segments.length ? "/" + segments.join("/") : "";
  const canonicalUrl = `${SITE}${canonicalPath || "/"}`;

  let title = (sectionTitles[segments[0]] || "Good software. For everyone.") + " — Aur Labs";
  let description =
    sectionDescriptions[segments[0]] ||
    "An independent, non-profit software lab building useful free tools for people everywhere. Explore our work, join the team, or share a problem worth solving.";
  let image: string | undefined;
  let imageAlt: string | undefined;
  let type: "website" | "article" = "website";
  let publishedTime: string | undefined;
  let authors: string[] | undefined;

  if (segments[1] && ["journal", "research", "columns"].includes(segments[0])) {
    const article = content[segments[0] as EditorialKind].find(
      (a) => a.slug === segments[1] && a.published
    );
    if (article) {
      title = articleTitle(article);
      description = articleDescription(article);
      image = article.cover || undefined;
      imageAlt = article.coverAlt?.trim() || article.title;
      type = "article";
      publishedTime = article.publishedAt || article.date;
      authors = article.author ? [article.author] : undefined;
    }
  } else if (segments[1] === undefined && segments[0] === "products") {
    title = "The collection — Aur Labs";
  }

  const ogImages = image
    ? [
        {
          url: image.startsWith("/") ? SITE + image : image,
          alt: imageAlt || title,
        },
      ]
    : [
        {
          url: `${SITE}/og-aur-labs.jpg`,
          width: 1200,
          height: 630,
          alt: "Aur Labs — Good software. For everyone.",
        },
      ];

  return {
    title,
    description,
    robots: segments[0] === "admin" ? { index: false, follow: false } : undefined,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Aur Labs",
      locale: "en_US",
      type,
      ...(publishedTime ? { publishedTime } : {}),
      ...(authors ? { authors } : {}),
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
  };
}

function slimArticle(a: Article, keepFull: boolean): Article {
  if (keepFull) return a;
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    summary: a.summary,
    body: "",
    tag: a.tag,
    author: a.author,
    date: a.date,
    publishedAt: a.publishedAt,
    cover: a.cover,
    coverAlt: a.coverAlt,
    coverCredit: a.coverCredit,
    published: a.published,
  };
}

function slimProduct(p: Product, keepFull: boolean): Product {
  if (keepFull) {
    return {
      ...p,
      privacyPolicy: p.privacyPolicy?.trim() ? "1" : "",
      termsOfUse: p.termsOfUse?.trim() ? "1" : "",
      supportText: p.supportText?.trim() ? "1" : "",
    };
  }
  const latestRelease = p.releases.length
    ? (p.slug === "dear-diary" && p.releases[0]?.platform === "Android"
        ? p.releases.slice(0, 1)
        : [...p.releases].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1)
      ).map((r) => ({
        platform: r.platform,
        version: r.version,
        url: "",
        architecture: r.architecture,
        requirements: "",
        checksum: "",
        notes: "",
        date: r.date,
      }))
    : [];
  return {
    id: p.id,
    communityCreator: p.communityCreator,
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
    description: "",
    category: p.category,
    platforms: p.platforms,
    status: p.status,
    featured: p.featured,
    accent: p.accent,
    visual: p.visual,
    features: [],
    screenshots: p.screenshots.slice(0, 1),
    repository: p.repository,
    license: p.license,
    releases: latestRelease,
    keyword: p.keyword,
    published: p.published,
  };
}

function slimContentForRoute(
  content: SiteContent,
  segments: string[],
  activeProductSlug?: string | null
): SiteContent {
  if (segments[0] === "admin") {
    return {
      settings: content.settings,
      products: [],
      journal: [],
      research: [],
      columns: [],
      team: [],
    };
  }
  const activeKind =
    segments[1] && (segments[0] === "journal" || segments[0] === "research" || segments[0] === "columns")
      ? (segments[0] as EditorialKind)
      : null;
  const activeArticleSlug = activeKind ? segments[1] : null;
  const keepTeam = segments[0] === "about";

  return {
    settings: content.settings,
    products: content.products.map((p) => slimProduct(p, !!activeProductSlug && p.slug === activeProductSlug)),
    journal: content.journal.map((a) => slimArticle(a, activeKind === "journal" && a.slug === activeArticleSlug)),
    research: content.research.map((a) => slimArticle(a, activeKind === "research" && a.slug === activeArticleSlug)),
    columns: content.columns.map((a) => slimArticle(a, activeKind === "columns" && a.slug === activeArticleSlug)),
    team: keepTeam ? content.team : [],
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const segments = slug || [];

  let content = defaultContent;
  let storageError = false;
  try {
    content = await getPublicContent();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      content = await getPublicContent();
    } catch {
      storageError = true;
    }
  }

  const productSlug =
    segments.length === 1
      ? segments[0]
      : segments.length === 2 && (segments[0] === "products" || segments[0] === "discovery")
        ? segments[1]
        : null;

  if (productSlug) {
    const product = content.products.find((p) => p.slug === productSlug && p.published && isDiscoveryProduct(p) === (segments[0] === "discovery"));
    if (product && isDiscoveryProduct(product)) {
      return <Site content={slimContentForRoute(content, segments, product.slug)} path={productPath(product)} storageError={storageError}/>;
    }
    if (product) {
      const faqJsonLd = generateFaqJsonLd(product);
      const howToJsonLd = generateHowToJsonLd(product);
      const slimmed = slimContentForRoute(content, segments, product.slug);
      const slimmedProduct = slimmed.products.find((p) => p.slug === product.slug) || product;
      return (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={jsonLdScript(generateProductJsonLd(product))}
          />
          {faqJsonLd && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={jsonLdScript(faqJsonLd)}
            />
          )}
          {howToJsonLd && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={jsonLdScript(howToJsonLd)}
            />
          )}
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={jsonLdScript(generateBreadcrumbJsonLd(product))}
          />
          <ProductTemplate product={slimmedProduct} content={slimmed} />
        </>
      );
    }
  }

  const allowed = [
    "products",
    "discovery",
    "about",
    "journal",
    "research",
    "columns",
    "join",
    "support",
    "contact",
    "privacy",
    "terms",
    "admin",
  ];
  if (
    segments.length > 2 ||
    (segments[0] && !allowed.includes(segments[0])) ||
    (segments[1] && !["products", "journal", "research", "columns"].includes(segments[0]))
  ) {
    notFound();
  }
  if (
    segments[1] &&
    ![...content.products, ...content.journal, ...content.research, ...content.columns].some(
      (p) => p.slug === segments[1] && p.published
    )
  ) {
    notFound();
  }
  if (
    segments[1] &&
    !content[segments[0] as "products" | EditorialKind].some(
      (p) => p.slug === segments[1] && p.published
    )
  ) {
    notFound();
  }

  let pageLd: unknown = null;
  if (segments.length === 0) {
    pageLd = organizationJsonLd(content.settings);
  } else if ((segments[0] === "products" || segments[0] === "discovery") && !segments[1]) {
    pageLd = generateCollectionJsonLd(
      segments[0] === "discovery" ? "Aur Labs Discovery" : "Aur Labs Products",
      "/" + segments[0],
      content.products
        .filter((p) => p.published && isDiscoveryProduct(p) === (segments[0] === "discovery"))
        .map((p) => ({
          name: p.name,
          url: `${SITE}${productPath(p)}`,
          description: p.tagline,
        }))
    );
  } else if (
    !segments[1] &&
    (segments[0] === "journal" || segments[0] === "research" || segments[0] === "columns")
  ) {
    const kind = segments[0] as EditorialKind;
    const label =
      kind === "research"
        ? "Aur Labs Research"
        : kind === "columns"
          ? "Aur Labs Columns (Opinion)"
          : "Aur Labs Journal";
    pageLd = generateCollectionJsonLd(
      label,
      `/${kind}`,
      content[kind]
        .filter((a) => a.published)
        .map((a) => ({
          name: a.title,
          url: `${SITE}/${kind}/${a.slug}`,
          description: articleDescription(a),
        }))
    );
  } else if (
    segments[1] &&
    (segments[0] === "journal" || segments[0] === "research" || segments[0] === "columns")
  ) {
    const kind = segments[0] as EditorialKind;
    const article = content[kind].find((a) => a.slug === segments[1] && a.published);
    if (article) {
      pageLd = generateArticleJsonLd(article, kind);
    }
  }

  const slimmed = slimContentForRoute(content, segments, null);
  return (
    <>
      {pageLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(pageLd)} />
      )}
      <Site content={slimmed} path={"/" + segments.join("/")} storageError={storageError} />
    </>
  );
}
