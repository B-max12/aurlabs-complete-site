import { cleanRepoUrl, sanitizeSameOriginUrl, type Product, type Article, type EditorialKind, type Settings, type TeamMember } from "./content";
import { getOrganizationSameAs } from "./social";

export const SITE = "https://aurlabs.online";
export { sanitizeSameOriginUrl };

/** Turns the FAQ box text into question and answer pairs. Pairs are separated by a blank line; the first line is the question. */
export function parseFaq(raw?: string): { q: string; a: string }[] {
  if (!raw) return [];
  return raw
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.trim().split("\n");
      const q = (lines[0] || "").replace(/^q\s*[:.)-]\s*/i, "").trim();
      const a = lines.slice(1).join(" ").replace(/^a\s*[:.)-]\s*/i, "").replace(/\s+/g, " ").trim();
      return { q, a };
    })
    .filter((x) => x.q && x.a)
    .slice(0, 8);
}

export function clip(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 25)).replace(/[,;:.\-–—\s]+$/, "") + "…";
}

export const productTitle = (p: Product) => p.seoTitle?.trim() || `${p.name} — ${p.tagline} | Aur Labs`;
export const productDescription = (p: Product) => p.seoDescription?.trim() || clip(p.description.split("\n\n")[0] || p.description, 155);
export const articleTitle = (a: Article) => {
  const custom = a.seoTitle?.trim();
  if (custom) return clip(custom, 60);
  const withBrand = `${a.title} — Aur Labs`;
  return withBrand.length <= 60 ? withBrand : clip(a.title, 60);
};
export const articleDescription = (a: Article) =>
  a.seoDescription?.trim() ? clip(a.seoDescription.trim(), 155) : clip(a.summary, 155);

const latestRelease = (p: Product) => {
  if (p.slug === "dear-diary" && p.releases[0]?.platform === "Android") {
    return p.releases[0];
  }
  if (p.slug === "cleora" && p.releases[0]) {
    return p.releases[0];
  }
  return [...p.releases].sort((a, b) => b.date.localeCompare(a.date))[0];
};

export function productJsonLd(p: Product) {
  const url = `${SITE}/${p.slug}`;
  const release = latestRelease(p);
  const image = p.screenshots[0] ? (p.screenshots[0].startsWith("/") ? SITE + p.screenshots[0] : p.screenshots[0]) : undefined;
  const faq = parseFaq(p.faq);
  const graph: Record<string, unknown>[] = [
    {
      "@type": "SoftwareApplication",
      "@id": url + "#software",
      name: p.name,
      description: productDescription(p),
      url,
      applicationCategory: p.category === "cli" ? "DeveloperApplication" : "UtilitiesApplication",
      operatingSystem: p.platforms.join(", "),
      ...(image ? { image } : {}),
      ...(p.license ? { license: p.license } : {}),
      ...(p.status === "released" ? { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } } : {}),
      ...(release ? { softwareVersion: release.version, downloadUrl: release.url } : {}),
      ...(cleanRepoUrl(p.repository) ? { codeRepository: cleanRepoUrl(p.repository) } : {}),
      publisher: { "@type": "Organization", name: "Aur Labs", url: SITE },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Aur Labs", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: "Products", item: SITE + "/products" },
        { "@type": "ListItem", position: 3, name: p.name, item: url },
      ],
    },
  ];
  if (faq.length) graph.push({ "@type": "FAQPage", mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) });
  return { "@context": "https://schema.org", "@graph": graph };
}

export const organizationJsonLd = (settings?: Partial<Settings>) => {
  const sameAs = getOrganizationSameAs(settings);
  const rawEmail = settings?.email?.trim() || "aur@aurlabs.online";
  const email = /^aur@aurlabs\.online$/i.test(rawEmail) ? "aur@aurlabs.online" : rawEmail;
  const name = settings?.name?.trim() || "Aur Labs";
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": SITE + "/#org",
        name,
        url: SITE,
        logo: SITE + "/logo-512.png",
        description: "An independent, non-profit software lab building useful free tools for people everywhere.",
        email,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email,
          availableLanguage: "English",
        },
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": SITE + "/#site",
        name,
        url: SITE,
        inLanguage: "en",
        publisher: { "@id": SITE + "/#org" },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE}/products?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
};

