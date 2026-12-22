import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const releasePath = path.join(root, "public/dear-diary/release.json");
assert.equal(fs.existsSync(releasePath), true, "public/dear-diary/release.json must exist");

const rawReleaseText = fs.readFileSync(releasePath, "utf8");
assert.equal(/<[A-Z0-9_]+>|PLACEHOLDER|TODO/i.test(rawReleaseText), false, "release.json must not contain placeholders");

const manifest = JSON.parse(rawReleaseText);

// Strict AppUpdateService schema checks
assert.equal(manifest.packageId, "com.yourname.deardiary");
assert.match(manifest.versionName, /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/);
assert.equal(Number.isInteger(manifest.versionCode), true);
assert.ok(manifest.versionCode > 8, `versionCode (${manifest.versionCode}) must be > 8`);
assert.equal(manifest.minAndroidSdk, 26);

const apkUrl = new URL(manifest.apkUrl);
assert.equal(apkUrl.protocol, "https:");
assert.ok(
  ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com", "aurlabs.online"].includes(
    apkUrl.hostname
  ),
  `Unexpected apkUrl host: ${apkUrl.hostname}`
);
assert.match(apkUrl.pathname, /dear-diary-v[\d.]+-android-universal\.apk$/);

assert.match(manifest.sha256, /^[a-f0-9]{64}$/);
assert.match(manifest.signingCertSha256, /^[a-f0-9]{64}$/);
assert.equal(Number.isInteger(manifest.sizeBytes), true);
assert.ok(manifest.sizeBytes > 1_000_000, `sizeBytes (${manifest.sizeBytes}) must be a real APK size`);
assert.equal(typeof manifest.changelog, "string");
assert.ok(manifest.changelog.trim().length >= 20, "changelog must be descriptive");

// Check lib/dear-diary-release.ts exports & helpers
const {
  DEAR_DIARY_RELEASE,
  DEAR_DIARY_RELEASE_PATH,
  DEAR_DIARY_GITHUB_RELEASES_URL,
  DEAR_DIARY_HIGHLIGHTS,
  isValidDearDiaryRelease,
  formatApkSizeMb,
  androidSdkRequirementLabel,
  syncDearDiaryProduct,
} = await import("../lib/dear-diary-release.ts");

assert.deepEqual(DEAR_DIARY_RELEASE, manifest);
assert.equal(DEAR_DIARY_RELEASE_PATH, "/dear-diary/release.json");
assert.equal(DEAR_DIARY_GITHUB_RELEASES_URL, "https://github.com/B-max12/dear_diary/releases/latest");
assert.equal(isValidDearDiaryRelease(manifest), true);
assert.equal(isValidDearDiaryRelease({ ...manifest, packageId: "com.evil.app" }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, versionCode: 8 }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, apkUrl: "http://github.com/a/b.apk" }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, apkUrl: "https://evil.example/a.apk" }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, sha256: "not-a-hash" }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, signingCertSha256: "ABCDEF" }), false);
assert.equal(isValidDearDiaryRelease({ ...manifest, sizeBytes: 0 }), false);

assert.match(formatApkSizeMb(manifest.sizeBytes), /^\d+\.\d MB$/);
assert.equal(androidSdkRequirementLabel(26), "Android 8.0+ (API 26)");

// Verify syncDearDiaryProduct overwrites stale CMS Android release and preserves non-Android builds
const staleDearDiary = {
  id: "dear-diary",
  slug: "dear-diary",
  name: "Dear Diary",
  tagline: "Your Vintage Journal",
  description: "Private offline journal",
  category: "app",
  platforms: ["Android", "Linux"],
  status: "released",
  featured: true,
  accent: "peach",
  visual: "mobile",
  features: [],
  screenshots: [],
  repository: "",
  license: "Freeware",
  releases: [
    {
      platform: "Android",
      version: "v6.0.3",
      url: "https://github.com/B-max12/dear_diary/releases/download/v6.0.3/dear-diary-v6.0.3-android-universal.apk",
      architecture: "Universal",
      requirements: "",
      checksum: "old",
      notes: "old",
      date: "2026-11-01",
    },
    {
      platform: "Linux",
      version: "v6.0.8",
      url: "https://github.com/B-max12/dear_diary/releases/download/v6.0.8/dear-diary-v6.0.8-linux-x86_64.tar.gz",
      architecture: "x86_64",
      requirements: "",
      checksum: "",
      notes: "",
      date: "2026-12-22",
    },
  ],
  published: true,
};

