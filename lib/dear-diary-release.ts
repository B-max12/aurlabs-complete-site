import releaseJson from "../public/dear-diary/release.json" with { type: "json" };
import type { Product, Release } from "./content";

export type DearDiaryReleaseManifest = {
  packageId: string;
  versionName: string;
  versionCode: number;
  apkUrl: string;
  sha256: string;
  sizeBytes: number;
  changelog: string;
  signingCertSha256: string;
  minAndroidSdk: number;
};

export const DEAR_DIARY_RELEASE_PATH = "/dear-diary/release.json";
export const DEAR_DIARY_GITHUB_RELEASES_URL =
  "https://github.com/B-max12/dear_diary/releases/latest";
export const DEAR_DIARY_EXPECTED_PACKAGE_ID = "com.yourname.deardiary";

const TRUSTED_RELEASE_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "aurlabs.online",
]);

export function isValidDearDiaryRelease(
  value: unknown
): value is DearDiaryReleaseManifest {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  if (m.packageId !== DEAR_DIARY_EXPECTED_PACKAGE_ID) return false;
  if (typeof m.versionName !== "string" || !/^\d+\.\d+\.\d+/.test(m.versionName)) {
    return false;
  }
  if (typeof m.versionCode !== "number" || !Number.isInteger(m.versionCode) || m.versionCode <= 8) {
    return false;
  }
  if (typeof m.apkUrl !== "string") return false;
  try {
    const u = new URL(m.apkUrl);
    if (u.protocol !== "https:" || !TRUSTED_RELEASE_HOSTS.has(u.hostname)) return false;
  } catch {
    return false;
  }
  if (typeof m.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(m.sha256)) return false;
  if (typeof m.sizeBytes !== "number" || !Number.isInteger(m.sizeBytes) || m.sizeBytes <= 0) {
    return false;
  }
  if (typeof m.changelog !== "string" || !m.changelog.trim()) return false;
  if (
    typeof m.signingCertSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(m.signingCertSha256)
  ) {
    return false;
  }
  if (
    typeof m.minAndroidSdk !== "number" ||
    !Number.isInteger(m.minAndroidSdk) ||
    m.minAndroidSdk < 21
  ) {
    return false;
  }
  return true;
}

export const DEAR_DIARY_RELEASE: DearDiaryReleaseManifest = releaseJson;

export function formatApkSizeMb(sizeBytes: number): string {
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function androidSdkRequirementLabel(minAndroidSdk: number): string {
  if (minAndroidSdk === 26) return "Android 8.0+ (API 26)";
  if (minAndroidSdk === 24) return "Android 7.0+ (API 24)";
  if (minAndroidSdk === 28) return "Android 9.0+ (API 28)";
  if (minAndroidSdk === 29) return "Android 10+ (API 29)";
  return `Android API ${minAndroidSdk}+`;
}

export const DEAR_DIARY_HIGHLIGHTS: {
  title: string;
  description: string;
  pills?: string[];
}[] = [
  {
    title: "6 Complete Visual Sanctuaries",
    description:
      "Switch effortlessly between six handcrafted writing environments designed for calm, distraction-free reflection.",
    pills: [
      "Classic",
      "Storybook",
      "The Typewriter",
      "Ethereal Glass",
      "Jade Serenity",
      "My World Studio",
    ],
  },
  {
    title: "Offline-First Private Journaling",
    description:
      "Keep every entry on your device with app lock, tactile wax seals, guided templates, and rich formatting — no account required.",
  },
  {
    title: "Gratitude Jar",
    description:
      "Fold daily moments into your Gratitude Jar with animated paper rolling, ribbon tying, and milestone decorations.",
  },
  {
    title: "BunBun Study Buddy & Reminders",
    description:
      "Stay consistent with BunBun Study Buddy and reliable Android background reminders that nudge gently without clutter.",
  },
  {
    title: "Lossless Encrypted Backup",
    description:
      "Protect your memories with lossless end-to-end encrypted local recovery vaults and optional Google Drive backup snapshots.",
  },
];

export function buildDearDiaryAndroidRelease(
  manifest: DearDiaryReleaseManifest = DEAR_DIARY_RELEASE,
  existingDate = ""
): Release {
  return {
    platform: "Android",
    version: manifest.versionName,
    url: manifest.apkUrl,
    architecture: "Universal (ARM64 + ARMv7 + x86_64)",
    requirements: `${androidSdkRequirementLabel(manifest.minAndroidSdk)} · ${formatApkSizeMb(manifest.sizeBytes)}`,
    checksum: manifest.sha256,
    notes: manifest.changelog,
    date: existingDate,
    displayName: `Android Universal APK · v${manifest.versionName}`,
  };
}

/**
 * Keeps Dear Diary's public product record synchronized with `/dear-diary/release.json`
 * so the download button, version badge, changelog, file size, and SHA-256 never drift
 * out of sync with the in-app updater.
 */
export function syncDearDiaryProduct(
  product: Product,
  manifest: DearDiaryReleaseManifest = DEAR_DIARY_RELEASE
): Product {
  if (product.slug !== "dear-diary") return product;

  const version = manifest.versionName.replace(/^v/i, "");
  const currentAndroid = product.releases.filter(
    (r) => r.platform === "Android" && r.version.replace(/^v/i, "") === version
  );
  const prefix = `dear-diary-v${version}-android`;
  const universalFile = `${prefix}-universal.apk`;
  const variantFiles = new Set([
    `${prefix}-arm64-v8a.apk`,
    `${prefix}-armeabi-v7a.apk`,
    `${prefix}-x86_64.apk`,
    `${prefix}.aab`,
  ]);
  const downloadFile = (url: string) => {
    try {
      const target = new URL(url);
      if (target.protocol !== "https:" || !TRUSTED_RELEASE_HOSTS.has(target.hostname)) return "";
      return target.pathname.split("/").pop() || "";
    } catch {
      return "";
    }
  };
  const matchingAndroid = currentAndroid.find(
    (r) => r.url === manifest.apkUrl || downloadFile(r.url) === universalFile
  );
  const androidVariants = currentAndroid.filter((r) => {
    // Publish the release's known secondary assets once each; the updater APK is
    // always supplied by the manifest independently of any CMS row.
    const file = downloadFile(r.url);
    return variantFiles.delete(file);
  });
  const nonAndroidReleases = product.releases.filter((r) => r.platform !== "Android");
  const platforms = product.platforms.includes("Android")
    ? product.platforms
    : ["Android", ...product.platforms];

  return {
    ...product,
    status: "released",
    platforms,
    repository: product.repository?.trim() || "https://github.com/B-max12/dear_diary",
    releases: [
      buildDearDiaryAndroidRelease(manifest, matchingAndroid?.date || ""),
      ...nonAndroidReleases,
      ...androidVariants,
    ],
  };
}
