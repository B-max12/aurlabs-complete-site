import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = resolve(root, "lib/db.ts");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/cache") return { url: "aur-test:next-cache", shortCircuit: true };
    if (specifier === "next/server") return { url: "aur-test:next-server", shortCircuit: true };
    if (specifier.startsWith("@/")) {
      specifier = pathToFileURL(resolve(root, specifier.slice(2))).href;
    }
    try {
      const r = next(specifier, context);
      return r;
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
      return { format: "module", source: "export const revalidatePath = () => {};", shortCircuit: true };
    }
    if (url === "aur-test:next-server") {
      return { format: "module", source: "export const after = (fn) => {};", shortCircuit: true };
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

const { defaultContent, cleanRepoUrl } = await import("../lib/content.ts");
const {
  validateSocialUrl,
  getSocialLinks,
  getOrganizationSameAs,
  VERIFIED_SOCIAL_DEFAULTS,
} = await import("../lib/social.ts");
const { settingsSchema } = await import("../lib/validation.ts");
const { organizationJsonLd } = await import("../lib/seo.ts");
const { readContent } = await import("../lib/server.ts");
const admin = await import("../app/api/admin/route.ts");
const contentApi = await import("../app/api/content/route.ts");
const { SocialLinks } = await import("../app/social-links.tsx");

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};
const eq = (a, b, msg) => {
  assert.equal(a, b, msg);
  checks++;
};
const deepEq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  checks++;
};

