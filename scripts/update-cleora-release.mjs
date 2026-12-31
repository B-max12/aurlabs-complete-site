#!/usr/bin/env node
/**
 * Fetches the latest Cleora GitHub Release (plus attached SHA256SUMS.txt when present),
 * validates every field against Cleora's Rust desktop auto-updater rules, and atomically
 * writes `public/cleora/release.json`.
 *
 * Usage:
 *   node scripts/update-cleora-release.mjs
 *   node scripts/update-cleora-release.mjs --tag v0.4.0
 *   node scripts/update-cleora-release.mjs --verify-downloads
 *   node scripts/update-cleora-release.mjs --notes "Short release highlights..."
 *   node scripts/update-cleora-release.mjs --dry-run
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REPO = "B-max12/Cleora";
const RELEASE_PAGE_URL = "https://aurlabs.online/cleora";
const DEFAULT_OUTPUT = path.resolve(process.cwd(), "public/cleora/release.json");

const ALLOWED_PLATFORM_KEYS = new Set([
  "linux-x86_64",
  "linux-aarch64",
  "windows-x86_64",
  "macos-aarch64",
  "macos-x86_64",
]);

const ALLOWED_EXTENSIONS = [
  ".appimage",
  ".deb",
  ".rpm",
  ".exe",
  ".msi",
  ".dmg",
  ".pkg",
  ".tar.gz",
  ".zip",
];

const CURATED_NOTES_BY_VERSION = {
  "0.5.0":
    "Glassmorphic UI & 4-Card Bento Home Cockpit, cascading 4-Layer Reclaimable Memory Stack, exact OS real-time disk sync, Vivid Multi-Color Liquid Map, interactive 3D Layer Trail, and verified SHA-256 auto-updates.",
  "0.4.0":
    "Allocated-block hardlink-deduplicating scanner, Liquid-Glass Storage Map with 3D Layer Trail, safe Git Worktrees inspector with 1-click Freeze, mini disk-meter tray popover, and verified auto-updates.",
};

function parseArgs(argv) {
  const opts = {
    tag: "",
    notes: "",
    output: DEFAULT_OUTPUT,
    verifyDownloads: false,
    allowSameVersion: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === "--tag") opts.tag = next().trim();
    else if (arg === "--notes") opts.notes = next().trim();
    else if (arg === "--output") opts.output = path.resolve(next());
    else if (arg === "--verify-downloads") opts.verifyDownloads = true;
    else if (arg === "--allow-same-version") opts.allowSameVersion = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "-h" || arg === "--help") {
      console.log(`Usage: node scripts/update-cleora-release.mjs [options]

Options:
  --tag <vX.Y.Z>         Fetch a specific GitHub release tag (default: latest)
  --notes <text>         Override release_notes plain-text summary
  --verify-downloads     Stream-download every artifact to independently verify size_bytes & sha256
  --allow-same-version   Allow regenerating manifest for the same semver version
  --output <path>        Output path (default: public/cleora/release.json)
  --dry-run              Validate and print JSON without writing to disk
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function parseSemver(raw) {
  const clean = String(raw || "").trim().replace(/^v/i, "");
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] || "",
  };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

function isTrustedCleoraUrl(raw) {
  const url = String(raw || "").trim();
  if (!url || /[\s\x00-\x1f\x7f]/.test(url)) return false;
  if (!/^https:\/\//i.test(url)) return false;
  const rest = url.slice(8);
  const authority = rest.split(/[/?#]/)[0] || "";
  if (!authority || authority.includes("@")) return false;
  let host = authority;
  if (authority.includes(":")) {
    const [h, port] = authority.split(":");
    if (port !== "443") return false;
    host = h;
  }
  host = host.toLowerCase();
  if (!host || host.startsWith(".") || host.endsWith(".") || host.includes("..")) return false;
  if (host === "aurlabs.online" || host.endsWith(".aurlabs.online")) return true;
  if (host === "github.com") {
    try {
      const parsed = new URL(url);
      return /^\/B-max12\/Cleora\/releases\/download\/[^/]+\/[^/]+$/.test(parsed.pathname);
    } catch {
      return false;
    }
  }
  return false;
}

function isSafeFilename(name) {
  const trimmed = String(name || "").trim();
  if (
    !trimmed ||
    trimmed.length > 180 ||
    trimmed.startsWith(".") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..")
  ) {
    return false;
  }
  if (!/^[A-Za-z0-9._+-]+$/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function normalizeSha256(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/^sha256:/i, "").trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : "";
}

function parseSha256Sums(text) {
  const map = new Map();
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) continue;
    const hash = normalizeSha256(parts[0]);
    if (!hash) continue;
    const filename = parts[1]
      .replace(/^\*/, "")
      .replace(/^\.\//, "")
      .split("/")
      .pop()
      ?.toLowerCase();
    if (filename) map.set(filename, hash);
  }
  return map;
}

