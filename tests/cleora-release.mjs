import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const releasePath = path.join(root, "public/cleora/release.json");
assert.equal(fs.existsSync(releasePath), true, "public/cleora/release.json must exist");

const rawReleaseText = fs.readFileSync(releasePath, "utf8");
assert.equal(
  /<[A-Za-z0-9_-]+>|PLACEHOLDER|TODO/i.test(rawReleaseText),
  false,
  "cleora/release.json must not contain placeholders"
);

const manifest = JSON.parse(rawReleaseText);

// Strict Cleora Rust updater schema checks
assert.match(manifest.version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
assert.equal(manifest.release_url, "https://aurlabs.online/cleora");
assert.equal(typeof manifest.release_notes, "string");
assert.ok(manifest.release_notes.trim().length >= 20, "release_notes must be descriptive");
assert.match(manifest.published_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);

const requiredPlatforms = ["linux-x86_64", "windows-x86_64", "macos-aarch64", "macos-x86_64"];
const allowedPlatforms = new Set([...requiredPlatforms, "linux-aarch64"]);
const allowedExts = [".appimage", ".deb", ".rpm", ".exe", ".msi", ".dmg", ".pkg", ".tar.gz", ".zip"];

for (const key of Object.keys(manifest.artifacts)) {
  assert.ok(allowedPlatforms.has(key), `Unexpected platform key: ${key}`);
}
for (const key of requiredPlatforms) {
  const art = manifest.artifacts[key];
  assert.ok(art, `Missing required platform artifact: ${key}`);
  assert.match(art.name, /^[A-Za-z0-9][A-Za-z0-9._+-]{0,179}$/);
  assert.ok(
    allowedExts.some((ext) => art.name.toLowerCase().endsWith(ext)),
    `Disallowed extension for ${art.name}`
  );
  const u = new URL(art.url);
  assert.equal(u.protocol, "https:");
  assert.equal(u.hostname, "github.com");
  assert.ok(
    u.pathname.startsWith("/B-max12/Cleora/releases/download/"),
    `Unexpected download path: ${u.pathname}`
  );
  assert.match(art.sha256, /^[a-f0-9]{64}$/);
  assert.equal(Number.isInteger(art.size_bytes), true);
  assert.ok(art.size_bytes > 1_000_000, `Unexpected size_bytes for ${key}: ${art.size_bytes}`);
}

// Check lib/cleora-release.ts exports, URL/filename validators, and product sync
const {
  CLEORA_RELEASE,
  CLEORA_RELEASE_PATH,
  CLEORA_GITHUB_RELEASES_URL,
  CLEORA_GITHUB_ISSUES_URL,
  CLEORA_SUPPORT_EMAIL,
  isTrustedCleoraUrl,
  isSafeCleoraFilename,
  isValidCleoraRelease,
  formatCleoraSizeMb,
  syncCleoraProduct,
} = await import("../lib/cleora-release.ts");

assert.deepEqual(CLEORA_RELEASE, manifest);
assert.equal(CLEORA_RELEASE_PATH, "/cleora/release.json");
assert.equal(CLEORA_GITHUB_RELEASES_URL, "https://github.com/B-max12/Cleora/releases");
assert.equal(CLEORA_GITHUB_ISSUES_URL, "https://github.com/B-max12/Cleora/issues");
assert.equal(CLEORA_SUPPORT_EMAIL, "awabbhammad8@gmail.com");

// Trusted URL allowlist (mirrors crates/cleora-platform/src/updater.rs)
assert.equal(isTrustedCleoraUrl("https://aurlabs.online/cleora"), true);
assert.equal(isTrustedCleoraUrl("https://aurlabs.online/cleora/release.json"), true);
assert.equal(isTrustedCleoraUrl("https://releases.aurlabs.online/cleora/Cleora.AppImage"), true);
assert.equal(
  isTrustedCleoraUrl(
    "https://github.com/B-max12/Cleora/releases/download/v0.4.0/Cleora_0.4.0_amd64.AppImage"
  ),
  true
);
for (const badUrl of [
  "http://aurlabs.online/cleora/release.json",
  "https://evil-aurlabs.online/cleora/release.json",
  "https://aurlabs.online.evil.com/release.json",
  "https://aurlabs.online@evil.com/release.json",
  "https://aurlabs.online:8443/release.json",
  "https://github.com/other/repo/releases/download/v1.0.0/file.exe",
  "https://cdn.example.com/Cleora.AppImage",
]) {
  assert.equal(isTrustedCleoraUrl(badUrl), false, `Must reject untrusted URL: ${badUrl}`);
}

// Filename & extension allowlist
assert.equal(isSafeCleoraFilename("Cleora_0.4.0_amd64.AppImage"), true);
assert.equal(isSafeCleoraFilename("Cleora_0.4.0_x64-setup.exe"), true);
assert.equal(isSafeCleoraFilename("Cleora_0.4.0_aarch64.dmg"), true);
for (const badName of [
  "../Cleora.AppImage",
  "sub/Cleora.AppImage",
  ".hidden.AppImage",
  "Cleora 0.4.0.exe",
  "Cleora_0.4.0.sh",
  "Cleora_0.4.0.bat",
]) {
  assert.equal(isSafeCleoraFilename(badName), false, `Must reject unsafe filename: ${badName}`);
}

assert.equal(isValidCleoraRelease(manifest), true);
assert.equal(isValidCleoraRelease({ ...manifest, version: "invalid" }), false);
assert.equal(isValidCleoraRelease({ ...manifest, release_url: "http://aurlabs.online/cleora" }), false);
assert.equal(
  isValidCleoraRelease({
    ...manifest,
    artifacts: { "linux-x86_64": { ...manifest.artifacts["linux-x86_64"], sha256: "ABCD" } },
  }),
  false
);
assert.equal(
  isValidCleoraRelease({
    ...manifest,
    artifacts: { "linux-x86_64": { ...manifest.artifacts["linux-x86_64"], size_bytes: 0 } },
  }),
  false
);

assert.match(formatCleoraSizeMb(manifest.artifacts["linux-x86_64"].size_bytes), /^\d+\.\d MB$/);

// Verify syncCleoraProduct replaces stale CMS v0.2.0 entries with live v0.4.0 manifest builds
const staleCleora = {
  id: "cleora",
  slug: "cleora",
  name: "Cleora",
  tagline: "See what fills your disk, and clean it up safely.",
  description: "Offline disk cleaner and storage advisor.",
  category: "software",
  platforms: ["Windows", "Linux"],
  status: "released",
  featured: true,
  accent: "lavender",
  visual: "notes",
  features: [],
  screenshots: [],
  repository: "",
  license: "MIT OR Apache-2.0",
  releases: [
    {
      platform: "Windows",
      version: "v0.2.0",
      url: "https://github.com/B-max12/Cleora/releases/download/v0.2.0/Cleora_0.2.0_x64-setup.exe",
      architecture: "x64",
      requirements: "",
      checksum: "old",
      notes: "old",
      date: "2026-11-20",
    },
  ],
  published: true,
};

const synced = syncCleoraProduct(staleCleora);
assert.equal(synced.status, "released");
assert.deepEqual(synced.platforms, ["Linux", "Windows", "macOS"]);
assert.equal(synced.repository, "https://github.com/B-max12/Cleora");
assert.equal(synced.releases.length, Object.keys(manifest.artifacts).length);
assert.equal(synced.releases[0].version, manifest.version);
assert.equal(synced.releases[0].url, manifest.artifacts["linux-x86_64"].url);
assert.equal(synced.releases[0].checksum, manifest.artifacts["linux-x86_64"].sha256);

const otherProduct = { ...staleCleora, id: "grabit", slug: "grabit", name: "GrabIt" };
assert.deepEqual(syncCleoraProduct(otherProduct), otherProduct);

// Verify next.config.ts headers for /cleora/release.json
const nextConfigSrc = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
assert.ok(
  nextConfigSrc.includes('"/cleora/release.json"'),
  "next.config.ts must configure /cleora/release.json headers"
);
assert.ok(
  nextConfigSrc.includes("public, max-age=300, must-revalidate"),
  "next.config.ts must set Cache-Control: public, max-age=300, must-revalidate"
);

// Verify product-templates.tsx wiring & Community Hub links
const templateSrc = fs.readFileSync(path.join(root, "app/product-templates.tsx"), "utf8");
assert.ok(templateSrc.includes("CLEORA_RELEASE_PATH"), "Template must fetch /cleora/release.json");
assert.ok(
  templateSrc.includes("CLEORA_GITHUB_RELEASES_URL"),
  "Template must include GitHub Releases link"
);
assert.ok(
  templateSrc.includes("CLEORA_GITHUB_ISSUES_URL"),
  "Template must include GitHub Issues link"
);
assert.ok(
  templateSrc.includes("CLEORA_SUPPORT_EMAIL"),
  "Template must include support email link"
);
assert.ok(
  templateSrc.includes("userSelectedRef"),
  "useDetectedPlatform must not reset manual platform tab clicks on re-render"
);

// Verify update script --help works
const helpOut = execFileSync("node", [path.join(root, "scripts/update-cleora-release.mjs"), "--help"], {
  encoding: "utf8",
});
assert.ok(helpOut.includes("update-cleora-release.mjs"), "sync script --help should print usage");

console.log("Cleora release manifest, updater rules, headers, sync helper, and template checks passed.");
