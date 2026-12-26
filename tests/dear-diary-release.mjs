import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const releasePath = path.join(root, "public/dear-diary/downloads.json");
assert.equal(fs.existsSync(releasePath), true, "public/dear-diary/downloads.json must exist");

const rawReleaseText = fs.readFileSync(releasePath, "utf8");
assert.equal(/<[A-Z0-9_]+>|PLACEHOLDER|TODO/i.test(rawReleaseText), false, "downloads.json must not contain placeholders");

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
  DEAR_DIARY_DOWNLOADS_PATH,
  DEAR_DIARY_GITHUB_RELEASES_URL,
  DEAR_DIARY_HIGHLIGHTS,
  isValidDearDiaryRelease,
  formatApkSizeMb,
  androidSdkRequirementLabel,
  syncDearDiaryProduct,
} = await import("../lib/dear-diary-release.ts");

assert.deepEqual(DEAR_DIARY_RELEASE, manifest);
assert.equal(DEAR_DIARY_RELEASE_PATH, "/dear-diary/release.json");
assert.equal(DEAR_DIARY_DOWNLOADS_PATH, "/dear-diary/downloads.json");
const updateFeed = JSON.parse(fs.readFileSync(path.join(root, "public/dear-diary/release.json"), "utf8"));
assert.equal(updateFeed.versionName, "7.0.1", "explicitly enabled testing release");
assert.equal(updateFeed.versionCode, 17);
assert.equal(updateFeed.sha256, "9830ed6df7937393dd4c41ddbb119d0ed0b7b25fa0b9529075cf6b2aa6a56aeb");
assert.equal(updateFeed.apkUrl, "https://github.com/B-max12/dear_diary/releases/download/v7.0.1/dear-diary-v7.0.1-android-universal.apk");
assert.equal(updateFeed.signingCertSha256, "2630e9f89c2397a77bc1b74270776be016559c183b675a905d83dc6bc6393635");
assert.equal(updateFeed.packageId, manifest.packageId);
assert.equal(updateFeed.minAndroidSdk, manifest.minAndroidSdk);
assert.equal(updateFeed.sizeBytes, manifest.sizeBytes);
assert.equal(isValidDearDiaryRelease(updateFeed), true);
assert.deepEqual(updateFeed.artifacts, manifest.artifacts, "all four updater APK artifacts match manual catalogue");
assert.deepEqual(Object.values(updateFeed.artifacts).map((a) => a.versionCode), [17, 2017, 1017, 4017]);
assert.equal(updateFeed.packages, undefined, "updater feed must omit non-APK downloads");
assert.ok(updateFeed.changelog.includes("decline another same-version"), "updater copy warns against repeat cross-ABI changes");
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

// Verify official multi-ABI artifact map + full platform packages.
const ABIS = ["universal", "arm64-v8a", "armeabi-v7a", "x86_64"];
assert.deepEqual(Object.keys(manifest.artifacts), ABIS);
assert.equal(Object.keys(manifest.packages).length, 6);
assert.equal(manifest.artifacts.universal.versionCode, manifest.versionCode);
assert.equal(manifest.artifacts["arm64-v8a"].versionCode, manifest.versionCode + 2000);
assert.equal(manifest.artifacts["armeabi-v7a"].versionCode, manifest.versionCode + 1000);
assert.equal(manifest.artifacts.x86_64.versionCode, manifest.versionCode + 4000);
const modified = (fn) => {
  const draft = structuredClone(manifest);
  fn(draft);
  return draft;
};
for (const mutator of [
  (m) => delete m.artifacts["arm64-v8a"],
  (m) => m.artifacts["arm64-v8a"].versionCode = m.versionCode,
  (m) => m.artifacts.universal.sha256 = "0".repeat(64),
  (m) => m.artifacts["arm64-v8a"].apkUrl = "https://github.com/other/repo/anything.apk",
  (m) => m.artifacts.x86_64.abi = "arm64-v8a",
  (m) => m.artifacts.x86_64.sizeBytes = 0,
  (m) => delete m.packages["android.aab"],
  (m) => m.packages["ios-unsigned.ipa"].url = "https://evil.example/malware.ipa",
]) {
  assert.equal(isValidDearDiaryRelease(modified(mutator)), false);
}

const legacyManifest = {
  "packageId": "com.yourname.deardiary",
  "versionName": "6.0.8",
  "versionCode": 14,
  "apkUrl": "https://github.com/B-max12/dear_diary/releases/download/v6.0.8/dear-diary-v6.0.8-android-universal.apk",
  "sha256": "6b762f28f5f0f6146277f594ad520f91c9a65010281c7eae48a8fab7d0960ed2",
  "sizeBytes": 177929837,
  "changelog": "6 handcrafted UI themes (Classic, Storybook, Typewriter, Ethereal Glass, Jade Serenity, My World), BunBun Study Buddy, enhanced Gratitude Jar animations, full lossless E2EE & Google Drive backup, and reliable background reminders.",
  "signingCertSha256": "2630e9f89c2397a77bc1b74270776be016559c183b675a905d83dc6bc6393635",
  "minAndroidSdk": 26
};
assert.equal(isValidDearDiaryRelease(legacyManifest), true);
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

const synced = syncDearDiaryProduct(staleDearDiary, legacyManifest);
assert.equal(synced.releases[0].platform, "Android");
assert.equal(synced.releases[0].version, legacyManifest.versionName);
assert.equal(synced.releases[0].url, legacyManifest.apkUrl);
assert.equal(synced.releases[0].checksum, legacyManifest.sha256);
assert.equal(synced.releases[0].notes, legacyManifest.changelog);
assert.equal(synced.releases.length, 2);
assert.equal(synced.releases[1].platform, "Linux");
assert.equal(synced.repository, "https://github.com/B-max12/dear_diary");