const req = (body, { token = "", origin = "https://aur.test", method = "POST", path = "/api/admin" } = {}) =>
  new Request("https://aur.test" + path, {
    method,
    headers: {
      ...(origin ? { origin } : {}),
      "content-type": "application/json",
      ...(token ? { "x-aur-unlock": token } : {}),
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });

const callAdmin = async (body, opts) => {
  const res = await admin.POST(req(body, opts));
  return { status: res.status, data: await res.json() };
};

// 1. Verified destinations & blank unverified defaults
eq(defaultContent.settings.githubUrl, "https://github.com/B-max12/aurlabs-complete-site", "Default GitHub URL set");
eq(defaultContent.settings.instagramUrl, "https://www.instagram.com/aur_labs/", "Default Instagram URL set");
eq(defaultContent.settings.whatsappUrl, "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y", "Default WhatsApp Channel URL set");
eq(defaultContent.settings.youtubeUrl, "https://www.youtube.com/@aurlabs", "Default YouTube URL set");
eq(defaultContent.settings.facebookUrl, "https://www.facebook.com/people/Aur-Labs/61596970122791/", "Default Facebook Page URL set");
eq(defaultContent.settings.tiktokUrl, "https://www.tiktok.com/@open.dot1", "Default TikTok URL set");
eq(defaultContent.settings.linkedinUrl, "", "LinkedIn stays blank until a public Company Page URL exists");
ok(settingsSchema.safeParse(defaultContent.settings).success, "Default settings pass schema validation");

// 2. Strict URL validation: valid platform URLs
ok(validateSocialUrl("facebookUrl", "https://www.facebook.com/1511096122087881").ok, "Numeric Facebook Page URL accepted");
ok(validateSocialUrl("facebookUrl", "https://www.facebook.com/people/Aur-Labs/61596970122791/").ok, "Canonical Facebook Page URL accepted");
ok(validateSocialUrl("whatsappUrl", "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y").ok, "WhatsApp Channel URL accepted");
ok(validateSocialUrl("tiktokUrl", "https://www.tiktok.com/@aurlabs").ok, "Confirmed TikTok @handle URL accepted");
ok(validateSocialUrl("linkedinUrl", "https://www.linkedin.com/company/aur-labs").ok, "Confirmed LinkedIn Company Page accepted");
ok(validateSocialUrl("youtubeUrl", "https://www.youtube.com/@aurlabs").ok, "YouTube @handle URL accepted");
ok(validateSocialUrl("instagramUrl", "https://www.instagram.com/aur_labs/").ok, "Instagram profile URL accepted");
ok(validateSocialUrl("xUrl", "https://x.com/aurlabs").ok, "X profile URL accepted");
ok(validateSocialUrl("discordUrl", "https://discord.gg/aurlabs").ok, "Discord invite URL accepted");

// 3. Strict URL validation: reject unsafe schemes, credentials, lookalikes, admin links, and post URLs
const invalidCases = [
  ["githubUrl", "http://github.com/B-max12/aurlabs-complete-site", "non-HTTPS"],
  ["githubUrl", "javascript:alert(1)", "javascript scheme"],
  ["githubUrl", "https://user:pass@github.com/B-max12/aurlabs-complete-site", "credentials"],
  ["githubUrl", "https://github.com@evil.com/aurlabs", "userinfo spoof"],
  ["githubUrl", "https://github.com.evil.com/B-max12/aurlabs-complete-site", "lookalike subdomain"],
  ["githubUrl", "https://evil-github.com/B-max12/aurlabs-complete-site", "lookalike domain"],
  ["githubUrl", "https://github.com:8443/B-max12/aurlabs-complete-site", "custom port"],
  ["githubUrl", "https://github.com/", "bare homepage"],
  ["instagramUrl", "https://github.com/aur_labs", "wrong platform host"],
  ["instagramUrl", "https://www.instagram.com/p/C12345678/", "individual post URL"],
  ["instagramUrl", "https://www.instagram.com/reel/C12345678/", "individual reel URL"],
  ["instagramUrl", "https://instagrarn.com/aur_labs/", "typosquat lookalike"],
  ["whatsappUrl", "https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv", "WhatsApp group invite rejected"],
  ["whatsappUrl", "https://wa.me/923001234567", "WhatsApp chat link rejected"],
  ["whatsappUrl", "https://whatsapp.com/channel/", "incomplete channel URL"],
  ["youtubeUrl", "https://studio.youtube.com/channel/UCiRAlbKS4SOzQwYV7SDNZHQ", "YouTube Studio admin link"],
  ["youtubeUrl", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "individual YouTube video"],
  ["youtubeUrl", "https://youtu.be/dQw4w9WgXcQ", "youtu.be video shortlink"],
  ["facebookUrl", "https://business.facebook.com/1511096122087881", "Facebook Business Suite admin link"],
  ["facebookUrl", "https://www.facebook.com/people/Aur-Labs/61596970122791/posts/9999", "individual Facebook post"],
  ["facebookUrl", "https://www.facebook.com/groups/aurlabs", "Facebook group link"],
  ["facebookUrl", "https://www.facebook.com/profile.php", "profile.php without numeric id"],
  ["tiktokUrl", "https://www.tiktok.com/@aurlabs/video/1234567890", "individual TikTok video"],
  ["tiktokUrl", "https://www.tiktok.com/aurlabs", "TikTok URL missing @handle"],
  ["linkedinUrl", "https://www.linkedin.com/in/awab-hammad-128aa4300", "personal LinkedIn profile rejected"],
  ["linkedinUrl", "https://www.linkedin.com/company/aur-labs/admin/", "LinkedIn admin link rejected"],
  ["xUrl", "https://x.com/aurlabs/status/123456789", "individual X post rejected"],
  ["discordUrl", "https://discord.com/channels/123/456", "Discord channel URL rejected"],
];

for (const [key, url, label] of invalidCases) {
  const res = validateSocialUrl(key, url);
  ok(!res.ok, `Rejected ${key} (${label}): ${url}`);
  const schemaRes = settingsSchema.safeParse({ ...defaultContent.settings, [key]: url });
  ok(!schemaRes.success, `settingsSchema rejected ${key} (${label})`);
}

// 4. Corrupt/invalid data in storage never renders public links or sameAs
const corruptSettings = {
  ...defaultContent.settings,
  githubUrl: "javascript:alert(1)",
  instagramUrl: "https://evil.com/aur_labs",
  whatsappUrl: "https://chat.whatsapp.com/group123",
  youtubeUrl: "http://youtube.com/channel/UCiRAlbKS4SOzQwYV7SDNZHQ",
  facebookUrl: "https://business.facebook.com/1511096122087881",
  tiktokUrl: "https://www.tiktok.com/@aur/video/123",
  linkedinUrl: "https://www.linkedin.com/in/someone",
  xUrl: "",
  discordUrl: "",
};
deepEq(getSocialLinks(corruptSettings), [], "Invalid stored URLs produce zero public links");
deepEq(getOrganizationSameAs(corruptSettings), [], "Invalid stored URLs produce zero sameAs entries");

// 5. Organization JSON-LD sameAs logic
const defaultOrgLd = organizationJsonLd(defaultContent.settings);
const defaultOrgNode = defaultOrgLd["@graph"].find((n) => n["@type"] === "Organization");
deepEq(
  defaultOrgNode.sameAs,
  [
    VERIFIED_SOCIAL_DEFAULTS.youtubeUrl,
    VERIFIED_SOCIAL_DEFAULTS.instagramUrl,
    VERIFIED_SOCIAL_DEFAULTS.whatsappUrl,
    VERIFIED_SOCIAL_DEFAULTS.facebookUrl,
    VERIFIED_SOCIAL_DEFAULTS.tiktokUrl,
  ],
  "Organization sameAs includes verified brand profiles and excludes personal-user repo URL & blanks"
);

const withOrgGithubAndLinkedin = organizationJsonLd({
  ...defaultContent.settings,
  githubUrl: "https://github.com/aurlabs",
  linkedinUrl: "https://www.linkedin.com/company/aur-labs",
  discordUrl: "https://discord.gg/aurlabs",
});
const expandedOrgNode = withOrgGithubAndLinkedin["@graph"].find((n) => n["@type"] === "Organization");
ok(expandedOrgNode.sameAs.includes("https://github.com/aurlabs"), "Single-segment GitHub org URL included in sameAs");
ok(expandedOrgNode.sameAs.includes("https://www.linkedin.com/company/aur-labs"), "Confirmed LinkedIn Company Page included in sameAs");
ok(!expandedOrgNode.sameAs.includes("https://discord.gg/aurlabs"), "Discord invite excluded from sameAs");

// 6. Older settings record compatibility (missing facebookUrl, tiktokUrl, whatsappUrl)
const olderRecord = {
  name: "Aur Labs",
  email: "aur@Aurlabs.online",
  tagline: defaultContent.settings.tagline,
  heroLine1: defaultContent.settings.heroLine1,
  heroLine2: defaultContent.settings.heroLine2,
  heroDescription: defaultContent.settings.heroDescription,
  mission: defaultContent.settings.mission,
  about: defaultContent.settings.about,
  introVideo: "",
  donationIntro: defaultContent.settings.donationIntro,
  donationUrl: "",
  donationMonthlyUrl: "",
  donationProvider: defaultContent.settings.donationProvider,
  donationTransparency: defaultContent.settings.donationTransparency,
  githubUrl: "https://github.com/B-max12/aurlabs-complete-site",
  youtubeUrl: "",
  xUrl: "https://x.com/aurlabs",
  linkedinUrl: "",
  instagramUrl: "",
  discordUrl: "",
  footerNote: defaultContent.settings.footerNote,
  hiring: true,
  auriGuides: {},
};
sqlite
  .prepare("INSERT INTO content (id, kind, data, published, deleted, updated_at) VALUES ('site-settings','settings',?,1,0,?)")
  .run(JSON.stringify(olderRecord), Date.now());

const loadedOlder = await readContent();
eq(loadedOlder.settings.githubUrl, "https://github.com/B-max12/aurlabs-complete-site", "Older record preserves existing githubUrl");
eq(loadedOlder.settings.xUrl, "https://x.com/aurlabs", "Older record preserves other platform field (xUrl)");
eq(loadedOlder.settings.youtubeUrl, VERIFIED_SOCIAL_DEFAULTS.youtubeUrl, "Pre-migration legacy record picks up verified YouTube default");
eq(loadedOlder.settings.instagramUrl, VERIFIED_SOCIAL_DEFAULTS.instagramUrl, "Pre-migration legacy record picks up verified Instagram default");
eq(loadedOlder.settings.whatsappUrl, VERIFIED_SOCIAL_DEFAULTS.whatsappUrl, "Missing whatsappUrl in older record loads cleanly");
eq(loadedOlder.settings.facebookUrl, VERIFIED_SOCIAL_DEFAULTS.facebookUrl, "Missing facebookUrl in older record loads cleanly");
eq(loadedOlder.settings.tiktokUrl, VERIFIED_SOCIAL_DEFAULTS.tiktokUrl, "Missing tiktokUrl in older record loads verified TikTok default");
eq(loadedOlder.settings.linkedinUrl, "", "LinkedIn stays blank in older record");

// 7. Studio save, reload persistence, invalid URL rejection, and clearing defaults
process.env.AUR_ADMIN_SETUP_TOKEN = "social-test-setup-token-with-at-least-32-chars";
const setup = await callAdmin({
  action: "setup",
  username: "owneradmin",
  password: "strong-owner-password-2026",
  setupToken: process.env.AUR_ADMIN_SETUP_TOKEN,
});
eq(setup.status, 200, "Admin setup succeeds");
const token = setup.data.unlockToken;

// 7a. Older backup without new social fields restores cleanly
const restoreOld = await callAdmin({ action: "restore_backup", content: { settings: olderRecord } }, { token });
eq(restoreOld.status, 200, "Restoring older backup without facebook/tiktok/whatsapp succeeds");

// 7b. Adding verified links in Studio persists across reload & /api/content
const addedSettings = {
  ...defaultContent.settings,
  tiktokUrl: "https://www.tiktok.com/@aurlabs",
  linkedinUrl: "https://www.linkedin.com/company/aur-labs",
};
const saveAdded = await callAdmin({ action: "save", kind: "settings", data: addedSettings }, { token });
eq(saveAdded.status, 200, "Saving settings with verified links succeeds");

const reloadedAdded = await (await contentApi.GET()).json();
eq(reloadedAdded.settings.instagramUrl, "https://www.instagram.com/aur_labs/", "Instagram persists on reload");
eq(reloadedAdded.settings.whatsappUrl, "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y", "WhatsApp Channel persists on reload");
eq(reloadedAdded.settings.youtubeUrl, "https://www.youtube.com/@aurlabs", "YouTube persists on reload");
eq(reloadedAdded.settings.facebookUrl, "https://www.facebook.com/people/Aur-Labs/61596970122791/", "Facebook persists on reload");
eq(reloadedAdded.settings.tiktokUrl, "https://www.tiktok.com/@aurlabs", "Added TikTok persists on reload");
eq(reloadedAdded.settings.linkedinUrl, "https://www.linkedin.com/company/aur-labs", "Added LinkedIn persists on reload");

// 7c. Invalid URL save rejected with HTTP 400 and does NOT clobber stored value
const saveInvalid = await callAdmin(
  {
    action: "save",
    kind: "settings",
    data: { ...addedSettings, whatsappUrl: "https://chat.whatsapp.com/notachannel" },
  },
  { token }
);
eq(saveInvalid.status, 400, "Invalid WhatsApp group URL rejected on save");
const afterInvalid = await readContent();
eq(afterInvalid.settings.whatsappUrl, "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y", "Previous valid WhatsApp Channel preserved after failed save");

// 7d. Clearing ALL social fields in Studio removes them everywhere, even though defaults exist
const clearedSettings = {
  ...addedSettings,
  githubUrl: "",
  youtubeUrl: "",
  instagramUrl: "",
  whatsappUrl: "",
  facebookUrl: "",
  tiktokUrl: "",
  linkedinUrl: "",
  xUrl: "",
  discordUrl: "",
};
const saveCleared = await callAdmin({ action: "save", kind: "settings", data: clearedSettings }, { token });
eq(saveCleared.status, 200, "Clearing all social fields in Studio succeeds");

const reloadedCleared = await readContent();
deepEq(getSocialLinks(reloadedCleared.settings), [], "Clearing fields removes all links on reload despite non-empty defaults");
const clearedOrgLd = organizationJsonLd(reloadedCleared.settings);
const clearedOrgNode = clearedOrgLd["@graph"].find((n) => n["@type"] === "Organization");
eq(clearedOrgNode.sameAs, undefined, "Clearing all social fields omits sameAs from Organization JSON-LD");
eq(
  renderToStaticMarkup(React.createElement(SocialLinks, { settings: reloadedCleared.settings, variant: "footer" })),
  "",
  "Footer social block omitted when all fields cleared"
);
eq(
  renderToStaticMarkup(React.createElement(SocialLinks, { settings: reloadedCleared.settings, variant: "contact" })),
  "",
  "Contact social block omitted when all fields cleared"
);

// 8. Footer & Contact rendering consistency, labels, icons, accessible names, rel="noopener noreferrer"
const footerHtml = renderToStaticMarkup(
  React.createElement(SocialLinks, { settings: defaultContent.settings, variant: "footer" })
);
const contactHtml = renderToStaticMarkup(
  React.createElement(SocialLinks, { settings: defaultContent.settings, variant: "contact" })
);

const extractAnchors = (html) =>
  [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1],
    text: m[2].replace(/<[^>]+>/g, "").trim(),
    tag: m[0],
  }));