export const jsonLdScript = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });

export function generateProductJsonLd(product: Product) {
  const baseUrl = SITE;
  const release = latestRelease(product);

  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: product.name,
    alternateName: product.tagline,
    description: productDescription(product),
    url: `${baseUrl}/${product.slug}`,
    applicationCategory:
      product.category === "app"
        ? "MobileApplication"
        : product.category === "cli"
          ? "DeveloperApplication"
          : "DesktopApplication",
    operatingSystem: product.platforms.join(", "),
    ...(product.status === "released"
      ? {
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            description: "Free software",
          },
          isAccessibleForFree: true,
        }
      : {}),
    author: {
      "@type": "Organization",
      name: "Aur Labs",
      url: baseUrl,
      logo: `${baseUrl}/logo-512.png`,
    },
    ...(product.license ? { license: product.license } : {}),
    ...(product.screenshots.length > 0
      ? { screenshot: product.screenshots.map((s) => (s.startsWith("http") ? s : `${baseUrl}${s}`)) }
      : {}),
    ...(release
      ? {
          softwareVersion: release.version,
          ...(release.date ? { datePublished: release.date } : {}),
          downloadUrl: release.url,
        }
      : {}),
    ...(cleanRepoUrl(product.repository) ? { codeRepository: cleanRepoUrl(product.repository) } : {}),
    featureList: product.features.join(", "),
    keywords: product.keyword || product.name,
    inLanguage: "en",
    isPartOf: {
      "@type": "WebSite",
      name: "Aur Labs",
      url: baseUrl,
    },
  };
}

export function generateFaqJsonLd(product: Product) {
  const faqs = parseFaq(product.faq);
  if (faqs.length === 0) return null;

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: {
        "@type": "Answer",
        text: a,
      },
    })),
  };
}

export function generateBreadcrumbJsonLd(product: Product) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Products",
        item: `${SITE}/products`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `${SITE}/${product.slug}`,
      },
    ],
  };
}

export function generateHowToJsonLd(product: Product) {
  const steps = (product.howToSteps || []).map((s) => s.trim()).filter(Boolean);
  if (steps.length === 0) return null;

  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `How to use ${product.name}`,
    description: productDescription(product),
    step: steps.map((text, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      text,
    })),
  };
}

export function generateArticleJsonLd(article: Article, section: EditorialKind) {
  const url = `${SITE}/${section}/${article.slug}`;
  const sectionName =
    section === "research" ? "Research" : section === "columns" ? "Columns" : "Journal";
  const image = article.cover
    ? article.cover.startsWith("/")
      ? SITE + article.cover
      : article.cover
    : `${SITE}/og-aur-labs.jpg`;
  const datePublished = article.publishedAt || article.date;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: article.title,
        description: articleDescription(article),
        articleSection: section === "columns" ? "Opinion" : sectionName,
        datePublished,
        ...(article.publishedAt && article.updatedAt
          ? { dateModified: new Date(article.updatedAt).toISOString() }
          : {}),
        author: { "@type": "Person", name: article.author || "Aur Labs" },
        publisher: {
          "@type": "Organization",
          name: "Aur Labs",
          url: SITE,
          logo: `${SITE}/logo-512.png`,
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        image,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE },
          { "@type": "ListItem", position: 2, name: sectionName, item: `${SITE}/${section}` },
          { "@type": "ListItem", position: 3, name: article.title, item: url },
        ],
      },
    ],
  };
}

