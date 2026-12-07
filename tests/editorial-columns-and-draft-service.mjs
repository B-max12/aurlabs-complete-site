import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = resolve(root, "lib/db.ts");
const revalidatedPaths = [];

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/cache") return { url: "aur-test:next-cache", shortCircuit: true };
    if (specifier === "next/server") return { url: "aur-test:next-server", shortCircuit: true };
    if (specifier === "next/navigation") return { url: "aur-test:next-navigation", shortCircuit: true };
    if (specifier.startsWith("@/")) {
      specifier = pathToFileURL(resolve(root, specifier.slice(2))).href;
    }
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") || specifier.startsWith("file:")) {
        const base = new URL(specifier, context.parentURL).href;
        for (const ext of [".ts", ".tsx"]) {
          const url = base + ext;
          if (existsSync(fileURLToPath(url))) {
            if (fileURLToPath(url) === dbPath) return { url: "aur-test:db", shortCircuit: true };
            return { url, shortCircuit: true };
          }
        }
      }
      throw error;
    }
  },
  load(url, context, next) {
    if (url === "aur-test:next-cache") {
      return {
        format: "module",
        source: "export const revalidatePath = (p) => { globalThis.__aurRevalidated.push(p); };",
        shortCircuit: true,
      };
    }
    if (url === "aur-test:next-server") {
      return { format: "module", source: "export const after = (fn) => {};", shortCircuit: true };
    }
    if (url === "aur-test:next-navigation") {
      return { format: "module", source: "export const notFound = () => { throw new Error('NEXT_NOT_FOUND'); };", shortCircuit: true };
    }
    if (url === "aur-test:db" || (url.startsWith("file:") && fileURLToPath(url) === dbPath)) {
      return {
        format: "module",
        source: "export const db = globalThis.__aurTestDb; export const sql = () => globalThis.__aurTestSql;",
        shortCircuit: true,
      };
    }
    if (/\.tsx?$/.test(url)) {
      const src = readFileSync(fileURLToPath(url), "utf8");
      const out = ts.transpileModule(src, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText;
      return { format: "module", source: out, shortCircuit: true };
    }
    return next(url, context);
  },
});

globalThis.__aurRevalidated = revalidatedPaths;
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(resolve(root, "drizzle/0000_huge_azazel.sql"), "utf8"));
sqlite.exec("CREATE TABLE media_blobs (id text PRIMARY KEY NOT NULL, data blob NOT NULL);");

class Statement {
  constructor(sqlStr, args = []) {
    this.sqlStr = sqlStr;
    this.args = args;
  }
  bind(...args) {
    return new Statement(this.sqlStr, args);
  }
  async first() {
    return sqlite.prepare(this.sqlStr).get(...this.args) || null;
  }
  async all() {
    return { results: sqlite.prepare(this.sqlStr).all(...this.args) };
  }
  async run() {
    sqlite.prepare(this.sqlStr).run(...this.args);
    return { success: true };
  }
}

globalThis.__aurTestDb = {
  prepare: (q) => new Statement(q),
  batch: async (stmts) => {
    sqlite.exec("BEGIN");
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      sqlite.exec("COMMIT");
      return out;
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  },
};

globalThis.__aurTestSql = (strings, ...vals) => {
  const query = strings.reduce((acc, s, i) => acc + s + (i < vals.length ? "?" : ""), "");
  return sqlite.prepare(query).all(...vals);
};

const admin = await import("../app/api/admin/route.ts");
const draftsCollection = await import("../app/api/editorial/drafts/route.ts");
const draftsItem = await import("../app/api/editorial/drafts/[id]/route.ts");
const contentApi = await import("../app/api/content/route.ts");
const sitemapMod = await import("../app/sitemap.ts");
const rssFeed = await import("../app/feed.xml/route.ts");
const jsonFeed = await import("../app/feed.json/route.ts");
const { readContent } = await import("../lib/server.ts");
const { defaultContent } = await import("../lib/content.ts");
const { productSchema } = await import("../lib/validation.ts");
const { generateArticleJsonLd, articleTitle, articleDescription } = await import("../lib/seo.ts");
const { karachiDateString, resolveEditorialIdempotencyKey } = await import("../lib/draft-service.ts");

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};
const eq = (a, b, msg) => {
  assert.equal(a, b, msg);
  checks++;
};

