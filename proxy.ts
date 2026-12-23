import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Legacy product slug aliases observed in Google Search Console (Aurelis -> GrabIt).
const LEGACY_PRODUCT_REDIRECTS: Record<string, string> = {
  aurelis: "/grabit",
  "aureli-s": "/grabit",
};

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const path = url.pathname.toLowerCase();

  // Direct legacy slug redirects (single hop 301 -> canonical product page)
  const directLegacy = LEGACY_PRODUCT_REDIRECTS[path.replace(/^\//, "")];
  if (directLegacy) {
    url.pathname = directLegacy;
    return NextResponse.redirect(url, 301);
  }

  // Redirect /products/slug -> /slug (or legacy product target in 1 hop)
  const match = path.match(/^\/products\/([a-z0-9-]+)$/);
  if (match) {
    url.pathname = LEGACY_PRODUCT_REDIRECTS[match[1]] || `/${match[1]}`;
    return NextResponse.redirect(url, 301);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/products/:slug+", "/aurelis", "/aureli-s"],
};
