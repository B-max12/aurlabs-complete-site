import releaseJson from "../public/cleora/release.json" with { type: "json" };
import type { Product, Release } from "./content";

export type CleoraPlatformKey =
  | "linux-x86_64"
  | "linux-aarch64"
  | "windows-x86_64"
  | "macos-aarch64"
  | "macos-x86_64";

export type CleoraArtifact = {
  name: string;
  url: string;
  sha256: string;
  size_bytes: number;
};

export type CleoraReleaseManifest = {
  version: string;
  release_url: string;
  release_notes: string;
  published_at: string;
  artifacts: Partial<Record<CleoraPlatformKey, CleoraArtifact>>;
};

export const CLEORA_RELEASE_PATH = "/cleora/release.json";
export const CLEORA_PRODUCT_URL = "https://aurlabs.online/cleora";
export const CLEORA_GITHUB_REPO_URL = "https://github.com/B-max12/Cleora";
export const CLEORA_GITHUB_RELEASES_URL = "https://github.com/B-max12/Cleora/releases";
export const CLEORA_GITHUB_ISSUES_URL = "https://github.com/B-max12/Cleora/issues";
export const CLEORA_SUPPORT_EMAIL = "awabbhammad8@gmail.com";

export const CLEORA_PLATFORM_ORDER: CleoraPlatformKey[] = [
  "linux-x86_64",
  "linux-aarch64",
  "windows-x86_64",
  "macos-aarch64",
  "macos-x86_64",
];

const ALLOWED_PLATFORM_KEYS = new Set<string>(CLEORA_PLATFORM_ORDER);

