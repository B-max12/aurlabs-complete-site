import releaseJson from "../public/dear-diary/downloads.json" with { type: "json" };
import type { Product, Release } from "./content";

export const DEAR_DIARY_ABIS = ["universal", "arm64-v8a", "armeabi-v7a", "x86_64"] as const;
export type DearDiaryAbi = (typeof DEAR_DIARY_ABIS)[number];
export type DearDiaryApkArtifact = {
  abi: DearDiaryAbi;
  versionCode: number;
  apkUrl: string;
  sha256: string;
  sizeBytes: number;
};
const PACKAGE_DEFINITIONS = [
  ["android.aab", "Android", "Android App Bundle (developer only)", "Developer / Play distribution; not directly installable"],
  ["windows-x86_64-portable.zip", "Windows", "Windows x64 portable ZIP", "64-bit Windows; extract and run"],
  ["linux-x86_64.tar.gz", "Linux", "Linux x64 archive", "64-bit Linux; runtime dependencies may vary"],
  ["macos-arm64.dmg", "macOS", "macOS Apple Silicon DMG", "Apple Silicon (ARM64); signing/notarization not independently verified"],
  ["macos-arm64.zip", "macOS", "macOS Apple Silicon ZIP", "Apple Silicon (ARM64); signing/notarization not independently verified"],
  ["ios-unsigned.ipa", "iOS", "iOS unsigned IPA (developer only)", "Unsigned developer build; requires Apple signing and provisioning, not a direct install"],
] as const;
type DearDiaryPackageKey = (typeof PACKAGE_DEFINITIONS)[number][0];
type DearDiaryPackage = { url: string; sha256: string; sizeBytes: number };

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
  artifacts?: Record<DearDiaryAbi, DearDiaryApkArtifact>;
  packages?: Record<DearDiaryPackageKey, DearDiaryPackage>;
  releaseDate?: string;
};

// The mobile auto-updater reads release.json; the manual website catalog is deliberately separate.
export const DEAR_DIARY_RELEASE_PATH = "/dear-diary/release.json";
export const DEAR_DIARY_DOWNLOADS_PATH = "/dear-diary/downloads.json";
export const DEAR_DIARY_GITHUB_RELEASES_URL =
  "https://github.com/B-max12/dear_diary/releases/latest";
export const DEAR_DIARY_GITHUB_ARCHIVE_URL = "https://github.com/B-max12/dear_diary/releases";
export const DEAR_DIARY_EXPECTED_PACKAGE_ID = "com.yourname.deardiary";

const TRUSTED_RELEASE_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "aurlabs.online",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isDigest = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

const isSize = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function expectedAssetUrl(versionName: string, suffix: string): string {
  return `https://github.com/B-max12/dear_diary/releases/download/v${versionName}/dear-diary-v${versionName}-${suffix}`;
}

