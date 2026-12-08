import type { Product } from "./content";

export function isDiscoveryProduct(product: Pick<Product, "communityCreator">): boolean {
  return Boolean(product.communityCreator?.trim());
}

export function productPath(product: Pick<Product, "communityCreator" | "slug">): string {
  return (isDiscoveryProduct(product) ? "/discovery/" : "/") + product.slug;
}

/** Discovery links point to a repository root, never a GitHub account page or a redirect. */
export function discoveryRepo(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.origin !== "https://github.com" || url.username || url.password || url.search || url.hash) return null;
    const match = /^\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9_.-]{1,100})\/?$/.exec(url.pathname);
    if (!match || [".", ".."].includes(match[2]) || match[2].endsWith(".git")) return null;
    return match[1] + "/" + match[2];
  } catch {
    return null;
  }
}