const synced = syncDearDiaryProduct(staleDearDiary);
assert.equal(synced.releases[0].platform, "Android");
assert.equal(synced.releases[0].version, manifest.versionName);
assert.equal(synced.releases[0].url, manifest.apkUrl);
assert.equal(synced.releases[0].checksum, manifest.sha256);
assert.equal(synced.releases[0].notes, manifest.changelog);
assert.equal(synced.releases.length, 2);
assert.equal(synced.releases[1].platform, "Linux");
assert.equal(synced.repository, "https://github.com/B-max12/dear_diary");

const otherProduct = { ...staleDearDiary, id: "grabit", slug: "grabit", name: "Grabit" };
assert.deepEqual(syncDearDiaryProduct(otherProduct), otherProduct);

// Current-version Android variants must survive every normalization pass
// (server, client and download route), without shifting existing link indexes.
const cmsAndroid = (filename, version = `v${manifest.versionName}`) => ({
  ...staleDearDiary.releases[0],
  version,
  url: `https://github.com/B-max12/dear_diary/releases/download/${version.startsWith("v") ? version : `v${version}`}/${filename}`,
  checksum: "cms",
  date: "2026-12-22",
});
const stem = `dear-diary-v${manifest.versionName}-android`;
const secondaryFiles = [
  `${stem}-arm64-v8a.apk`,
  `${stem}-armeabi-v7a.apk`,
  `${stem}-x86_64.apk`,
  `${stem}.aab`,
];
const variants = secondaryFiles.map((file, i) =>
  cmsAndroid(file, i === 0 ? manifest.versionName : `v${manifest.versionName}`)
);
const staleVariant = cmsAndroid("dear-diary-v5.0.0-android-arm64-v8a.apk", "v5.0.0");
const wrongFile = cmsAndroid("dear-diary-v5.0.0-android-arm64-v8a.apk");
const duplicateUniversal = cmsAndroid(`${stem}-universal.apk`);
const duplicateVariant = { ...variants[0], url: `${variants[0].url}?download=1` };
const populated = syncDearDiaryProduct({
  ...staleDearDiary,
  releases: [staleVariant, wrongFile, ...variants, duplicateUniversal, duplicateVariant, ...staleDearDiary.releases],
});
assert.deepEqual(populated.releases.map((r) => r.url), [
  manifest.apkUrl,
  staleDearDiary.releases[1].url,
  ...variants.map((r) => r.url),
]);
assert.equal(populated.releases[0].checksum, manifest.sha256);
assert.equal(populated.releases[0].date, duplicateUniversal.date);
assert.deepEqual(syncDearDiaryProduct(populated), populated);
const filterOnNextManifest = syncDearDiaryProduct(populated, {
  ...manifest, versionName: "99.0.0",
});
assert.equal(filterOnNextManifest.releases.filter((r) => r.platform === "Android").length, 1);

// Verify all 5 Dear Diary highlights and 6 visual sanctuaries are present
assert.equal(DEAR_DIARY_HIGHLIGHTS.length, 5);
const allHighlightText = JSON.stringify(DEAR_DIARY_HIGHLIGHTS);
for (const expected of [
  "Classic",
  "Storybook",
  "The Typewriter",
  "Ethereal Glass",
  "Jade Serenity",
  "My World Studio",
  "Gratitude Jar",
  "BunBun Study Buddy",
  "Google Drive",
]) {
  assert.ok(allHighlightText.includes(expected), `Missing highlight text: ${expected}`);
}

// Check next.config.ts header rules for /dear-diary/release.json
const nextConfigSrc = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
assert.ok(nextConfigSrc.includes('"/dear-diary/release.json"'), "next.config.ts must configure /dear-diary/release.json headers");
assert.ok(nextConfigSrc.includes("application/json; charset=utf-8"), "next.config.ts must set JSON UTF-8 Content-Type");
assert.ok(nextConfigSrc.includes("public, max-age=300"), "next.config.ts must set Cache-Control: public, max-age=300");

// Check product-templates.tsx wiring
const templateSrc = fs.readFileSync(path.join(root, "app/product-templates.tsx"), "utf8");
assert.ok(templateSrc.includes("Download Dear Diary for Android"), "Primary CTA button text must be present");
assert.ok(templateSrc.includes("DEAR_DIARY_RELEASE_PATH"), "Template must fetch /dear-diary/release.json");
assert.ok(templateSrc.includes("DEAR_DIARY_GITHUB_RELEASES_URL"), "Template must include secondary GitHub Releases link");

// Check sync script runs --help cleanly
const helpOut = execFileSync("node", [path.join(root, "scripts/sync-dear-diary-release.mjs"), "--help"], {
  encoding: "utf8",
});
assert.ok(helpOut.includes("sync-dear-diary-release.mjs"), "sync script --help should print usage");

console.log("Dear Diary release manifest, sync helper, headers, and template checks passed.");
