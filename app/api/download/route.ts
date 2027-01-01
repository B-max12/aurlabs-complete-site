import { readContent, clientIp, rateLimit, sameOrigin, parseBody, json, database } from "@/lib/server";
import { syncDearDiaryProduct } from "@/lib/dear-diary-release";
import { syncCleoraProduct } from "@/lib/cleora-release";
import { downloadLeadSchema } from "@/lib/download-lead";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

// Visitors reach a file through this address so downloads can be counted. It only ever redirects to a download
// address that is saved on a published product in the admin, never to an address taken from the request.
const NOT_PEOPLE = /bot|crawl|spider|slurp|preview|curl|wget|python|axios|headless|monitor|lighthouse|pagespeed|uptime/i;
const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|.*\.local)$/i;

export function isSafeDownloadTarget(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    if (!u.hostname || PRIVATE_HOST_RE.test(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function isTrustedFallbackTarget(rawUrl: string): boolean {
  if (!isSafeDownloadTarget(rawUrl)) return false;
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (host === "aurlabs.online" || host.endsWith(".aurlabs.online")) return true;
    if (host === "github.com" && /^\/B-max12\/[^/]+\/releases\/download\//.test(u.pathname)) return true;
    return false;
  } catch {
    return false;
  }
}

async function resolveVerifiedReleaseUrl(
  slug: string,
  requestedUrl: string,
  os: string,
  version: string
): Promise<{ url: string; platform: string; version: string } | null> {
  let reqIndex = Number.NaN;
  let reqOs = os;
  let reqVersion = version;
  let directCandidate = requestedUrl;

  if (requestedUrl.startsWith("/api/download?")) {
    try {
      const parsed = new URL(requestedUrl, "https://aurlabs.online");
      reqOs = parsed.searchParams.get("os") || reqOs;
      reqVersion = parsed.searchParams.get("v") || reqVersion;
      const rParam = parsed.searchParams.get("r");
      if (rParam !== null && rParam !== "") reqIndex = Number(rParam);
      directCandidate = "";
    } catch {
      return null;
    }
  }

  try {
    const raw = (await readContent()).products.find((p) => p.slug === slug);
    const product = raw ? syncCleoraProduct(syncDearDiaryProduct(raw)) : undefined;
    if (product) {
      if (directCandidate) {
        const exact = product.releases.find((r) => r.url === directCandidate);
        if (exact && isSafeDownloadTarget(exact.url)) {
          return { url: exact.url, platform: exact.platform, version: exact.version };
        }
        return null;
      }
      const byIndex = Number.isInteger(reqIndex) ? product.releases[reqIndex] : undefined;
      if (byIndex && byIndex.platform === reqOs && (!reqVersion || byIndex.version === reqVersion) && isSafeDownloadTarget(byIndex.url)) {
        return { url: byIndex.url, platform: byIndex.platform, version: byIndex.version };
      }
      const match = [...product.releases]
        .filter((r) => (!reqOs || r.platform === reqOs) && (!reqVersion || r.version === reqVersion))
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      if (match && isSafeDownloadTarget(match.url)) {
        return { url: match.url, platform: match.platform, version: match.version };
      }
      return null;
    }
  } catch {
    // Database temporarily unavailable — still only allow official trusted release URLs
  }

  if (directCandidate && isTrustedFallbackTarget(directCandidate)) {
    return { url: directCandidate, platform: reqOs, version: reqVersion };
  }
  return null;
}

async function handle(req: Request, count: boolean) {
  const q = new URL(req.url).searchParams;
  const slug = q.get("p") || "";
  const os = q.get("os") || "";
  const version = q.get("v") || "";
  const index = Number(q.get("r"));
  const back = (path: string) =>
    new Response(null, { status: 302, headers: { ...headers, Location: new URL(path, req.url).toString() } });
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return back("/products");

  let product;
  try {
    const raw = (await readContent()).products.find((p) => p.slug === slug);
    product = raw ? syncCleoraProduct(syncDearDiaryProduct(raw)) : undefined;
  } catch {
    return back("/" + slug);
  }
  if (!product) return back("/products");

  const byIndex = Number.isInteger(index) ? product.releases[index] : undefined;
  const release =
    byIndex && byIndex.platform === os && byIndex.version === version
      ? byIndex
      : [...product.releases]
          .filter((r) => r.platform === os && (!version || r.version === version))
          .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!release || !isSafeDownloadTarget(release.url)) return back("/" + slug);

  if (count && !NOT_PEOPLE.test(req.headers.get("user-agent") || "") && !req.headers.get("sec-purpose")) {
    try {
      const key = `${slug}|${release.version}|${release.platform}`;
      // One count per visitor per file every 10 minutes, so refreshing the page does not inflate the number.
      if (await rateLimit("dl:" + clientIp(req) + ":" + key, 1, 600000)) {
        await sql()`insert into public.download_counts (id, product_slug, version, platform, count, last_at)
          values (${key}, ${slug}, ${release.version}, ${release.platform}, 1, ${Date.now()})
          on conflict (id) do update set count = download_counts.count + 1, last_at = excluded.last_at`;
      }
    } catch {
      /* counting must never block a download */
    }
  }
  return new Response(null, { status: 302, headers: { ...headers, Location: release.url } });
}

/**
 * Records a user's pre-download details (country, city, email for future updates, and how they heard about Aur Labs),
 * increments download counts, and returns the verified HTTPS release download URL.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return json({ error: "Please start your download directly from our website." }, 403);
  }

  let input: unknown;
  try {
    input = await parseBody(req, 20000);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Invalid request." }, 400);
  }

  const parsed = downloadLeadSchema.safeParse(input);
  if (!parsed.success) {
    return json(
      {
        error: parsed.error.issues[0]?.message || "Please complete all required fields.",
        fields: parsed.error.flatten().fieldErrors,
      },
      400
    );
  }

  const data = parsed.data;
  const verified = await resolveVerifiedReleaseUrl(
    data.productSlug,
    data.downloadUrl,
    data.platform,
    data.version
  );
  if (!verified) {
    return json({ error: "That software download link could not be verified." }, 404);
  }

  const emailLower = data.email.toLowerCase();
  const displayName = `${data.city}, ${data.country}`.slice(0, 120);
  const payload = {
    productSlug: data.productSlug,
    productName: data.productName,
    version: verified.version || data.version,
    platform: verified.platform || data.platform,
    fileName: data.fileName,
    country: data.country,
    city: data.city,
    heardFrom: data.heardFrom,
    heardFromOther: data.heardFrom === "Other" ? data.heardFromOther : "",
    visitorId: data.visitorId,
  };

  let saved = false;
  try {
    const prior = await database()
      .prepare("SELECT id FROM submissions WHERE id = ?")
      .bind(data.idempotencyKey)
      .first();
    if (prior) {
      return json(
        {
          ok: true,
          saved: true,
          downloadUrl: verified.url,
          reference: data.idempotencyKey.slice(0, 8),
        },
        200
      );
    }

    const ip = clientIp(req);
    if (!(await rateLimit("dl-lead:" + ip, 25, 3600000))) {
      return json(
        { error: "Too many download requests in a short time. Please wait a bit and try again." },
        429
      );
    }

    await database()
      .prepare(
        "INSERT OR IGNORE INTO submissions (id,kind,name,email,data,status,created_at) VALUES (?,?,?,?,?,'new',?)"
      )
      .bind(data.idempotencyKey, "download", displayName, emailLower, JSON.stringify(payload), Date.now())
      .run();
    saved = true;

    try {
      const countKey = `${data.productSlug}|${payload.version}|${payload.platform}`;
      if (await rateLimit("dl:" + ip + ":" + countKey, 1, 600000)) {
        await sql()`insert into public.download_counts (id, product_slug, version, platform, count, last_at)
          values (${countKey}, ${data.productSlug}, ${payload.version}, ${payload.platform}, 1, ${Date.now()})
          on conflict (id) do update set count = download_counts.count + 1, last_at = excluded.last_at`;
      }
    } catch {
      /* counter table failure never blocks the saved registration or download */
    }
  } catch (err) {
    console.error("Download lead save failed", err instanceof Error ? err.message : "unknown");
    // Still return the verified download URL so a transient DB issue never blocks a real user from downloading.
    return json(
      {
        ok: true,
        saved: false,
        downloadUrl: verified.url,
        reference: data.idempotencyKey.slice(0, 8),
      },
      200
    );
  }

  return json(
    {
      ok: true,
      saved,
      downloadUrl: verified.url,
      reference: data.idempotencyKey.slice(0, 8),
    },
    201
  );
}

export const GET = (req: Request) => handle(req, true);
export const HEAD = (req: Request) => handle(req, false);
