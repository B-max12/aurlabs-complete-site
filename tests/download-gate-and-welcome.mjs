import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const root = process.cwd();

// 1. Pure schema, aggregation, and CSV sanitization tests
const {
  HEARD_FROM_OPTIONS,
  downloadLeadSchema,
  parseDownloadSubmissionRow,
  aggregateDownloadLeads,
  toCsvCell,
  buildDownloadLeadsCsv,
} = await import("../lib/download-lead.ts");

assert.ok(HEARD_FROM_OPTIONS.includes("YouTube"));
assert.ok(HEARD_FROM_OPTIONS.includes("Instagram"));
assert.ok(HEARD_FROM_OPTIONS.includes("WhatsApp Channel"));
assert.ok(HEARD_FROM_OPTIONS.includes("Other"));

const validPayload = {
  productSlug: "cleora",
  productName: "Cleora",
  version: "0.5.0",
  platform: "Linux",
  fileName: "Cleora_0.5.0_amd64.AppImage",
  downloadUrl: "https://github.com/B-max12/Cleora/releases/download/v0.5.0/Cleora_0.5.0_amd64.AppImage",
  country: "Pakistan",
  city: "Lahore",
  email: "User.Test@gmail.com",
  heardFrom: "YouTube",
  heardFromOther: "",
  visitorId: "",
  website: "",
  idempotencyKey: crypto.randomUUID(),
};

assert.equal(downloadLeadSchema.safeParse(validPayload).success, true);
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, country: "" }).success, false, "country is required");
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, city: "A" }).success, false, "city must be >= 2 chars");
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, email: "not-an-email" }).success, false, "valid email required");
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, heardFrom: "UnknownSource" }).success, false, "valid heardFrom required");
assert.equal(
  downloadLeadSchema.safeParse({ ...validPayload, heardFrom: "Other", heardFromOther: "" }).success,
  false,
  "Other requires explanation"
);
assert.equal(
  downloadLeadSchema.safeParse({ ...validPayload, heardFrom: "Other", heardFromOther: "Tech blog" }).success,
  true
);
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, website: "https://spam.example" }).success, false, "honeypot must reject");
assert.equal(downloadLeadSchema.safeParse({ ...validPayload, downloadUrl: "http://evil.example/file.exe" }).success, false, "must reject non-HTTPS URL");

// CSV formula injection protection
assert.equal(toCsvCell("=SUM(A1:A2)"), `"'=SUM(A1:A2)"`);
assert.equal(toCsvCell("+cmd|'/C calc'!A0"), `"'+cmd|'/C calc'!A0"`);
assert.equal(toCsvCell('Hello, "World"'), `'"Hello, ""World"""'`.slice(1, -1));

// Aggregation & CSV generation
const sampleLeads = [
  parseDownloadSubmissionRow({
    id: "1",
    email: "a@gmail.com",
    data: JSON.stringify({ productSlug: "cleora", productName: "Cleora", version: "0.5.0", platform: "Linux", fileName: "Cleora.AppImage", country: "Pakistan", city: "Lahore", heardFrom: "YouTube", heardFromOther: "" }),
    created_at: 1700000000000,
  }),
  parseDownloadSubmissionRow({
    id: "2",
    email: "a@gmail.com",
    data: JSON.stringify({ productSlug: "dear-diary", productName: "Dear Diary", version: "8.0.1", platform: "Android", fileName: "dear-diary.apk", country: "Pakistan", city: "Lahore", heardFrom: "Instagram", heardFromOther: "" }),
    created_at: 1700000001000,
  }),
  parseDownloadSubmissionRow({
    id: "3",
    email: "b@gmail.com",
    data: JSON.stringify({ productSlug: "cleora", productName: "Cleora", version: "0.5.0", platform: "Windows", fileName: "Cleora.exe", country: "United States", city: "Austin", heardFrom: "Other", heardFromOther: "Hacker News" }),
    created_at: 1700000002000,
  }),
];
const summary = aggregateDownloadLeads(sampleLeads);
assert.equal(summary.leadTotal, 3);
assert.equal(summary.uniqueEmails, 2);
assert.equal(summary.countryCount, 2);
assert.deepEqual(summary.byCountry[0], { label: "Pakistan", count: 2 });
assert.deepEqual(summary.byCity[0], { label: "Lahore, Pakistan", count: 2 });
assert.ok(summary.bySource.some((s) => s.label === "Other (Hacker News)" && s.count === 1));