async function fetchJson(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Cleora-Updater",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API request failed (${res.status} ${res.statusText}): ${url}`);
  }
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "Cleora-Updater" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch text (${res.status} ${res.statusText}): ${url}`);
  }
  return res.text();
}

async function streamHashAndSize(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "Cleora-Updater" },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download artifact (${res.status} ${res.statusText}): ${url}`);
  }
  const hash = crypto.createHash("sha256");
  let sizeBytes = 0;
  for await (const chunk of res.body) {
    const buf = Buffer.from(chunk);
    hash.update(buf);
    sizeBytes += buf.length;
  }
  return { sha256: hash.digest("hex"), sizeBytes };
}

function selectPlatformAssets(assets) {
  const byMatch = (predicates) => {
    for (const pred of predicates) {
      const hit = assets.find((a) => pred(String(a.name || "")));
      if (hit) return hit;
    }
    return null;
  };

  const selected = {};

  const linuxX64 = byMatch([
    (n) => /(amd64|x86_64|x64).*\.AppImage$/i.test(n),
    (n) => /\.AppImage$/i.test(n) && !/(arm64|aarch64)/i.test(n),
    (n) => /(amd64|x86_64|x64).*\.deb$/i.test(n),
    (n) => /(amd64|x86_64|x64).*\.rpm$/i.test(n),
  ]);
  if (linuxX64) selected["linux-x86_64"] = linuxX64;

  const linuxArm64 = byMatch([
    (n) => /(arm64|aarch64).*\.AppImage$/i.test(n),
    (n) => /(arm64|aarch64).*\.deb$/i.test(n),
    (n) => /(arm64|aarch64).*\.rpm$/i.test(n),
  ]);
  if (linuxArm64) selected["linux-aarch64"] = linuxArm64;

  const winX64 = byMatch([
    (n) => /(x64|x86_64|amd64).*setup\.exe$/i.test(n),
    (n) => /setup\.exe$/i.test(n),
    (n) => /(x64|x86_64|amd64).*\.exe$/i.test(n),
    (n) => /\.exe$/i.test(n),
    (n) => /(x64|x86_64|amd64).*\.msi$/i.test(n),
  ]);
  if (winX64) selected["windows-x86_64"] = winX64;

  const macArm64 = byMatch([
    (n) => /(aarch64|arm64).*\.dmg$/i.test(n),
    (n) => /(aarch64|arm64).*\.pkg$/i.test(n),
  ]);
  if (macArm64) selected["macos-aarch64"] = macArm64;

  const macX64 = byMatch([
    (n) => /(x64|x86_64|intel).*\.dmg$/i.test(n),
    (n) => /(x64|x86_64|intel).*\.pkg$/i.test(n),
  ]);
  if (macX64) selected["macos-x86_64"] = macX64;

  return selected;
}