const footerLinks = extractAnchors(footerHtml);
const contactLinks = extractAnchors(contactHtml);

eq(footerLinks.length, 6, "Footer renders all 6 verified default social links");
eq(contactLinks.length, 6, "Contact renders the exact same 6 social links");
deepEq(
  footerLinks.map((x) => [x.text, x.href]),
  contactLinks.map((x) => [x.text, x.href]),
  "Footer and Contact render identical labels, URLs, and order"
);
ok(footerHtml.includes("Follow Aur Labs"), "Footer includes Follow Aur Labs heading");
ok(
  footerHtml.includes("Follow Aur Labs for product demos, release notes, and new tools."),
  "Footer includes Follow Aur Labs copy"
);
ok(contactHtml.includes("Follow Aur Labs"), "Contact includes Follow Aur Labs heading");
ok(footerLinks.some((x) => x.text === "WhatsApp Channel"), "WhatsApp is labeled 'WhatsApp Channel'");
ok(!footerHtml.includes("WhatsApp Group") && !footerHtml.includes("WhatsApp Chat"), "WhatsApp never labeled Group or Chat");

for (const link of [...footerLinks, ...contactLinks]) {
  ok(link.tag.includes('target="_blank"'), `Link ${link.text} opens in a new tab`);
  ok(link.tag.includes('rel="noopener noreferrer"'), `Link ${link.text} includes rel="noopener noreferrer"`);
  ok(link.tag.includes(`aria-label="Follow Aur Labs on ${link.text} (opens in a new tab)"`), `Link ${link.text} has accessible name`);
  ok(link.tag.includes("<svg"), `Link ${link.text} uses a local inline SVG icon`);
}