const ALLOWED_INSTALLER_EXTENSIONS = [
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

/** Mirrors Cleora's fail-closed Rust updater URL allowlist in `crates/cleora-platform/src/updater.rs`. */
export function isTrustedCleoraUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const url = raw.trim();
  if (!url || /[\s\x00-\x1f\x7f]/.test(url)) return false;
  if (!/^https:\/\//i.test(url)) return false;
  const rest = url.slice(8);
  const authority = rest.split(/[/?#]/)[0] || "";
  if (!authority || authority.includes("@")) return false;
  let host = authority;
  if (authority.includes(":")) {
    const parts = authority.split(":");
    if (parts.length !== 2 || parts[1] !== "443") return false;
    host = parts[0];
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

/** Mirrors Cleora's Rust filename and extension allowlist. */
export function isSafeCleoraFilename(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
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
  return ALLOWED_INSTALLER_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isValidCleoraRelease(value: unknown): value is CleoraReleaseManifest {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  if (
    typeof m.version !== "string" ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(m.version.trim())
  ) {
    return false;
  }
  if (!isTrustedCleoraUrl(m.release_url)) return false;
  if (typeof m.release_notes !== "string" || !m.release_notes.trim()) return false;
  if (
    typeof m.published_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(m.published_at)
  ) {
    return false;
  }
  if (!m.artifacts || typeof m.artifacts !== "object") return false;
  const entries = Object.entries(m.artifacts as Record<string, unknown>);
  if (entries.length === 0) return false;
  for (const [key, rawArt] of entries) {
    if (!ALLOWED_PLATFORM_KEYS.has(key)) return false;
    if (!rawArt || typeof rawArt !== "object") return false;
    const art = rawArt as Record<string, unknown>;
    if (!isSafeCleoraFilename(art.name)) return false;
    if (!isTrustedCleoraUrl(art.url)) return false;
    if (typeof art.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(art.sha256)) return false;
    if (
      typeof art.size_bytes !== "number" ||
      !Number.isInteger(art.size_bytes) ||
      art.size_bytes <= 0
    ) {
      return false;
    }
  }
  return true;
}

export const CLEORA_RELEASE: CleoraReleaseManifest = releaseJson as CleoraReleaseManifest;

export function formatCleoraSizeMb(sizeBytes: number): string {
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCleoraPublishedDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function cleoraPlatformMeta(key: CleoraPlatformKey): {
  os: "Linux" | "Windows" | "macOS";
  shortLabel: string;
  archLabel: string;
  formatLabel: string;
} {
  switch (key) {
    case "linux-x86_64":
      return {
        os: "Linux",
        shortLabel: "Linux (x86_64)",
        archLabel: "x86_64 (AppImage)",
        formatLabel: "Universal AppImage",
      };
    case "linux-aarch64":
      return {
        os: "Linux",
        shortLabel: "Linux (ARM64)",
        archLabel: "ARM64 (AppImage)",
        formatLabel: "ARM64 AppImage",
      };
    case "windows-x86_64":
      return {
        os: "Windows",
        shortLabel: "Windows (x64)",
        archLabel: "x64 Setup (.exe)",
        formatLabel: "Windows Installer",
      };
    case "macos-aarch64":
      return {
        os: "macOS",
        shortLabel: "macOS (Apple Silicon)",
        archLabel: "Apple Silicon (M1–M4)",
        formatLabel: "macOS Disk Image",
      };
    case "macos-x86_64":
      return {
        os: "macOS",
        shortLabel: "macOS (Intel)",
        archLabel: "Intel (x86_64)",
        formatLabel: "macOS Disk Image",
      };
  }
}

export function orderedCleoraArtifacts(
  manifest: CleoraReleaseManifest = CLEORA_RELEASE
): { key: CleoraPlatformKey; artifact: CleoraArtifact }[] {
  const out: { key: CleoraPlatformKey; artifact: CleoraArtifact }[] = [];
  for (const key of CLEORA_PLATFORM_ORDER) {
    const artifact = manifest.artifacts[key];
    if (artifact) out.push({ key, artifact });
  }
  return out;
}

export function pickCleoraArtifactForOs(
  os: string,
  manifest: CleoraReleaseManifest = CLEORA_RELEASE
): { key: CleoraPlatformKey; artifact: CleoraArtifact } | null {
  const items = orderedCleoraArtifacts(manifest);
  if (!items.length) return null;
  if (os === "Windows") {
    return items.find((i) => i.key === "windows-x86_64") || items[0];
  }
  if (os === "macOS") {
    return (
      items.find((i) => i.key === "macos-aarch64") ||
      items.find((i) => i.key === "macos-x86_64") ||
      items[0]
    );
  }
  if (os === "Linux") {
    return (
      items.find((i) => i.key === "linux-x86_64") ||
      items.find((i) => i.key === "linux-aarch64") ||
      items[0]
    );
  }
  return items[0];
}

export function buildCleoraReleases(
  manifest: CleoraReleaseManifest = CLEORA_RELEASE
): Release[] {
  const dateOnly = manifest.published_at.slice(0, 10);
  const firstLineNotes =
    manifest.release_notes.split(/\r?\n/).find((l) => l.trim())?.trim() ||
    manifest.release_notes.trim();

  return orderedCleoraArtifacts(manifest).map(({ key, artifact }) => {
    const meta = cleoraPlatformMeta(key);
    return {
      platform: meta.os,
      version: manifest.version,
      url: artifact.url,
      architecture: meta.archLabel,
      requirements: `${meta.formatLabel} · ${formatCleoraSizeMb(artifact.size_bytes)}`,
      checksum: artifact.sha256,
      notes: firstLineNotes,
      date: dateOnly,
      displayName: `${meta.shortLabel} · v${manifest.version}`,
    };
  });
}

/**
 * Keeps Cleora's public product record synchronized with `/cleora/release.json`
 * so the website UI, JSON-LD, product cards, and Rust desktop updater never drift out of sync.
 */
export function syncCleoraProduct(
  product: Product,
  manifest: CleoraReleaseManifest = CLEORA_RELEASE
): Product {
  if (product.slug !== "cleora") return product;

  const syncedReleases = buildCleoraReleases(manifest);
  const platforms = [...new Set(syncedReleases.map((r) => r.platform))];

  return {
    ...product,
    status: "released",
    platforms: platforms.length ? platforms : ["Linux", "Windows", "macOS"],
    repository: product.repository?.trim() || CLEORA_GITHUB_REPO_URL,
    releases: syncedReleases,
  };
}