function summarizeReleaseBody(body, version) {
  if (CURATED_NOTES_BY_VERSION[version]) return CURATED_NOTES_BY_VERSION[version];
  const lines = String(body || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").replace(/\*\*/g, "").replace(/`/g, "").trim())
    .filter((line) => line && !/^Cleora v?\d/i.test(line) && !/^Downloads$/i.test(line));
  const summary = lines.find((line) => !line.startsWith("-") && line.length >= 20) || lines[0] || "";
  if (summary) return summary.slice(0, 320);
  return `Cleora v${version} — offline storage intelligence, lossless compression, and safe disk cleanup by Aur Labs.`;
}

function validateManifest(manifest, existingVersion, allowSameVersion) {
  const errors = [];
  if (!parseSemver(manifest.version)) {
    errors.push(`version must be valid semver without leading "v", got "${manifest.version}"`);
  }
  if (existingVersion) {
    const cmp = compareSemver(manifest.version, existingVersion);
    if (cmp < 0) {
      errors.push(`version downgrade blocked (${manifest.version} < existing ${existingVersion})`);
    } else if (cmp === 0 && !allowSameVersion) {
      process.stderr.write(
        `Note: version ${manifest.version} matches existing manifest (use a higher semver when publishing a new update).\n`
      );
    }
  }
  if (!isTrustedCleoraUrl(manifest.release_url)) {
    errors.push(`release_url is not a trusted HTTPS URL: ${manifest.release_url}`);
  }
  if (typeof manifest.release_notes !== "string" || manifest.release_notes.trim().length < 10) {
    errors.push("release_notes must be a non-empty plain-text summary");
  }
  if (
    typeof manifest.published_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(manifest.published_at)
  ) {
    errors.push(`published_at must be ISO-8601 UTC, got "${manifest.published_at}"`);
  }

  const keys = Object.keys(manifest.artifacts || {});
  if (keys.length === 0) {
    errors.push("artifacts must contain at least one platform entry");
  }
  for (const key of keys) {
    if (!ALLOWED_PLATFORM_KEYS.has(key)) {
      errors.push(`Unsupported platform key "${key}"`);
    }
    const art = manifest.artifacts[key];
    if (!art || typeof art !== "object") {
      errors.push(`artifacts.${key} must be an object`);
      continue;
    }
    if (!isSafeFilename(art.name)) {
      errors.push(`artifacts.${key}.name is invalid or uses disallowed extension: "${art.name}"`);
    }
    if (!isTrustedCleoraUrl(art.url)) {
      errors.push(`artifacts.${key}.url is not a trusted HTTPS URL: "${art.url}"`);
    }
    if (!/^[a-f0-9]{64}$/.test(String(art.sha256 || ""))) {
      errors.push(`artifacts.${key}.sha256 must be 64 lowercase hex chars, got "${art.sha256}"`);
    }
    if (!Number.isInteger(art.size_bytes) || art.size_bytes <= 0) {
      errors.push(`artifacts.${key}.size_bytes must be a positive integer, got ${JSON.stringify(art.size_bytes)}`);
    }
  }

  const serialized = JSON.stringify(manifest);
  if (/<[A-Za-z0-9_-]+>|PLACEHOLDER|TODO/i.test(serialized)) {
    errors.push("Manifest contains placeholder text");
  }

  if (errors.length > 0) {
    throw new Error("Cleora release manifest validation failed:\n  - " + errors.join("\n  - "));
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const existing = fs.existsSync(opts.output)
    ? JSON.parse(fs.readFileSync(opts.output, "utf8"))
    : null;

  const apiUrl = opts.tag
    ? `https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(opts.tag)}`
    : `https://api.github.com/repos/${REPO}/releases/latest`;

  process.stderr.write(`Fetching Cleora release metadata from ${apiUrl}...\n`);
  const release = await fetchJson(apiUrl);
  const tag = String(release.tag_name || "").trim();
  const version = tag.replace(/^v/i, "");
  const assets = Array.isArray(release.assets) ? release.assets : [];

  let shaSums = new Map();
  const sumsAsset = assets.find((a) => /^sha256sums\.txt$/i.test(String(a.name || "")));
  if (sumsAsset?.browser_download_url) {
    process.stderr.write(`Fetching attached ${sumsAsset.name}...\n`);
    shaSums = parseSha256Sums(await fetchText(sumsAsset.browser_download_url));
  }

  const selected = selectPlatformAssets(assets);
  const artifacts = {};

  for (const [platformKey, asset] of Object.entries(selected)) {
    const name = String(asset.name || "").trim();
    const url = String(asset.browser_download_url || "").trim();
    const apiSize = Number(asset.size || 0);
    const apiSha = normalizeSha256(asset.digest);
    const sumsSha = shaSums.get(name.toLowerCase()) || "";

    if (apiSha && sumsSha && apiSha !== sumsSha) {
      throw new Error(
        `SHA-256 mismatch for ${name}: GitHub API digest (${apiSha}) !== SHA256SUMS.txt (${sumsSha})`
      );
    }

    let sha256 = sumsSha || apiSha;
    let sizeBytes = apiSize;

    if (opts.verifyDownloads || !sha256 || !Number.isInteger(sizeBytes) || sizeBytes <= 0) {
      process.stderr.write(`Streaming & hashing ${platformKey} (${name})...\n`);
      const verified = await streamHashAndSize(url);
      if (apiSize > 0 && verified.sizeBytes !== apiSize) {
        throw new Error(
          `Byte size mismatch for ${name}: downloaded=${verified.sizeBytes}, GitHub API=${apiSize}`
        );
      }
      if (sha256 && verified.sha256 !== sha256) {
        throw new Error(
          `SHA-256 mismatch for ${name}: downloaded=${verified.sha256}, metadata=${sha256}`
        );
      }
      sha256 = verified.sha256;
      sizeBytes = verified.sizeBytes;
    }

    artifacts[platformKey] = {
      name,
      url,
      sha256,
      size_bytes: sizeBytes,
    };
  }

  const releaseNotes =
    opts.notes ||
    (existing && existing.version === version && existing.release_notes
      ? existing.release_notes
      : summarizeReleaseBody(release.body, version));

  const manifest = {
    version,
    release_url: RELEASE_PAGE_URL,
    release_notes: releaseNotes,
    published_at: String(release.published_at || new Date().toISOString()),
    artifacts,
  };

  validateManifest(manifest, existing?.version, opts.allowSameVersion);

  const formatted = JSON.stringify(manifest, null, 2) + "\n";
  if (opts.dryRun) {
    process.stdout.write(formatted);
    return;
  }

  fs.mkdirSync(path.dirname(opts.output), { recursive: true });
  const tmpOut = `${opts.output}.tmp-${process.pid}`;
  fs.writeFileSync(tmpOut, formatted, "utf8");
  fs.renameSync(tmpOut, opts.output);
  process.stderr.write(`Wrote validated Cleora release manifest to ${opts.output}\n`);
  process.stdout.write(formatted);
}

main().catch((err) => {
  process.stderr.write(`ERROR: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