// 9. CSS accessibility, keyboard focus, touch spacing, and mobile responsiveness checks
const themeCss = readFileSync(resolve(root, "app/public-theme.css"), "utf8");
ok(themeCss.includes(".footer-social > li > a:focus-visible"), "Visible keyboard focus styles defined for footer social links");
ok(themeCss.includes(".contact-socials > li > a:focus-visible"), "Visible keyboard focus styles defined for contact social links");
ok(themeCss.includes("min-height: 44px"), "Comfortable mobile touch target height (>=44px) configured");
ok(themeCss.includes("flex-wrap: wrap"), "Social lists wrap cleanly without mobile horizontal overflow");

// 10. Existing analytics untouched & no social embeds/SDKs added
const layoutSrc = readFileSync(resolve(root, "app/layout.tsx"), "utf8");
ok(layoutSrc.includes("tracker.metricool.com/resources/be.js"), "Existing Metricool analytics integration preserved");
ok(!layoutSrc.includes("connect.facebook.net") && !layoutSrc.includes("platform.twitter.com"), "No third-party social SDKs added");

// 11. Site-wide polish: cleanRepoUrl, WebSite SearchAction & inLanguage JSON-LD
eq(cleanRepoUrl("https://github.com/B-max12/dear_diary.git"), "https://github.com/B-max12/dear_diary", "cleanRepoUrl strips trailing .git");
eq(cleanRepoUrl("https://github.com/B-max12/Cleora"), "https://github.com/B-max12/Cleora", "cleanRepoUrl preserves clean URL");
const webSiteNode = defaultOrgLd["@graph"].find((n) => n["@type"] === "WebSite");
eq(webSiteNode.inLanguage, "en", "WebSite JSON-LD declares inLanguage");
eq(webSiteNode.potentialAction?.["@type"], "SearchAction", "WebSite JSON-LD declares SearchAction");
eq(webSiteNode.potentialAction?.target?.urlTemplate, "https://aurlabs.online/products?q={search_term_string}", "SearchAction targets /products?q=...");

console.log(`All ${checks} social media integration checks passed.`);
