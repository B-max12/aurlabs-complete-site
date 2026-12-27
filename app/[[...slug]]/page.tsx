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
  generateCollectionJsonLd,
  generateProductGraphJsonLd,
  generateWebPageJsonLd,
  jsonLdScript,
  organizationJsonLd,
  productDescription,
  productTitle,
} from "@/lib/seo";
import { ProductTemplate } from "@/app/product-templates";
import Site from "../site";
import { isDiscoveryProduct, productPath } from "@/lib/discovery";

export const revalidate = 60;

type Props = {
  params: Promise<{ slug?: string[] }>;
  searchParams?: Promise<{ page?: string }>;
};

const sectionTitles: Record<string, string> = {
  products: "Free Desktop, Android & CLI Software Collection — Aur Labs",
  discovery: "Discovery — Curated Open-Source Community Tools | Aur Labs",
  about: "About Aur Labs — Independent Non-Profit Software Lab",
  journal: "Aur Labs Journal — Software Engineering Notes & Guides",
  research: "Aur Labs Research — AI, Systems & Accessibility Studies",
  columns: "Aur Labs Columns — Opinion on Software & Independent Tech",
  join: "Join Aur Labs — Volunteer on Free Open-Source Software",
  support: "Support Aur Labs — Help Keep Useful Software Free Forever",
  contact: "Contact Aur Labs — Support, Feedback & Collaboration",
  privacy: "Privacy Policy — How Aur Labs Protects Your Data",
  terms: "Terms of Use — Aur Labs Website & Free Software",
  admin: "Admin studio — Aur Labs",
};

const sectionDescriptions: Record<string, string> = {
  discovery:
    "Discover curated open-source projects from independent creators, complete with official downloads and direct links to original GitHub repositories.",
  products:
    "Free desktop software, Android apps, and CLI tools built by Aur Labs. Browse available releases with SHA-256 checksums, zero ads, and no price tags.",
  about:
    "Aur Labs is an independent, non-profit software lab building free, privacy-first tools for everyday tasks. Meet the team and learn how we work.",
  journal:
    "Engineering notes, QA checklists, and build logs from Aur Labs: how we design, test, and ship free software for desktop, Android, and Linux.",
  research:
    "Evidence-led explorations from Aur Labs on local AI systems, software accessibility, benchmarks, and human-centered computing.",
  columns:
    "Signed opinion columns and perspectives from Aur Labs on accessible software, open tools, AI reliability, and independent technology.",
  join:
    "Volunteer with Aur Labs to build free, open-source desktop, mobile, and CLI software alongside an independent non-profit engineering team.",
  support:
    "Support Aur Labs to help cover hosting, domains, and testing so useful, ad-free software stays free and accessible for everyone.",
  contact:
    "Contact the Aur Labs team to report a bug, request product support, suggest an open-source tool, or share an everyday problem worth solving.",
  privacy:
    "Read how Aur Labs handles website forms, privacy-first analytics, and data retention in plain language, with zero ad trackers or data sales.",
  terms:
    "Read the plain-language terms governing the Aur Labs website, open-source downloads, volunteer applications, and optional donations.",
  admin: "Admin studio for managing Aur Labs content.",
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

  const canonicalPath = segments.length ? "/" + segments.join("/") : "/";
  const canonicalUrl = `${SITE}${canonicalPath}`;

  let title =
    sectionTitles[segments[0]] || "Aur Labs — Free Open-Source Desktop, Mobile & CLI Software";
  let description =
    sectionDescriptions[segments[0]] ||
    "An independent, non-profit software lab building free desktop, mobile, and CLI tools for everyone. Explore our apps, read the lab journal, or join us.";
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
    ? ((p.slug === "dear-diary" && p.releases[0]?.platform === "Android") || p.slug === "cleora"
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
  const keepTeam = segments[0] === "about" || !!activeArticleSlug;

  return {
    settings: content.settings,
    products: content.products.map((p) => slimProduct(p, !!activeProductSlug && p.slug === activeProductSlug)),
    journal: content.journal.map((a) => slimArticle(a, activeKind === "journal" && a.slug === activeArticleSlug)),
    research: content.research.map((a) => slimArticle(a, activeKind === "research" && a.slug === activeArticleSlug)),
    columns: content.columns.map((a) => slimArticle(a, activeKind === "columns" && a.slug === activeArticleSlug)),
    team: keepTeam ? content.team : [],
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  const requestedPage = Math.max(1, Number.parseInt(resolvedSearch?.page || "1", 10) || 1);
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
      const slimmed = slimContentForRoute(content, segments, product.slug);
      const slimmedProduct = slimmed.products.find((p) => p.slug === product.slug) || product;
      return (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={jsonLdScript(generateProductGraphJsonLd(product))}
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
  } else if (
    !segments[1] &&
    ["about", "contact", "join", "support", "privacy", "terms"].includes(segments[0])
  ) {
    const seg = segments[0];
    const pageType =
      seg === "about" ? "AboutPage" : seg === "contact" ? "ContactPage" : "WebPage";
    pageLd = generateWebPageJsonLd(
      `/${seg}`,
      sectionTitles[seg] || seg,
      sectionDescriptions[seg] || "",
      pageType,
      content.settings,
      seg === "about" ? content.team : []
    );
  }

  const slimmed = slimContentForRoute(content, segments, null);
  return (
    <>
      {pageLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(pageLd)} />
      )}
      <Site
        content={slimmed}
        path={"/" + segments.join("/")}
        storageError={storageError}
        initialPage={requestedPage}
      />
    </>
  );
}