const adminReq = (body, { token = "", origin = "https://aur.test", method = "POST", path = "/api/admin" } = {}) =>
  new Request("https://aur.test" + path, {
    method,
    headers: {
      ...(origin ? { origin } : {}),
      "content-type": "application/json",
      ...(token ? { "x-aur-unlock": token } : {}),
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });

const svcReq = (body, { token = "", method = "POST", path = "/api/editorial/drafts", idempotencyKey = "" } = {}) =>
  new Request("https://aur.test" + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    ...(method === "GET" || method === "DELETE" ? {} : { body: JSON.stringify(body) }),
  });

const callAdmin = async (body, opts) => {
  const res = await admin.POST(adminReq(body, opts));
  return { status: res.status, data: await res.json() };
};

// 1. Setup owner + team admin (confirm 30-min human session preserved)
process.env.AUR_ADMIN_SETUP_TOKEN = "test-setup-token-with-at-least-32-chars-999";
const setup = await callAdmin({
  action: "setup",
  username: "owneruser",
  password: "strong-owner-password-2026",
  setupToken: process.env.AUR_ADMIN_SETUP_TOKEN,
});
eq(setup.status, 200, "Owner setup succeeds");
const ownerToken = setup.data.unlockToken;
const ttlMs = setup.data.expiresAt - Date.now();
ok(ttlMs > 29 * 60 * 1000 && ttlMs <= 30 * 60 * 1000 + 2000, "Human admin session stays 30 minutes");

const teamInv = await callAdmin({ action: "team_invite", name: "Editor Ali", email: "ali@aurlabs.test" }, { token: ownerToken });
const teamLogin = await callAdmin({ action: "team_unlock", email: "ali@aurlabs.test", accessToken: teamInv.data.accessToken });
const teamToken = teamLogin.data.unlockToken;

// Team admin CANNOT create, rotate, or revoke service identities
eq((await callAdmin({ action: "service_create", name: "Unauthorized Bot" }, { token: teamToken })).status, 403, "Team admin blocked from creating service keys");

// 2. Owner creates two dedicated draft-only service identities (svcA and svcB)
const svcA = await callAdmin({ action: "service_create", name: "Scheduler A", expiresInDays: 30 }, { token: ownerToken });
eq(svcA.status, 200, "Owner creates draft service A");
const tokenA = svcA.data.accessToken;
ok(tokenA.startsWith("aur_draft_"), "Service token uses aur_draft_ prefix");

const svcB = await callAdmin({ action: "service_create", name: "Scheduler B", expiresInDays: 30 }, { token: ownerToken });
eq(svcB.status, 200, "Owner creates draft service B");
const tokenB = svcB.data.accessToken;

// Draft service token CANNOT access normal admin endpoints
eq((await admin.GET(adminReq(null, { method: "GET", token: tokenA }))).status, 401, "Draft service token rejected by GET /api/admin");
eq((await callAdmin({ action: "revoke_sessions" }, { token: tokenA })).status, 401, "Draft service token rejected by POST /api/admin");

// Human admin token CANNOT be used as draft service bearer token
const humanOnSvc = await draftsCollection.GET(svcReq(null, { method: "GET", token: ownerToken }));
eq(humanOnSvc.status, 401, "Human admin unlock token rejected on draft service endpoint");