const otherProduct = { ...staleDearDiary, id: "grabit", slug: "grabit", name: "Grabit" };
assert.deepEqual(syncDearDiaryProduct(otherProduct, legacyManifest), otherProduct);

// Current-version Android variants must survive every normalization pass
// (server, client and download route), without shifting existing link indexes.
const cmsAndroid = (filename, version = `v${legacyManifest.versionName}`) => ({
  ...staleDearDiary.releases[0],
  version,
  url: `https://github.com/B-max12/dear_diary/releases/download/${version.startsWith("v") ? version : `v${version}`}/${filename}`,
  checksum: "cms",
  date: "2026-12-22",
});
const stem = `dear-diary-v${legacyManifest.versionName}-android`;
const secondaryFiles = [
  `${stem}-arm64-v8a.apk`,
  `${stem}-armeabi-v7a.apk`,
  `${stem}-x86_64.apk`,
  `${stem}.aab`,
];
const variants = secondaryFiles.map((file, i) =>
  cmsAndroid(file, i === 0 ? legacyManifest.versionName : `v${legacyManifest.versionName}`)
);
const staleVariant = cmsAndroid("dear-diary-v5.0.0-android-arm64-v8a.apk", "v5.0.0");
const wrongFile = cmsAndroid("dear-diary-v5.0.0-android-arm64-v8a.apk");
const duplicateUniversal = cmsAndroid(`${stem}-universal.apk`);
const duplicateVariant = { ...variants[0], url: `${variants[0].url}?download=1` };
const populated = syncDearDiaryProduct({
  ...staleDearDiary,
  releases: [staleVariant, wrongFile, ...variants, duplicateUniversal, duplicateVariant, ...staleDearDiary.releases],
}, legacyManifest);
assert.deepEqual(populated.releases.map((r) => r.url), [
  legacyManifest.apkUrl,
  staleDearDiary.releases[1].url,
  ...variants.map((r) => r.url),
]);
assert.equal(populated.releases[0].checksum, legacyManifest.sha256);
assert.equal(populated.releases[0].date, duplicateUniversal.date);
assert.deepEqual(syncDearDiaryProduct(populated, legacyManifest), populated);
const filterOnNextManifest = syncDearDiaryProduct(populated, {
  ...legacyManifest, versionName: "99.0.0",
});
assert.equal(filterOnNextManifest.releases.filter((r) => r.platform === "Android").length, 1);


// Latest complete manifest supersedes stale CMS cards, keeps source archive
// external, and returns deterministic ordering across server/client passes.
const completeProduct = syncDearDiaryProduct(staleDearDiary, manifest);
assert.equal(completeProduct.releases.length, 10);
assert.equal(completeProduct.releases.filter((r) => r.platform === "Android").length, 5);
assert.equal(completeProduct.releases.filter((r) => r.platform === "macOS").length, 2);
assert.ok(completeProduct.releases.every((r) => r.version === manifest.versionName));
assert.deepEqual(completeProduct.releases.map((r) => r.url), [
  ...Object.values(manifest.artifacts).map((a) => a.apkUrl),
  ...Object.values(manifest.packages).map((a) => a.url),
]);
assert.ok(completeProduct.releases.every((r) => r.date === manifest.releaseDate));
assert.ok(completeProduct.releases.find((r) => r.url.endsWith(".aab")).requirements.includes("not directly installable"));
assert.ok(completeProduct.releases.find((r) => r.url.endsWith(".ipa")).requirements.includes("not a direct install"));
assert.deepEqual(syncDearDiaryProduct(completeProduct, manifest), completeProduct);
assert.deepEqual(syncDearDiaryProduct({
  ...completeProduct,
  releases: [...completeProduct.releases, ...staleDearDiary.releases],
}, manifest), completeProduct);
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
assert.ok(templateSrc.includes("DEAR_DIARY_DOWNLOADS_PATH"), "Template must fetch the manual catalog rather than the auto-update feed");
assert.ok(!templateSrc.includes("DEAR_DIARY_RELEASE_PATH"), "Template must not read the separate automatic feed");
assert.ok(templateSrc.includes("In-app update testing:"), "Page must explain test rollout");
assert.ok(templateSrc.includes("do not accept another same-version or cross-ABI suggestion"), "Page must warn about same-version cross-ABI suggestions");
assert.ok(templateSrc.includes('ext === ".aab" ? "Download AAB"'), "Android developer bundle must not be mislabeled as APK");
assert.ok(nextConfigSrc.includes('"/dear-diary/downloads.json"'), "next.config.ts must configure the manual catalog");
assert.ok(templateSrc.includes("DEAR_DIARY_GITHUB_RELEASES_URL"), "Template must include secondary GitHub Releases link");

// Check sync script runs --help cleanly
const helpOut = execFileSync("node", [path.join(root, "scripts/sync-dear-diary-release.mjs"), "--help"], {
  encoding: "utf8",
});
assert.ok(helpOut.includes("sync-dear-diary-release.mjs"), "sync script --help should print usage");
assert.ok(helpOut.includes("public/dear-diary/downloads.json"), "sync script defaults to the manual catalogue");
assert.throws(() => execFileSync("node", [path.join(root, "scripts/sync-dear-diary-release.mjs"), "--output", "public/dear-diary/release.json", "--dry-run"], { stdio: "pipe", encoding: "utf8" }), /Automatic updater promotion requires an explicit reviewed change/);

console.log("Dear Diary release manifest, sync helper, headers, and template checks passed.");