export function generateProductGraphJsonLd(product: Product) {
  const baseUrl = SITE;
  const url = `${baseUrl}/${product.slug}`;
  const release = latestRelease(product);

  const softwareNode: Record<string, unknown> = {
    "@type": "SoftwareApplication",
    "@id": `${url}#software`,
    name: product.name,
    alternateName: product.tagline,
    description: productDescription(product),
    url,
    applicationCategory:
      product.category === "app"
        ? "MobileApplication"
        : product.category === "cli"
          ? "DeveloperApplication"
          : "DesktopApplication",
    operatingSystem: product.platforms.join(", "),
    ...(product.status === "released"
      ? {
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            description: "Free software",
          },
          isAccessibleForFree: true,
        }
      : { isAccessibleForFree: true }),
    author: { "@id": `${baseUrl}/#org` },
    publisher: { "@id": `${baseUrl}/#org` },
    ...(product.license ? { license: product.license } : {}),
    ...(product.screenshots.length > 0
      ? { screenshot: product.screenshots.map((s) => (s.startsWith("http") ? s : `${baseUrl}${s}`)) }
      : {}),
    ...(release
      ? {
          softwareVersion: release.version,
          ...(release.date ? { datePublished: release.date } : {}),
          downloadUrl: release.url,
        }
      : {}),
    ...(cleanRepoUrl(product.repository) ? { codeRepository: cleanRepoUrl(product.repository) } : {}),
    ...(product.features.length > 0 ? { featureList: product.features.join(", ") } : {}),
    keywords: product.keyword || product.name,
    inLanguage: "en",
    isPartOf: { "@id": `${baseUrl}/#site` },
  };

  const breadcrumbNode = {
    "@type": "BreadcrumbList",
    "@id": `${url}#breadcrumb`,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
      { "@type": "ListItem", position: 2, name: "Products", item: `${baseUrl}/products` },
      { "@type": "ListItem", position: 3, name: product.name, item: url },
    ],
  };

  const orgStub = {
    "@type": "Organization",
    "@id": `${baseUrl}/#org`,
    name: "Aur Labs",
    url: `${baseUrl}/`,
    logo: `${baseUrl}/logo-512.png`,
  };

  return {
    "@context": "https://schema.org",
    "@graph": [softwareNode, breadcrumbNode, orgStub],
  };
}

export function generateWebPageJsonLd(
  path: string,
  title: string,
  description: string,
  pageType: "AboutPage" | "ContactPage" | "WebPage",
  settings?: Partial<Settings>,
  team: TeamMember[] = []
) {
  const url = `${SITE}${path}`;
  const sameAs = getOrganizationSameAs(settings);
  const rawEmail = settings?.email?.trim() || "aur@aurlabs.online";
  const email = /^aur@aurlabs\.online$/i.test(rawEmail) ? "aur@aurlabs.online" : rawEmail;
  const name = settings?.name?.trim() || "Aur Labs";
  const crumbLabel = title.split(/\s+[—|]\s+/)[0] || title;

  const orgNode: Record<string, unknown> = {
    "@type": "Organization",
    "@id": `${SITE}/#org`,
    name,
    url: `${SITE}/`,
    logo: `${SITE}/logo-512.png`,
    email,
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(pageType === "AboutPage" && team.length > 0
      ? {
          member: team
            .filter((m) => m.published)
            .map((m) => ({
              "@type": "Person",
              name: m.name,
              jobTitle: m.role,
              ...(m.bio ? { description: m.bio } : {}),
              ...(m.url ? { sameAs: m.url } : {}),
            })),
        }
      : {}),
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": pageType,
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: "en",
        isPartOf: { "@type": "WebSite", "@id": `${SITE}/#site`, name, url: `${SITE}/` },
        about: { "@id": `${SITE}/#org` },
      },
      orgNode,
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: crumbLabel, item: url },
        ],
      },
    ],
  };
}

export function generateCollectionJsonLd(
  title: string,
  path: string,
  items: { name: string; url: string; description?: string }[]
) {
  const pageUrl = `${SITE}${path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${pageUrl}#collection`,
        name: title,
        url: pageUrl,
        isPartOf: { "@type": "WebSite", name: "Aur Labs", url: SITE },
      },
      {
        "@type": "ItemList",
        itemListElement: items.map((item, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: item.name,
          url: item.url,
          ...(item.description ? { description: item.description } : {}),
        })),
      },
    ],
  };
}