const csv = buildDownloadLeadsCsv(sampleLeads);
assert.ok(csv.startsWith('"Email","Country","City","Heard From"'));
assert.ok(csv.includes('"a@gmail.com","Pakistan","Lahore","YouTube"'));

// 2. End-to-end API route tests (POST /api/download + GET /api/admin/downloads) with in-memory SQLite
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(fs.readFileSync(path.join(root, "drizzle/0000_huge_azazel.sql"), "utf8"));
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS download_counts (
    id TEXT PRIMARY KEY NOT NULL,
    product_slug TEXT NOT NULL,
    version TEXT NOT NULL,
    platform TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    last_at INTEGER NOT NULL
  );
`);

// Seed published Cleora product so resolveVerifiedReleaseUrl finds it
sqlite
  .prepare("INSERT INTO content (id, kind, data, published, deleted, updated_at) VALUES (?,?,?,?,?,?)")
  .run(
    "cleora",
    "products",
    JSON.stringify({
      id: "cleora",
      slug: "cleora",
      name: "Cleora",
      tagline: "Offline disk cleaner",
      description: "Free offline disk cleaner and storage intelligence.",
      category: "software",
      platforms: ["Linux", "Windows", "macOS"],
      status: "released",
      featured: true,
      accent: "lavender",
      visual: "notes",
      features: [],
      screenshots: [],
      repository: "https://github.com/B-max12/Cleora",
      license: "MIT",
      releases: [],
      published: true,
    }),
    1,
    0,
    Date.now()
  );

// Seed owner admin unlock for GET /api/admin/downloads
const unlockToken = "test-owner-unlock-token-1234567890";
const shaHex = (s) => crypto.createHash("sha256").update(s).digest("hex");
sqlite
  .prepare("INSERT INTO administrators (id, user_id, username, password_hash, salt, created_at) VALUES (?,?,?,?,?,?)")
  .run("owner", "owner-1", "awab", "hash", "salt", Date.now());
sqlite
  .prepare("INSERT INTO admin_unlocks (token_hash, user_id, expires_at) VALUES (?,?,?)")
  .run(shaHex(unlockToken), "owner-1", Date.now() + 600_000);

globalThis.__TEST_SQLITE__ = sqlite;

const mockDbCode = `
const sqlite = globalThis.__TEST_SQLITE__;
class Statement {
  constructor(q, p = []) { this.q = q; this.p = p; }
  bind(...p) { return new Statement(this.q, p); }
  async all() { return { results: sqlite.prepare(this.q).all(...this.p) }; }
  async first() { return sqlite.prepare(this.q).get(...this.p) ?? null; }
  async run() { sqlite.prepare(this.q).run(...this.p); return { success: true }; }
}
export const db = {
  prepare: (q) => new Statement(q),
  async batch(stmts) { const out = []; for (const s of stmts) out.push((await s.all()).results); return out; }
};
export function sql() {
  return (strings, ...vals) => {
    const q = strings.join("?").replace(/public\\./g, "");
    if (/^\\s*select/i.test(q)) return Promise.resolve(sqlite.prepare(q).all(...vals));
    sqlite.prepare(q).run(...vals);
    return Promise.resolve([]);
  };
}
`;
const mockDbUrl = "data:text/javascript;base64," + Buffer.from(mockDbCode).toString("base64");
const mockReactUrl = "data:text/javascript;base64," + Buffer.from("export const cache = (fn) => fn;").toString("base64");
const mockNextCacheUrl = "data:text/javascript;base64," + Buffer.from("export const unstable_cache = (fn) => fn;").toString("base64");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/db" || specifier === "./db") return { url: mockDbUrl, shortCircuit: true };
    if (specifier === "react") return { url: mockReactUrl, shortCircuit: true };
    if (specifier === "next/cache") return { url: mockNextCacheUrl, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const target = path.join(root, specifier.slice(2));
      const full = fs.existsSync(target + ".ts") ? target + ".ts" : target;
      return { url: pathToFileURL(full).href, shortCircuit: true };
    }
    if (specifier.startsWith("./") && context.parentURL?.startsWith("file://")) {
      const dir = path.dirname(new URL(context.parentURL).pathname);
      const target = path.resolve(dir, specifier);
      if (fs.existsSync(target + ".ts")) return { url: pathToFileURL(target + ".ts").href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const downloadRoute = await import("../app/api/download/route.ts");
const adminDownloadsRoute = await import("../app/api/admin/downloads/route.ts");

const makeReq = (body, origin = "https://aurlabs.online") =>
  new Request("https://aurlabs.online/api/download", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin,
      "x-forwarded-for": "203.0.113.55",
    },
    body: JSON.stringify(body),
  });

// Cross-origin blocked
assert.equal((await downloadRoute.POST(makeReq(validPayload, "https://evil.example"))).status, 403);

// Missing fields blocked
assert.equal((await downloadRoute.POST(makeReq({ ...validPayload, country: "", city: "" }))).status, 400);

// Untrusted open-redirect downloadUrl blocked
assert.equal(
  (
    await downloadRoute.POST(
      makeReq({
        ...validPayload,
        idempotencyKey: crypto.randomUUID(),
        downloadUrl: "https://evil.example/trojan.exe",
      })
    )
  ).status,
  404
);

// Valid submission persists in submissions + increments download_counts
const okRes = await downloadRoute.POST(makeReq(validPayload));
assert.equal(okRes.status, 201);
const okJson = await okRes.json();
assert.equal(okJson.ok, true);
assert.equal(okJson.saved, true);
assert.equal(okJson.downloadUrl, validPayload.downloadUrl);

// Idempotent retry returns 200 without duplicating row
const retryRes = await downloadRoute.POST(makeReq(validPayload));
assert.equal(retryRes.status, 200);
assert.equal(sqlite.prepare("SELECT count(*) AS n FROM submissions WHERE kind = 'download'").get().n, 1);

// Admin downloads endpoint requires auth & returns rich aggregated insights
assert.equal(
  (await adminDownloadsRoute.GET(new Request("https://aurlabs.online/api/admin/downloads"))).status,
  401
);
const adminRes = await adminDownloadsRoute.GET(
  new Request("https://aurlabs.online/api/admin/downloads", {
    headers: { "x-aur-unlock": unlockToken },
  })
);
assert.equal(adminRes.status, 200);
const adminData = await adminRes.json();
assert.equal(adminData.leadTotal, 1);
assert.equal(adminData.uniqueEmails, 1);
assert.equal(adminData.leads[0].email, "user.test@gmail.com");
assert.equal(adminData.leads[0].country, "Pakistan");
assert.equal(adminData.leads[0].city, "Lahore");
assert.equal(adminData.leads[0].heardFrom, "YouTube");
assert.deepEqual(adminData.byCountry, [{ label: "Pakistan", count: 1 }]);
assert.deepEqual(adminData.bySource, [{ label: "YouTube", count: 1 }]);

// 3. Verify UI wiring for welcome popup & download gate
const visitorSrc = fs.readFileSync(path.join(root, "app/visitor.tsx"), "utf8");
assert.ok(visitorSrc.includes("POPUP_SEEN_KEY"), "visitor.tsx must restore once-per-session welcome login/signup popup");
assert.ok(visitorSrc.includes('!location.pathname.startsWith("/admin")'), "welcome popup must never open on /admin");

const templatesSrc = fs.readFileSync(path.join(root, "app/product-templates.tsx"), "utf8");
assert.ok(templatesSrc.includes("interceptDownloadClick"), "product-templates.tsx must intercept software downloads with the pre-download modal");

const siteSrc = fs.readFileSync(path.join(root, "app/site.tsx"), "utf8");
assert.ok(siteSrc.includes("<DownloadGateModal/>"), "Footer must mount DownloadGateModal globally for public pages");

console.log("Welcome login/signup popup, pre-download survey gate, API persistence, and Studio analytics checks passed.");