// 3. Authorized draft creation for Columns (with cover alt, credit, SEO title/desc, references)
const columnPayload = {
  kind: "columns",
  slug: "why-offline-tools-matter",
  title: "Why Offline Tools Still Matter",
  summary: "An opinion column on building calm software that works without an always-on connection.",
  body: "Good tools stay dependable when your connection drops.\n\n## Designing for autonomy\n\nLocal files and predictable behavior outlast cloud trends.",
  tag: "Opinion",
  author: "Awab Ur Rehman",
  date: "2026-12-01", // Reporting/event date distinct from publication date
  cover: "https://aurlabs.online/assets/aur-sculpture.png",
  coverAlt: "Abstract chrome sculpture representing resilient software",
  coverCredit: "Aur Labs Studio",
  seoTitle: "Why Offline Tools Matter — Opinion",
  seoDescription: "Opinion column on resilient, offline-first software design.",
  references: [{ label: "Aur Labs", url: "https://aurlabs.online/" }],
};

const createCol = await draftsCollection.POST(svcReq(columnPayload, { token: tokenA }));
eq(createCol.status, 201, "Authorized draft service creates Column draft");
const colRes = await createCol.json();
eq(colRes.status, "draft", "Created column returns status=draft");
eq(colRes.deduplicated, false, "First create is not deduplicated");
eq(colRes.idempotencyKey, `${karachiDateString()}:columns`, "Default idempotency key uses Asia/Karachi date + kind");
eq(colRes.draft.published, false, "Created draft has published=false");
eq(colRes.draft.publishedAt, undefined, "Draft has no publishedAt timestamp");
eq(colRes.draft.coverAlt, columnPayload.coverAlt, "Cover alt text stored on draft");
eq(colRes.draft.coverCredit, columnPayload.coverCredit, "Cover credit stored on draft");

// 4. Idempotent retry returns same stable ID without duplicating
const retryCol = await draftsCollection.POST(svcReq(columnPayload, { token: tokenA }));
eq(retryCol.status, 200, "Retry on same Karachi date + kind returns 200");
const retryData = await retryCol.json();
eq(retryData.id, colRes.id, "Retry returns same stable draft ID");
eq(retryData.deduplicated, true, "Retry marks deduplicated=true");

// Service can read back its own drafts & update its own unpublished draft
const listA = await (await draftsCollection.GET(svcReq(null, { method: "GET", token: tokenA }))).json();
eq(listA.count, 1, "No duplicate draft created on retry; service reads back 1 draft");