export function isValidDearDiaryRelease(
  value: unknown
): value is DearDiaryReleaseManifest {
  if (!isRecord(value)) return false;
  const m = value as Record<string, unknown>;
  if (m.packageId !== DEAR_DIARY_EXPECTED_PACKAGE_ID) return false;
  if (typeof m.versionName !== "string" || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(m.versionName)) {
    return false;
  }
  if (typeof m.versionCode !== "number" || !Number.isInteger(m.versionCode) || m.versionCode <= 8) {
    return false;
  }
  if (typeof m.apkUrl !== "string") return false;
  try {
    const u = new URL(m.apkUrl);
    if (u.protocol !== "https:" || !TRUSTED_RELEASE_HOSTS.has(u.hostname) || u.username || u.password || !u.pathname.endsWith(".apk")) return false;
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
  if (m.releaseDate !== undefined && (typeof m.releaseDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(m.releaseDate))) return false;

  // Legacy single-APK manifests still validate, but if a release carries
  // multi-ABI metadata, never accept a partial, malformed or mixed-version map.
  if (m.artifacts !== undefined) {
    if (!isRecord(m.artifacts) || Object.keys(m.artifacts).length !== DEAR_DIARY_ABIS.length) return false;
    const offsets = { universal: 0, "arm64-v8a": 2000, "armeabi-v7a": 1000, x86_64: 4000 };
    for (const abi of DEAR_DIARY_ABIS) {
      const art = m.artifacts[abi];
      if (!isRecord(art) || art.abi !== abi) return false;
      if (art.versionCode !== m.versionCode + offsets[abi]) return false;
      if (!isDigest(art.sha256) || !isSize(art.sizeBytes)) return false;
      if (art.apkUrl !== expectedAssetUrl(m.versionName, `android-${abi}.apk`)) return false;
      if (abi === "universal" && (art.apkUrl !== m.apkUrl || art.sha256 !== m.sha256 || art.sizeBytes !== m.sizeBytes)) return false;
    }
  }
  if (m.packages !== undefined) {
    if (!m.artifacts || !m.releaseDate || !isRecord(m.packages) || Object.keys(m.packages).length !== PACKAGE_DEFINITIONS.length) return false;
    for (const [suffix] of PACKAGE_DEFINITIONS) {
      const art = m.packages[suffix];
      if (!isRecord(art) || !isDigest(art.sha256) || !isSize(art.sizeBytes)) return false;
      if (art.url !== expectedAssetUrl(m.versionName, suffix)) return false;
    }
  }
  return true;
}

export const DEAR_DIARY_RELEASE: DearDiaryReleaseManifest = (() => {
  if (!isValidDearDiaryRelease(releaseJson)) throw new Error("Invalid checked-in Dear Diary manual download catalogue");
  return releaseJson;
})();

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
 * Keeps Dear Diary's public manual-download catalogue synchronized with
 * `/dear-diary/downloads.json`. The independent automatic-update feed
 * `/dear-diary/release.json` is promoted separately for explicitly approved test releases.
 */
export function syncDearDiaryProduct(
  product: Product,
  manifest: DearDiaryReleaseManifest = DEAR_DIARY_RELEASE
): Product {
  if (product.slug !== "dear-diary") return product;

  const version = manifest.versionName.replace(/^v/i, "");
  if (manifest.artifacts) {
    const date = manifest.releaseDate || product.releases.find((r) => r.url === manifest.apkUrl)?.date || "";
    const variantLabels = {
      "arm64-v8a": "ARM64 (64-bit Android)",
      "armeabi-v7a": "ARMv7 (32-bit Android)",
      x86_64: "x86_64 (64-bit Android)",
    };
    const apkReleases = [
      buildDearDiaryAndroidRelease(manifest, date),
      ...DEAR_DIARY_ABIS.filter((abi) => abi !== "universal").map((abi): Release => {
        const art = manifest.artifacts![abi];
        return {
          platform: "Android",
          version,
          url: art.apkUrl,
          architecture: variantLabels[abi],
          requirements: `${androidSdkRequirementLabel(manifest.minAndroidSdk)} · ${formatApkSizeMb(art.sizeBytes)} · build ${art.versionCode}`,
          checksum: art.sha256,
          notes: "For compatible devices and existing matching-ABI installs. Back up first; do not uninstall or clear data to force an upgrade.",
          date,
          displayName: `Android ${abi} APK · v${version}`,
        };
      }),
    ];
    const otherReleases = manifest.packages
      ? PACKAGE_DEFINITIONS.map(([suffix, platform, displayName, requirements]): Release => {
          const file = manifest.packages![suffix];
          return {
            platform,
            version,
            url: file.url,
            architecture: suffix.includes("arm64") ? "ARM64" : suffix.includes("x86_64") ? "x86_64" : "Developer artifact",
            requirements: `${requirements} · ${formatApkSizeMb(file.sizeBytes)}`,
            checksum: file.sha256,
            notes: "Official GitHub release asset; device/runtime compatibility has not been independently tested.",
            date,
            displayName: `${displayName} · v${version}`,
          };
        })
      : product.releases.filter((r) => r.platform !== "Android" || (r.version.replace(/^v/i, "") === version && r.url === expectedAssetUrl(version, "android.aab")));
    return {
      ...product,
      status: "released",
      platforms: Array.from(new Set([...product.platforms, "Android", ...otherReleases.map((r) => r.platform)])),
      repository: product.repository?.trim() || "https://github.com/B-max12/dear_diary",
      releases: [...apkReleases, ...otherReleases],
    };
  }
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