const patchA = await draftsItem.PATCH(
  svcReq({ summary: "Updated opinion summary after automated grammar pass." }, { method: "PATCH", token: tokenA, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(patchA.status, 200, "Service updates its own unpublished draft");
const patchAData = await patchA.json();
eq(patchAData.draft.summary, "Updated opinion summary after automated grammar pass.", "Draft summary updated");
eq(patchAData.draft.published, false, "Updated draft remains unpublished");

// 5. Security enforcement: blocked publish, non-editorial kind, delete, cross-account read/write
const pubAttempt = await draftsCollection.POST(
  svcReq({ ...columnPayload, slug: "Sneaky-pub", published: true }, { token: tokenA, idempotencyKey: "2026-12-05:columns-pub" })
);
eq(pubAttempt.status, 403, "POST with published=true blocked (403)");

const patchPub = await draftsItem.PATCH(
  svcReq({ published: true }, { method: "PATCH", token: tokenA, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(patchPub.status, 403, "PATCH with published=true blocked (403)");

const prodAttempt = await draftsCollection.POST(
  svcReq({ ...columnPayload, kind: "products", slug: "evil-prod" }, { token: tokenA })
);
eq(prodAttempt.status, 403, "Non-editorial content type blocked (403)");

const delAttempt = await draftsItem.DELETE(
  svcReq(null, { method: "DELETE", token: tokenA, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(delAttempt.status, 403, "DELETE via draft service blocked (403)");

// Cross-account isolation: svcB cannot read or update svcA's draft
const crossRead = await draftsItem.GET(
  svcReq(null, { method: "GET", token: tokenB, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(crossRead.status, 403, "Cross-account draft GET blocked (403)");

const crossPatch = await draftsItem.PATCH(
  svcReq({ title: "Hijacked title" }, { method: "PATCH", token: tokenB, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(crossPatch.status, 403, "Cross-account draft PATCH blocked (403)");

const listB = await (await draftsCollection.GET(svcReq(null, { method: "GET", token: tokenB }))).json();
eq(listB.count, 0, "Service B cannot see Service A's drafts in list");

// 6. Private drafts absent from public content, /api/content, /sitemap.xml, /feed.xml, /feed.json
const publicContent = await readContent(false);
ok(!publicContent.columns.some((c) => c.slug === "why-offline-tools-matter"), "Draft column absent from public readContent");
const apiContentData = await (await contentApi.GET()).json();
ok(!apiContentData.columns.some((c) => c.slug === "why-offline-tools-matter"), "Draft column absent from /api/content");
const draftSitemap = await sitemapMod.default();
ok(!draftSitemap.some((u) => u.url.includes("why-offline-tools-matter")), "Draft column absent from /sitemap.xml");
const draftRss = await (await rssFeed.GET()).text();
ok(!draftRss.includes("why-offline-tools-matter"), "Draft column absent from /feed.xml");
const draftJsonFeed = await (await jsonFeed.GET()).json();
ok(!draftJsonFeed.items.some((i) => i.url.includes("why-offline-tools-matter")), "Draft column absent from /feed.json");

// Existing content remains intact & protected product slug blocks "columns"
ok(publicContent.journal.some((j) => j.slug === "why-we-build-for-everyone"), "Existing journal content intact");
ok(publicContent.research.some((r) => r.slug === "making-useful-tools-more-accessible"), "Existing research content intact");
ok(!productSchema.safeParse({ ...defaultContent.products[0], slug: "columns" }).success, "Reserved slug 'columns' blocked for products");

// 7. Key rotation, revocation, and expiration
const rotated = await callAdmin({ action: "service_rotate", id: svcA.data.service.id }, { token: ownerToken });
eq(rotated.status, 200, "Owner rotates service A key");
const tokenA2 = rotated.data.accessToken;
eq((await draftsCollection.GET(svcReq(null, { method: "GET", token: tokenA }))).status, 401, "Old rotated token immediately rejected");
eq((await draftsCollection.GET(svcReq(null, { method: "GET", token: tokenA2 }))).status, 200, "New rotated token works");

const revoked = await callAdmin({ action: "service_revoke", id: svcB.data.service.id }, { token: ownerToken });
eq(revoked.status, 200, "Owner revokes service B");
const revokedRes = await draftsCollection.GET(svcReq(null, { method: "GET", token: tokenB }));
eq(revokedRes.status, 401, "Revoked credential rejected (401)");
eq((await revokedRes.json()).code, "auth_revoked", "Revoked credential returns auth_revoked code");

// Env secret-store token with expiration + owner revocation
process.env.AUR_DRAFT_SERVICE_SECRET = "env-secret-store-token-at-least-32-chars-001";
process.env.AUR_DRAFT_SERVICE_EXPIRES_AT = "2020-01-01T00:00:00Z";
const expiredRes = await draftsCollection.GET(svcReq(null, { method: "GET", token: process.env.AUR_DRAFT_SERVICE_SECRET }));
eq(expiredRes.status, 401, "Expired credential rejected (401)");
eq((await expiredRes.json()).code, "auth_expired", "Expired credential returns auth_expired code");

process.env.AUR_DRAFT_SERVICE_EXPIRES_AT = "2099-01-01T00:00:00Z";
eq((await draftsCollection.GET(svcReq(null, { method: "GET", token: process.env.AUR_DRAFT_SERVICE_SECRET }))).status, 200, "Valid env secret-store credential accepted");
eq((await callAdmin({ action: "service_revoke", id: "service:env" }, { token: ownerToken })).status, 200, "Owner revokes env service credential");
eq((await draftsCollection.GET(svcReq(null, { method: "GET", token: process.env.AUR_DRAFT_SERVICE_SECRET }))).status, 401, "Revoked env credential rejected");

// 8. Human approves & publishes the Column draft + new Journal & Research articles
revalidatedPaths.length = 0;
const pubCol = await callAdmin(
  {
    action: "save",
    kind: "columns",
    data: { ...patchAData.draft, published: true },
  },
  { token: teamToken }
);
eq(pubCol.status, 200, "Authorized human publishes service-created column draft");
ok(typeof pubCol.data.publishedAt === "string" && pubCol.data.publishedAt.endsWith("Z"), "Server sets UTC publishedAt on first publish");
ok(revalidatedPaths.includes("/sitemap.xml") && revalidatedPaths.includes("/feed.xml") && revalidatedPaths.includes("/feed.json"), "Publishing invalidates sitemap and both feeds");

// Once published, the draft service can no longer modify it!
const writePublished = await draftsItem.PATCH(
  svcReq({ title: "Attempt after publish" }, { method: "PATCH", token: tokenA2, path: `/api/editorial/drafts/${colRes.id}` }),
  { params: Promise.resolve({ id: colRes.id }) }
);
eq(writePublished.status, 403, "Draft service blocked from editing already-published article (403)");

// Subsequent human edit preserves publishedAt while keeping reporting date separate
const firstPublishedAt = pubCol.data.publishedAt;
await new Promise((r) => setTimeout(r, 15));
const editCol = await callAdmin(
  {
    action: "save",
    kind: "columns",
    data: { ...patchAData.draft, title: "Why Offline Tools Still Matter (Edited)", published: true },
  },
  { token: ownerToken }
);
eq(editCol.status, 200, "Human edits published column");
eq(editCol.data.publishedAt, firstPublishedAt, "Original UTC publishedAt preserved on edit");

// Publish Journal and Research test articles through CMS -> verify immediate sitemap + feed inclusion
const pubJournal = await callAdmin(
  {
    action: "save",
    kind: "journal",
    data: {
      id: "test-journal-live",
      slug: "staging-journal-test",
      title: "Staging Journal Article",
      summary: "Confirming canonical Journal URLs enter sitemap.xml without redeploy.",
      body: "Journal body text with enough characters to pass validation cleanly.",
      tag: "From the lab",
      author: "Aur Labs",
      date: "2026-12-04",
      cover: "",
      coverAlt: "",
      coverCredit: "",
      seoTitle: "",
      seoDescription: "",
      video: "",
      references: [],
      published: true,
    },
  },
  { token: ownerToken }
);
eq(pubJournal.status, 200, "Journal test article published via CMS");

const pubResearch = await callAdmin(
  {
    action: "save",
    kind: "research",
    data: {
      id: "test-research-live",
      slug: "staging-research-test",
      title: "Staging Research Article",
      summary: "Confirming canonical Research URLs enter sitemap.xml without redeploy.",
      body: "Research body text with enough characters to pass validation cleanly.",
      tag: "Research direction",
      author: "Aur Labs",
      date: "2026-12-04",
      cover: "",
      coverAlt: "",
      coverCredit: "",
      seoTitle: "",
      seoDescription: "",
      video: "",
      references: [],
      published: true,
    },
  },
  { token: ownerToken }
);
eq(pubResearch.status, 200, "Research test article published via CMS");

// Also save a draft journal article to confirm drafts stay out of sitemap
const draftJournal = await callAdmin(
  {
    action: "save",
    kind: "journal",
    data: {
      id: "test-journal-draft",
      slug: "private-journal-draft",
      title: "Private Journal Draft",
      summary: "This draft must never appear in sitemap.xml or feeds.",
      body: "Private draft content that stays hidden until a human publishes it.",
      tag: "From the lab",
      author: "Aur Labs",
      date: "2026-12-05",
      cover: "",
      published: false,
    },
  },
  { token: ownerToken }
);
eq(draftJournal.status, 200, "Private journal draft saved");

// Verify sitemap.xml contains canonical URLs without redeploy and excludes drafts
const liveSitemap = await sitemapMod.default();
const urls = liveSitemap.map((x) => x.url);
ok(urls.includes("https://aurlabs.online/columns"), "/columns index in sitemap.xml");
ok(urls.includes("https://aurlabs.online/columns/why-offline-tools-matter"), "Published column canonical URL in sitemap.xml");
ok(urls.includes("https://aurlabs.online/journal/staging-journal-test"), "Published journal canonical URL in sitemap.xml");
ok(urls.includes("https://aurlabs.online/research/staging-research-test"), "Published research canonical URL in sitemap.xml");
ok(!urls.includes("https://aurlabs.online/journal/private-journal-draft"), "Unpublished draft excluded from sitemap.xml");
ok(!existsSync(resolve(root, "public/sitemap.xml")), "Duplicate static public/sitemap.xml removed");
ok(!existsSync(resolve(root, "public/robots.txt")), "Duplicate static public/robots.txt removed");
ok(urls.includes("https://aurlabs.online/aur-notes"), "Product canonical URL /<slug> in sitemap.xml");
ok(!urls.some((u) => /\/products\/[^/]+$/.test(u)), "No redirecting /products/<slug> URLs in sitemap.xml");
ok(!urls.some((u) => /^https:\/\/aurlabs\.online\/[^/]+\/(privacy|terms|support)$/.test(u)), "No per-product legal subpages diluting sitemap.xml");

// 9. Verify publishedAt in Article JSON-LD & both feeds, and NO invented hours for older articles
const liveContent = await readContent(false);
const liveCol = liveContent.columns.find((c) => c.slug === "why-offline-tools-matter");
const olderJournal = liveContent.journal.find((j) => j.slug === "why-we-build-for-everyone");
eq(liveCol.date, "2026-12-01", "Reporting date kept separate from publishedAt");
eq(liveCol.publishedAt, firstPublishedAt, "Published column carries preserved UTC publishedAt");
eq(olderJournal.publishedAt, undefined, "Older seed article does NOT have invented publishedAt");

// Editing an already-published older article must NOT invent publishedAt hours!
sqlite.prepare("INSERT INTO content (id, kind, data, published, deleted, updated_at) VALUES (?, ?, ?, 1, 0, ?)").run(
  "legacy-art",
  "journal",
  JSON.stringify({ ...olderJournal, id: "legacy-art", slug: "legacy-article" }),
  Date.now()
);
const editLegacy = await callAdmin(
  { action: "save", kind: "journal", data: { ...olderJournal, id: "legacy-art", slug: "legacy-article", title: "Legacy Edited", published: true } },
  { token: ownerToken }
);
eq(editLegacy.status, 200, "Legacy already-published article edit succeeds");
eq(editLegacy.data.publishedAt, undefined, "Editing legacy already-published article does not invent publication hours");

const colJsonLd = generateArticleJsonLd(liveCol, "columns");
eq(colJsonLd["@graph"][0].datePublished, firstPublishedAt, "Article JSON-LD uses UTC publishedAt");
eq(colJsonLd["@graph"][0].articleSection, "Opinion", "Column JSON-LD sets articleSection=Opinion");
eq(articleTitle(liveCol), "Why Offline Tools Matter — Opinion", "Custom SEO title used");
eq(articleDescription(liveCol), "Opinion column on resilient, offline-first software design.", "Custom SEO description used");

const legacyJsonLd = generateArticleJsonLd(olderJournal, "journal");
eq(legacyJsonLd["@graph"][0].datePublished, "2026-10-11", "Older article JSON-LD keeps date-only without invented hours");

const liveRss = await (await rssFeed.GET()).text();
ok(liveRss.includes("why-offline-tools-matter") && liveRss.includes("<pubDate>" + new Date(firstPublishedAt).toUTCString() + "</pubDate>"), "RSS feed includes column with UTC publishedAt");
ok(liveRss.includes("<dc:date>2026-10-11</dc:date>"), "RSS feed keeps older article date-only without inventing hours");
ok(!liveRss.includes("private-journal-draft"), "RSS feed excludes private drafts");

const liveJf = await (await jsonFeed.GET()).json();
const jfCol = liveJf.items.find((i) => i.url.includes("why-offline-tools-matter"));
const jfOld = liveJf.items.find((i) => i.url.includes("why-we-build-for-everyone"));
eq(jfCol.date_published, firstPublishedAt, "JSON feed uses UTC publishedAt for newly published column");
ok(jfCol.tags.includes("Opinion"), "JSON feed tags column with Opinion");
eq(jfOld.date_published, "2026-10-11", "JSON feed does not invent hours for older article");
ok(!liveJf.items.some((i) => i.url.includes("private-journal-draft")), "JSON feed excludes private drafts");

// Idempotency helper check for different kinds on same date
eq(
  resolveEditorialIdempotencyKey("journal", undefined, new Date("2026-12-05T10:00:00Z")),
  "2026-12-05:journal",
  "Asia/Karachi idempotency key scopes journal"
);
eq(
  resolveEditorialIdempotencyKey("columns", undefined, new Date("2026-12-05T20:00:00Z")),
  "2026-12-06:columns",
  "Asia/Karachi (+05:00) rolls date over at 19:00 UTC"
);

const draftLogin = await import("../app/api/editorial/drafts/login/route.ts");

// 11. Draft Editor login (name + token)
const svc3 = await callAdmin(
  { action: "service_create", name: "Editor UI Tester", expiresInDays: 30 },
  { token: ownerToken }
);
eq(svc3.status, 200, "Owner creates draft editor identity for login test");

const goodEditorLogin = await draftLogin.POST(
  new Request("https://aur.test/api/editorial/drafts/login", {
    method: "POST",
    headers: { origin: "https://aur.test", "content-type": "application/json" },
    body: JSON.stringify({ name: "editor ui tester", token: svc3.data.accessToken }),
  })
);
eq(goodEditorLogin.status, 200, "Draft editor login succeeds with matching name + token");
const goodEditorJson = await goodEditorLogin.json();
eq(goodEditorJson.role, "draft_editor", "Draft editor login returns draft_editor role");

const wrongNameLogin = await draftLogin.POST(
  new Request("https://aur.test/api/editorial/drafts/login", {
    method: "POST",
    headers: { origin: "https://aur.test", "content-type": "application/json" },
    body: JSON.stringify({ name: "Wrong Name", token: svc3.data.accessToken }),
  })
);
eq(wrongNameLogin.status, 401, "Draft editor login rejects wrong name");

const crossOriginEditorLogin = await draftLogin.POST(
  new Request("https://aur.test/api/editorial/drafts/login", {
    method: "POST",
    headers: { origin: "https://evil.test", "content-type": "application/json" },
    body: JSON.stringify({ name: "Editor UI Tester", token: svc3.data.accessToken }),
  })
);
eq(crossOriginEditorLogin.status, 403, "Draft editor login blocks cross-origin requests");

await callAdmin({ action: "service_revoke", id: svc3.data.service.id }, { token: ownerToken });
const revokedEditorLogin = await draftLogin.POST(
  new Request("https://aur.test/api/editorial/drafts/login", {
    method: "POST",
    headers: { origin: "https://aur.test", "content-type": "application/json" },
    body: JSON.stringify({ name: "Editor UI Tester", token: svc3.data.accessToken }),
  })
);
eq(revokedEditorLogin.status, 401, "Revoked draft editor token rejected at login");

console.log(`PASS: ${checks} editorial, Columns, draft-service, sitemap, and publishedAt assertions passed.`);
sqlite.close();
