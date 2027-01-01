"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Bell,
  Bug,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Heart,
  Lock,
  Mail,
  Monitor,
  Plus,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import {
  defaultContent,
  statusLabel,
  categoryLabel,
  cleanDisplayText,
  cleanRepoUrl,
  type Product,
  type Release,
  type SiteContent,
} from "@/lib/content";
import {
  DEAR_DIARY_GITHUB_RELEASES_URL,
  DEAR_DIARY_GITHUB_ARCHIVE_URL,
  DEAR_DIARY_HIGHLIGHTS,
  DEAR_DIARY_RELEASE,
  DEAR_DIARY_DOWNLOADS_PATH,
  androidSdkRequirementLabel,
  formatApkSizeMb,
  isValidDearDiaryRelease,
  syncDearDiaryProduct,
  type DearDiaryReleaseManifest,
} from "@/lib/dear-diary-release";
import {
  CLEORA_GITHUB_ISSUES_URL,
  CLEORA_GITHUB_RELEASES_URL,
  CLEORA_RELEASE,
  CLEORA_RELEASE_PATH,
  CLEORA_SUPPORT_EMAIL,
  cleoraPlatformMeta,
  formatCleoraPublishedDate,
  formatCleoraSizeMb,
  isValidCleoraRelease,
  orderedCleoraArtifacts,
  pickCleoraArtifactForOs,
  syncCleoraProduct,
  type CleoraReleaseManifest,
} from "@/lib/cleora-release";
import { parseFaq } from "@/lib/seo";
import { ProductVisual } from "./visuals";
import { MediaImage } from "./media-image";
import { helpAuri } from "./auri-help";
import { AuriAsk } from "./auri-ask";
import { GitHubStarButton, resolveProductGitHubRepo } from "./github-star";
import { VideoSection } from "./video-player";
import { ReleaseNotify } from "./release-notify";
import { RichProse } from "./rich-prose";
import { interceptDownloadClick } from "./components/download-gate";
import {
  Header,
  Footer,
  DeferredAuri,
  ProductCard,
  ReleaseHelp,
  downloadHref,
  fileExt,
  fileNameOf,
} from "./site";
import "./public-theme.css";

function GithubIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function useDetectedPlatform(product: Product) {
  const [detected, setDetected] = useState("");
  const [platform, setPlatform] = useState(
    product.releases[0]?.platform || product.platforms[0] || ""
  );
  const userSelectedRef = useRef(false);
  const availableKey = [
    ...new Set([...product.releases.map((r) => r.platform), ...product.platforms]),
  ].join("|");

  useEffect(() => {
    userSelectedRef.current = false;
  }, [product.id]);

  useEffect(() => {
    const ua = navigator.userAgent;
    const os = /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPad/i.test(ua)
        ? "iOS"
        : /Mac/i.test(ua)
          ? "macOS"
          : /Win/i.test(ua)
            ? "Windows"
            : /Linux/i.test(ua)
              ? "Linux"
              : "";
    setDetected(os);
    if (!userSelectedRef.current && os && availableKey.split("|").includes(os)) {
      setPlatform(os);
    }
  }, [product.id, availableKey]);

  const selectPlatform = useCallback((next: string) => {
    userSelectedRef.current = true;
    setPlatform(next);
  }, []);

  return { detected, platform, setPlatform: selectPlatform };
}

function useCleoraRelease(enabled: boolean): CleoraReleaseManifest {
  const [manifest, setManifest] = useState<CleoraReleaseManifest>(CLEORA_RELEASE);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch(CLEORA_RELEASE_PATH, { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && isValidCleoraRelease(data)) {
          setManifest(data);
        }
      })
      .catch(() => {
        /* keep build-time verified release.json fallback */
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  return manifest;
}

function CleoraHeroDownloadBlock({
  product,
  release,
  detected,
  copiedKey,
  copy,
}: {
  product: Product;
  release: CleoraReleaseManifest;
  detected: string;
  copiedKey: string;
  copy: (value: string, key?: string) => void;
}) {
  const githubRepo = resolveProductGitHubRepo(product);
  const artifacts = orderedCleoraArtifacts(release);
  const primary = pickCleoraArtifactForOs(detected, release);
  const primaryMeta = primary ? cleoraPlatformMeta(primary.key) : null;
  const publishedDate = formatCleoraPublishedDate(release.published_at);

  return (
    <div className="pl-cta-wrap">
      <div className="pl-cta">
        {primary && primaryMeta ? (
          <a
            href={primary.artifact.url}
            rel="noopener noreferrer"
            className="button orange"
            onClick={(e) =>
              interceptDownloadClick(e, {
                productSlug: product.slug,
                productName: product.name,
                version: release.version,
                platform: primaryMeta.os,
                fileName: primary.artifact.name,
                downloadUrl: primary.artifact.url,
              })
            }
          >
            <Download size={18} />
            Download Cleora for {primaryMeta.os}
          </a>
        ) : (
          <a href="#downloads" className="button orange">
            <Download size={18} />
            See Cleora downloads
          </a>
        )}
        <a
          href={CLEORA_GITHUB_RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="button light"
        >
          <GithubIcon size={18} />
          GitHub Releases
          <ExternalLink size={14} aria-hidden="true" />
        </a>
        {githubRepo && <GitHubStarButton repo={githubRepo} />}
      </div>

      <section className="dd-release-panel" aria-label="Latest Cleora desktop release">
        <div className="dd-release-meta">
          <span className="dd-version-badge">v{release.version}</span>
          <span className="dd-meta-chip">
            Released <time dateTime={release.published_at}>{publishedDate}</time>
          </span>
          {primary && (
            <span className="dd-meta-chip">
              {formatCleoraSizeMb(primary.artifact.size_bytes)}
            </span>
          )}
          <span className="dd-meta-chip">
            <ShieldCheck size={13} aria-hidden="true" />
            100% offline · Verified auto-updates
          </span>
        </div>

        <p className="dd-changelog">
          <strong>What’s new in v{release.version}:</strong> {release.release_notes}
        </p>

        <div className="cleora-os-grid" aria-label="Direct downloads by operating system">
          {artifacts.map(({ key, artifact }) => {
            const meta = cleoraPlatformMeta(key);
            const isPrimary = primary?.key === key;
            return (
              <a
                key={key}
                href={artifact.url}
                rel="noopener noreferrer"
                className={isPrimary ? "cleora-os-btn primary" : "cleora-os-btn"}
                onClick={(e) =>
                  interceptDownloadClick(e, {
                    productSlug: product.slug,
                    productName: product.name,
                    version: release.version,
                    platform: meta.os,
                    fileName: artifact.name,
                    downloadUrl: artifact.url,
                  })
                }
              >
                <span className="cleora-os-title">
                  <Download size={14} aria-hidden="true" />
                  <strong>{meta.shortLabel}</strong>
                </span>
                <span className="cleora-os-meta" title={artifact.name}>
                  {formatCleoraSizeMb(artifact.size_bytes)} · <code>{artifact.name}</code>
                </span>
              </a>
            );
          })}
        </div>

        <details className="dd-checksum-details">
          <summary>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>SHA-256 verification checksums ({artifacts.length} builds)</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className="dd-checksum-body">
            {artifacts.map(({ key, artifact }) => {
              const meta = cleoraPlatformMeta(key);
              const copyId = `cleora-sha-${key}`;
              return (
                <div key={key} className="dd-checksum-row">
                  <span className="dd-checksum-label">
                    {meta.shortLabel} · {artifact.name} ({artifact.size_bytes.toLocaleString("en-US")}{" "}
                    bytes)
                  </span>
                  <button
                    type="button"
                    className="dd-checksum-code"
                    onClick={() => copy(artifact.sha256, copyId)}
                    aria-label={`Copy SHA-256 checksum for ${artifact.name}`}
                  >
                    <span>
                      {copiedKey === copyId ? "Copied SHA-256 ✓" : artifact.sha256}
                    </span>
                    <Copy size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <p className="dd-checksum-hint">
              Synced live with <a href={CLEORA_RELEASE_PATH}>release.json</a> (consumed directly by
              Cleora’s Rust desktop auto-updater). Looking for <code>.deb</code>, <code>.rpm</code>,{" "}
              <code>.msi</code>, Homebrew, AUR, or Winget packages? Visit{" "}
              <a
                href={CLEORA_GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Releases
              </a>
              .
            </p>
          </div>
        </details>

        <div className="cleora-community-bar" aria-label="Cleora community and support links">
          <a
            href={CLEORA_GITHUB_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <GithubIcon size={14} />
            GitHub Releases
          </a>
          <a
            href={CLEORA_GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Bug size={14} aria-hidden="true" />
            Report an Issue
          </a>
          <a href={`mailto:${CLEORA_SUPPORT_EMAIL}`}>
            <Mail size={14} aria-hidden="true" />
            {CLEORA_SUPPORT_EMAIL}
          </a>
        </div>
      </section>
    </div>
  );
}

function useDearDiaryRelease(enabled: boolean): DearDiaryReleaseManifest {
  const [manifest, setManifest] = useState<DearDiaryReleaseManifest>(DEAR_DIARY_RELEASE);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch(DEAR_DIARY_DOWNLOADS_PATH, { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && isValidDearDiaryRelease(data) && data.versionCode >= DEAR_DIARY_RELEASE.versionCode) {
          setManifest(data);
        }
      })
      .catch(() => {
        /* keep build-time verified manual download catalogue fallback */
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  return manifest;
}

function DearDiaryHeroDownloadBlock({
  product,
  release,
  copiedKey,
  copy,
}: {
  product: Product;
  release: DearDiaryReleaseManifest;
  copiedKey: string;
  copy: (value: string, key?: string) => void;
}) {
  const githubRepo = resolveProductGitHubRepo(product);
  const sizeLabel = formatApkSizeMb(release.sizeBytes);
  const sdkLabel = androidSdkRequirementLabel(release.minAndroidSdk);

  return (
    <div className="pl-cta-wrap">
      <div className="pl-cta">
        <a
          href={release.apkUrl}
          rel="noopener noreferrer"
          className="button orange"
          onClick={(e) =>
            interceptDownloadClick(e, {
              productSlug: product.slug,
              productName: product.name,
              version: release.versionName,
              platform: "Android",
              fileName: fileNameOf(release.apkUrl),
              downloadUrl: release.apkUrl,
            })
          }
        >
          <Download size={18} />
          Download Dear Diary for Android
        </a>
        <a
          href={DEAR_DIARY_GITHUB_RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="button light"
        >
          <GithubIcon size={18} />
          GitHub Releases
          <ExternalLink size={14} aria-hidden="true" />
        </a>
        {githubRepo && <GitHubStarButton repo={githubRepo} />}
      </div>

      <section className="dd-release-panel" aria-label="Latest Dear Diary Android release">
        <div className="dd-release-meta">
          <span className="dd-version-badge">v{release.versionName}</span>
          <span className="dd-meta-chip">{sizeLabel}</span>
          <span className="dd-meta-chip">{sdkLabel}</span>
          <span className="dd-meta-chip">
            <ShieldCheck size={13} aria-hidden="true" />
            Universal APK · Free &amp; ad-free
          </span>
        </div>

        <p className="dd-changelog">
          <strong>What’s new in v{release.versionName}:</strong> {release.changelog}
        </p>

        <p className="dd-checksum-hint">
          <strong>In-app update testing:</strong> v{release.versionName} is available through the update feed and manual downloads.
          Installation is optional; this release has not been independently tested on your device.
          If you already have v{release.versionName}, do not accept another same-version or cross-ABI suggestion.
          The Universal APK above is for fresh installs or compatible existing Universal builds.
          Existing Android users: export and verify a separate journal and media backup, then keep the
          same signing identity and APK architecture. Older clients may require a manual download of
          the matching APK. If the update is rejected, do not uninstall the app or clear its data.
          See <a href="#downloads">all packages</a> or{" "}
          <a href={DEAR_DIARY_GITHUB_ARCHIVE_URL} target="_blank" rel="noopener noreferrer">older releases</a>.
        </p>

        <details className="dd-checksum-details">
          <summary>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>SHA-256 verification checksum</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className="dd-checksum-body">
            <div className="dd-checksum-row">
              <span className="dd-checksum-label">APK SHA-256</span>
              <button
                type="button"
                className="dd-checksum-code"
                onClick={() => copy(release.sha256, "dd-apk-sha256")}
                aria-label="Copy Dear Diary APK SHA-256 checksum"
              >
                <span>
                  {copiedKey === "dd-apk-sha256" ? "Copied APK SHA-256 ✓" : release.sha256}
                </span>
                <Copy size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="dd-checksum-row">
              <span className="dd-checksum-label">Signing Certificate SHA-256</span>
              <button
                type="button"
                className="dd-checksum-code"
                onClick={() => copy(release.signingCertSha256, "dd-cert-sha256")}
                aria-label="Copy Dear Diary signing certificate SHA-256"
              >
                <span>
                  {copiedKey === "dd-cert-sha256"
                    ? "Copied signing cert SHA-256 ✓"
                    : release.signingCertSha256}
                </span>
                <Copy size={13} aria-hidden="true" />
              </button>
            </div>
            <p className="dd-checksum-hint">
              Package <code>{release.packageId}</code> · Build {release.versionCode} ·{" "}
              {release.sizeBytes.toLocaleString("en-US")} bytes · Synced with{" "}
              <a href={DEAR_DIARY_DOWNLOADS_PATH}>manual-download catalogue</a>. Need a different architecture,
              desktop build or source code?{" "}
              <a
                href={DEAR_DIARY_GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open GitHub Releases
              </a>
              .
            </p>
          </div>
        </details>
      </section>
    </div>
  );
}

function latestReleaseIndex(product: Product, platform: string) {
  if (product.slug === "dear-diary" && platform === "Android") {
    const idx = product.releases.findIndex((r) => r.platform === "Android");
    if (idx >= 0) return idx;
  }
  let best = -1;
  product.releases.forEach((r, i) => {
    if (r.platform === platform && (best < 0 || r.date > product.releases[best].date)) {
      best = i;
    }
  });
  return best;
}

function useClipboard() {
  const [copiedKey, setCopiedKey] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copy = async (value: string, key = value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      helpAuri("Clipboard access is unavailable. You can select and copy the text directly.");
    }
  };

  return { copiedKey, copy };
}

function ProductPageShell({
  children,
  product,
  content = defaultContent,
}: {
  children: ReactNode;
  product: Product;
  content?: SiteContent;
}) {
  const [shared, setShared] = useState(false);
  const faqsCount = parseFaq(product.faq).length;

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch {
      helpAuri("Copy the page URL from your browser address bar to share this tool.");
    }
  };

  return (
    <div className={`public-site product-landing template-${product.category}`}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header content={content} path={"/" + product.slug} />
      <main id="main">
        <nav aria-label="Breadcrumb" className="section-wrap detail-breadcrumb">
          <Link href="/products">
            <ArrowLeft size={14} /> All products
          </Link>
          <span>{categoryLabel(product.category)}</span>
          <span className={`status-pill ${product.status}`}>
            <i />
            {statusLabel(product.status)}
          </span>
          <div className="pl-breadcrumb-actions">
            <div className="pl-jump-links" aria-label="Jump to section">
              <a href="#features">Features</a>
              {product.video && <a href="#video">Video</a>}
              {product.releases.length > 0 && <a href="#downloads">Downloads</a>}
              {faqsCount > 0 && <a href="#faq">FAQ</a>}
              <a href="#ask-auri">Ask Auri</a>
            </div>
            <button
              type="button"
              className={shared ? "pl-share-btn copied" : "pl-share-btn"}
              onClick={copyShareUrl}
            >
              {shared ? <Check size={13} /> : <Share2 size={13} />}
              {shared ? "Link copied" : "Copy link"}
            </button>
          </div>
        </nav>
        {children}
      </main>
      <Footer content={content} />
      <DeferredAuri guides={content.settings.auriGuides} />
    </div>
  );
}

function ProductHeroVisual({ product }: { product: Product }) {
  const [shot, setShot] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  if (product.screenshots.length === 0) {
    return <ProductVisual product={product} large priority />;
  }

  return (
    <div className="detail-showcase">
      <button
        type="button"
        className="screenshot-main"
        onClick={() => dialog.current?.showModal()}
        aria-label="Explore screenshot in fullscreen"
      >
        <MediaImage
          src={product.screenshots[shot]}
          alt={`${product.name} screenshot ${shot + 1}`}
          priority
          sizes="(max-width: 900px) 100vw, 60vw"
        />
        <span>
          <Plus size={18} /> Explore screenshot
        </span>
      </button>
      {product.screenshots.length > 1 && (
        <div className="screenshot-thumbs">
          {product.screenshots.map((src, i) => (
            <button
              key={src + i}
              type="button"
              className={i === shot ? "active" : ""}
              onClick={() => setShot(i)}
              aria-label={`View screenshot ${i + 1}`}
            >
              <MediaImage src={src} alt="" thumb />
            </button>
          ))}
        </div>
      )}
      <dialog
        className="lightbox"
        ref={dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button
          type="button"
          className="lightbox-close icon-button"
          onClick={() => dialog.current?.close()}
          aria-label="Close screenshot"
        >
          <X />
        </button>
        <MediaImage
          src={product.screenshots[shot]}
          alt={`${product.name} screenshot ${shot + 1}`}
          sizes="100vw"
        />
        {product.screenshots.length > 1 && (
          <div className="lightbox-controls">
            <button
              type="button"
              aria-label="Previous screenshot"
              onClick={() =>
                setShot((s) => (s - 1 + product.screenshots.length) % product.screenshots.length)
              }
            >
              <ChevronLeft />
            </button>
            <span>
              {shot + 1} / {product.screenshots.length}
            </span>
            <button
              type="button"
              aria-label="Next screenshot"
              onClick={() => setShot((s) => (s + 1) % product.screenshots.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}

function PrimaryCtaBlock({
  product,
  detected,
  platform,
  labelPrefix = "Download for",
}: {
  product: Product;
  detected: string;
  platform: string;
  labelPrefix?: string;
}) {
  const hasReleases = product.status === "released" && product.releases.length > 0;
  const githubRepo = resolveProductGitHubRepo(product);

  if (!hasReleases) {
    const contactHref = `/contact?product=${encodeURIComponent(product.name)}&topic=${encodeURIComponent(
      product.status === "released" ? "Product support" : "A problem to solve"
    )}`;
    return (
      <div className="pl-cta-wrap">
        <div className="pl-cta">
          <Link href={contactHref} className="button orange">
            {product.status === "released" ? "Ask about a download" : "Share your feedback"}
          </Link>
          {cleanRepoUrl(product.repository) && (
            <a
              href={cleanRepoUrl(product.repository)}
              target="_blank"
              rel="noopener noreferrer"
              className="button light"
            >
              <GithubIcon size={18} />
              Source
            </a>
          )}
          {githubRepo && <GitHubStarButton repo={githubRepo} />}
        </div>
        <p className="pl-status-note">
          {product.status === "concept"
            ? `${product.name} is an illustrative concept preview. No download is available yet.`
            : `${product.name} is currently in development. Check back soon or reach out to help test.`}
        </p>
        <ReleaseNotify productName={product.name} platform={detected || platform} />
      </div>
    );
  }

  const available = [...new Set(product.releases.map((r) => r.platform))];
  const target = detected ? (available.includes(detected) ? detected : "") : platform;
  const idx = target ? latestReleaseIndex(product, target) : -1;

  return (
    <div className="pl-cta-wrap">
      <div className="pl-cta">
        {idx >= 0 ? (
          <a
            href={downloadHref(product, idx)}
            rel="nofollow"
            className="button orange"
            onClick={(e) =>
              interceptDownloadClick(e, {
                productSlug: product.slug,
                productName: product.name,
                version: product.releases[idx].version,
                platform: product.releases[idx].platform,
                fileName: fileNameOf(product.releases[idx].url),
                downloadUrl: downloadHref(product, idx),
              })
            }
          >
            <Download size={18} />
            {labelPrefix} {product.releases[idx].platform}
          </a>
        ) : (
          <a href="#downloads" className="button orange">
            <Download size={18} />
            See available downloads
          </a>
        )}
        {cleanRepoUrl(product.repository) && (
          <a
            href={cleanRepoUrl(product.repository)}
            target="_blank"
            rel="noopener noreferrer"
            className="button light"
          >
            <GithubIcon size={18} />
            Source
          </a>
        )}
        {githubRepo && <GitHubStarButton repo={githubRepo} />}
      </div>
      <div className="pl-trust-strip" aria-label="Release verification highlights">
        <span><ShieldCheck size={14} aria-hidden="true" /> Free &amp; ad-free</span>
        {product.license && <span>{product.license}</span>}
        {product.releases.some((r) => !!r.checksum) && (
          <a href="#downloads">SHA-256 verified</a>
        )}
      </div>
      {idx >= 0 ? (
        <p className="download-meta">
          v{product.releases[idx].version.replace(/^v/i, "")} · {product.releases[idx].architecture}
          {fileExt(product.releases[idx].url) ? ` · ${fileExt(product.releases[idx].url)}` : ""} ·{" "}
          <a href="#downloads" className="text-link">
            All builds &amp; checksums
          </a>
        </p>
      ) : (
        detected && (
          <p className="download-note">
            {product.name} isn’t available for {detected} yet. Builds exist for{" "}
            {available.join(", ")}.
          </p>
        )
      )}
    </div>
  );
}

function ProductOverviewAndDownloads({
  product,
  content,
  platform,
  setPlatform,
  copiedKey,
  copy,
}: {
  product: Product;
  content: SiteContent;
  platform: string;
  setPlatform: (p: string) => void;
  copiedKey: string;
  copy: (value: string, key?: string) => void;
}) {
  const paragraphs = product.description.split("\n\n").filter(Boolean);
  const faqs = parseFaq(product.faq).map((item) => {
    if (product.slug !== "dear-diary") return item;
    const question = item.q.trim().toLowerCase();
    if (question === "how do i update safely?" || question === "how does dear diary check for android updates?") {
      return { ...item, a: `The v${DEAR_DIARY_RELEASE.versionName} in-app update feed is enabled; installation is optional. If you already have v${DEAR_DIARY_RELEASE.versionName}, decline another same-version or cross-ABI suggestion. Export and verify a separate journal and media backup first; keep the same signing identity and Android APK architecture. Older split-ABI clients or clients without native installer support may need the corresponding manual APK. Never uninstall or clear app data to force an update.` };
    }
    if (question === "which android build should i choose?" || question === "which package should i download?") {
      return { ...item, a: "For a fresh Android installation, choose Universal or a supported architecture. Existing users should keep the same ABI and signing identity. Android AAB and unsigned iOS IPA are developer artifacts, not direct consumer installs. macOS builds target Apple Silicon; archived releases remain on GitHub." };
    }
    return item;
  });
  const releasesForPlatform = product.releases.filter((r) => r.platform === platform);
  const displayedReleases: { release: Release; index: number }[] = (
    releasesForPlatform.length > 0 ? releasesForPlatform : product.releases
  ).map((release) => ({
    release,
    index: product.releases.indexOf(release),
  }));
  const otherProducts = content.products
    .filter((p) => p.published && p.slug !== product.slug)
    .slice(0, 3);

  return (
    <>
      {product.video && (
        <VideoSection
          url={product.video}
          title={`${product.name} launch video`}
          caption={`See ${product.name} in action`}
        />
      )}

      {paragraphs.length > 1 && (
        <section className="pl-about">
          <div className="pl-about-inner prose">
            <h2>About {product.name}</h2>
            <RichProse body={product.description} />
          </div>
        </section>
      )}

      {product.slug === "dear-diary" && (
        <section className="pl-about" aria-label="Dear Diary app purpose and account access">
          <div className="pl-about-inner prose">
            <h2>How Dear Diary Works</h2>
            <p>
              <strong>Dear Diary</strong> stores your journal on your device by default. You can
              write and read entries without an app account. If you choose to connect Google Drive,
              Dear Diary uses it only to create or restore journal backup snapshots, not to sign you
              in to Dear Diary.
            </p>
            <p>
              Read our{" "}
              <Link href={product.privacyPolicy?.trim() ? "/dear-diary/privacy" : "/privacy"}>
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href={product.termsOfUse?.trim() ? "/dear-diary/terms" : "/terms"}>
                Terms of Use
              </Link>{" "}
              to learn how your data is protected.
            </p>
          </div>
        </section>
      )}

      {product.screenshots.length > 1 && (
        <section className="pl-screenshots">
          <h2>Screenshots</h2>
          <div className="pl-screenshot-grid">
            {product.screenshots.map((src, i) => (
              <MediaImage
                key={src + i}
                src={src}
                alt={`${product.name} screenshot ${i + 1}`}
                sizes="(max-width: 768px) 100vw, 50vw"
              />
            ))}
          </div>
        </section>
      )}

      {product.releases.length > 0 && (
        <section className="pl-downloads" id="downloads">
          <h2>Download {product.name}</h2>
          <div className="pl-release-list">
            <div className="platform-filters" role="group" aria-label="Filter releases by platform">
              {[...new Set(product.releases.map((r) => r.platform))].map((p) => (
                <button
                  key={p}
                  type="button"
                  className={p === platform ? "selected" : ""}
                  onClick={() => setPlatform(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            {product.slug === "dear-diary" ? (
              <details className="release-help" style={{ margin: "12px 0" }}>
                <summary>Which Android build should I choose?</summary>
                <p>
                  <strong>Universal APK (recommended for fresh installs)</strong> — Supports ARM64,
                  ARMv7 and x86_64 Android 8.0+ (API 26) devices. Existing Universal installs can
                  use the same package only when the signing identity and version are compatible.
                </p>
                <p>
                  <strong>Existing split APK installation?</strong> Select the matching ABI
                  (<code>arm64-v8a</code>, <code>armeabi-v7a</code> or <code>x86_64</code>).
                  A Universal APK can have a lower Android build number, even when its displayed version is newer.
                  Before upgrading, export and verify journal and media backups; never uninstall or clear data to force an update.
                  The v{DEAR_DIARY_RELEASE.versionName} update feed is enabled. Decline same-version or cross-ABI suggestions; use the matching manual APK when the older app cannot update itself. Archived packages are available on{" "}
                  <a
                    href={DEAR_DIARY_GITHUB_ARCHIVE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    GitHub Releases
                  </a>
                  .
                </p>
                <p><strong>Developer packages:</strong> Android AAB and unsigned iOS IPA are not direct consumer installs.</p>
              </details>
            ) : product.slug === "cleora" ? (
              <details className="release-help" style={{ margin: "12px 0" }}>
                <summary>Which desktop build should I choose?</summary>
                <p>
                  <strong>Linux (<code>.AppImage</code>)</strong> — Universal x86_64 AppImage. Make
                  it executable with <code>chmod +x Cleora_*.AppImage</code> and run directly.
                  <code>.deb</code>, <code>.rpm</code>, and AUR packages are also published on{" "}
                  <a
                    href={CLEORA_GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    GitHub Releases
                  </a>
                  .
                </p>
                <p>
                  <strong>Windows (<code>-setup.exe</code>)</strong> — Standard x64 Windows
                  installer (an <code>.msi</code> installer and Winget manifest are also on GitHub
                  Releases).
                </p>
                <p>
                  <strong>macOS (<code>.dmg</code>)</strong> — Choose <strong>Apple Silicon</strong>{" "}
                  (<code>aarch64</code>) for M1–M4 Macs or <strong>Intel</strong> (<code>x64</code>
                  ) for Intel Macs. Cleora verifies updates automatically against{" "}
                  <code>/cleora/release.json</code>.
                </p>
              </details>
            ) : (
              <details className="release-help" style={{ margin: "12px 0" }}>
                <summary>Not sure which to download?</summary>
                <p>
                  <strong>.deb</strong> — Best for Ubuntu, Debian, Linux Mint, Pop!_OS, and Zorin OS.
                  Double-click to install or run <code>sudo apt install ./file.deb</code>.
                </p>
                <p>
                  <strong>.pkg.tar.zst</strong> — For Arch Linux, Manjaro, EndeavourOS, and CachyOS.
                  Install with <code>sudo pacman -U file.pkg.tar.zst</code>.
                </p>
                <p>
                  <strong>.tar.gz</strong> — Portable archive that works on any Linux distribution
                  (Fedora, openSUSE, NixOS, etc.). Extract and run the binary directly.
                </p>
                <p>
                  <strong>.AppImage</strong> — Universal Linux executable. Make it executable with{" "}
                  <code>chmod +x file.AppImage</code> and run it directly.
                </p>
              </details>
            )}
            {displayedReleases.map(({ release, index }) => {
              const fileName = fileNameOf(release.url);
              const ext = fileExt(release.url);
              const isDirectManifestDownload =
                (product.slug === "dear-diary" && release.platform === "Android") ||
                product.slug === "cleora";
              const directHref = isDirectManifestDownload
                ? release.url
                : downloadHref(product, index);
              return (
                <div key={index} className="pl-release-card">
                  <div className="pl-release-info">
                    <strong>
                      {release.displayName?.trim() ||
                        `${release.platform} · v${release.version.replace(/^v/i, "")}`}
                    </strong>
                    {release.forDistros?.trim() && (
                      <p className="tiny muted release-distros">For {release.forDistros}</p>
                    )}
                    {fileName && (
                      <code
                        style={{
                          display: "inline-block",
                          marginTop: 4,
                          marginBottom: 4,
                          fontSize: 12.5,
                          padding: "3px 8px",
                          borderRadius: 6,
                          background: "var(--st-wash)",
                          border: "1px solid var(--line)",
                          wordBreak: "break-all",
                          width: "fit-content",
                        }}
                      >
                        {fileName}
                      </code>
                    )}
                    <span>
                      {release.architecture}
                      {ext ? ` · ${ext}` : ""}
                      {release.date ? ` · Released ${release.date}` : ""}
                    </span>
                    {release.requirements && <small>{release.requirements}</small>}
                    {release.notes && <p className="pl-release-notes">{release.notes}</p>}
                    {release.checksum && (
                      <button
                        type="button"
                        className="checksum"
                        onClick={() => copy(release.checksum, `chk-${index}`)}
                      >
                        <Copy size={13} />
                        <span>
                          {copiedKey === `chk-${index}` ? "Copied SHA-256 ✓" : release.checksum}
                        </span>
                      </button>
                    )}
                    <ReleaseHelp r={release} />
                  </div>
                  <a
                    href={directHref}
                    className="button dark"
                    rel={isDirectManifestDownload ? "noopener noreferrer" : "nofollow"}
                    onClick={(e) =>
                      interceptDownloadClick(e, {
                        productSlug: product.slug,
                        productName: product.name,
                        version: release.version,
                        platform: release.platform,
                        fileName,
                        downloadUrl: directHref,
                      })
                    }
                  >
                    <Download size={16} />
                    {product.slug === "dear-diary" && release.platform === "Android"
                      ? (ext === ".aab" ? "Download AAB" : "Download APK")
                      : product.slug === "cleora"
                        ? `Download ${release.platform}`
                        : "Download free"}
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section className="pl-faq" id="faq">
          <h2>Frequently Asked Questions</h2>
          {faqs.map((item, i) => (
            <details key={i}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </section>
      )}

      <nav
        aria-label={`${product.name} legal and support links`}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          justifyContent: "center",
          padding: "16px 20px",
          margin: "24px auto",
          fontSize: 13,
          color: "var(--muted)",
        }}
      >
        <Link href={product.privacyPolicy?.trim() ? `/${product.slug}/privacy` : "/privacy"}>
          Privacy Policy
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={product.termsOfUse?.trim() ? `/${product.slug}/terms` : "/terms"}>
          Terms of Use
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={product.supportText?.trim() ? `/${product.slug}/support` : "/support"}>
          Support
        </Link>
      </nav>

      <section className="pl-auri-section" id="ask-auri" aria-label={`Questions about ${product.name}`}>
        <div className="pl-auri-inner">
          <h2>Questions about {product.name}?</h2>
          <p>Ask Auri to search our team-written notes and product guides.</p>
          <AuriAsk />
        </div>
      </section>

      <section className="pl-legal">
        <h2>Legal &amp; Privacy</h2>
        <div className="pl-legal-grid">
          <div>
            <Shield size={20} />
            <h3>Privacy</h3>
            <p>
              {product.slug === "dear-diary"
                ? "Read how Dear Diary stores journal entries and uses optional Google Drive backups."
                : "We do not add third-party analytics or ad trackers. Read how information is handled across Aur Labs tools and website."}
            </p>
            <Link href={product.slug === "dear-diary" ? "/dear-diary/privacy" : "/privacy"}>
              Read our Privacy Policy →
            </Link>
          </div>
          <div>
            <FileText size={20} />
            <h3>License</h3>
            <p>{product.license || "To be confirmed before release"}</p>
          </div>
        </div>
      </section>

      {otherProducts.length > 0 && (
        <section className="pl-more-products">
          <div className="pl-more-header">
            <div>
              <span className="eyebrow">
                <span className="orange-dot" />
                From the Aur Labs catalogue
              </span>
              <h2>More tools from Aur Labs</h2>
            </div>
            <Link href="/products" className="text-link">
              Explore all products →
            </Link>
          </div>
          <div className="product-grid">
            {otherProducts.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Product landing template for desktop software tools. */
export function DesktopSoftwareTemplate({
  product,
  content = defaultContent,
}: {
  product: Product;
  content?: SiteContent;
}) {
  const isCleora = product.slug === "cleora";
  const cleoraRelease = useCleoraRelease(isCleora);
  const activeProduct = useMemo(
    () => (isCleora ? syncCleoraProduct(product, cleoraRelease) : product),
    [isCleora, product, cleoraRelease]
  );
  const { detected, platform, setPlatform } = useDetectedPlatform(activeProduct);
  const { copiedKey, copy } = useClipboard();

  return (
    <ProductPageShell product={activeProduct} content={content}>
      <section className="pl-hero desktop-hero">
        <div className="pl-hero-content">
          <span className="eyebrow">
            <Monitor size={14} />
            Desktop Software
          </span>
          <h1>{activeProduct.name}</h1>
          <p className="pl-tagline">{cleanDisplayText(activeProduct.tagline)}</p>
          <p className="pl-description">
            {cleanDisplayText(activeProduct.description.split("\n\n")[0])}
          </p>

          {isCleora ? (
            <CleoraHeroDownloadBlock
              product={activeProduct}
              release={cleoraRelease}
              detected={detected}
              copiedKey={copiedKey}
              copy={copy}
            />
          ) : (
            <PrimaryCtaBlock product={activeProduct} detected={detected} platform={platform} />
          )}

          <div className="pl-platforms">
            {activeProduct.platforms.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </div>

        <div className="pl-hero-showcase">
          <ProductHeroVisual product={activeProduct} />
        </div>
      </section>

      <section className="pl-features" id="features">
        <h2>
          {activeProduct.status === "released"
            ? `Why ${activeProduct.name}?`
            : `What ${activeProduct.name} aims to offer`}
        </h2>
        <div className="pl-features-grid">
          {activeProduct.features.map((feature, i) => (
            <div key={i} className="pl-feature-card">
              <span className="pl-feature-icon" aria-hidden="true">
                <Check size={18} />
              </span>
              <p>{cleanDisplayText(feature)}</p>
            </div>
          ))}
        </div>
      </section>

      <ProductOverviewAndDownloads
        product={activeProduct}
        content={content}
        platform={platform}
        setPlatform={setPlatform}
        copiedKey={copiedKey}
        copy={copy}
      />
    </ProductPageShell>
  );
}

/** Product landing template for mobile applications. */
export function MobileAppTemplate({
  product,
  content = defaultContent,
}: {
  product: Product;
  content?: SiteContent;
}) {
  const isDearDiary = product.slug === "dear-diary";
  const dearDiaryRelease = useDearDiaryRelease(isDearDiary);
  const activeProduct = useMemo(
    () => (isDearDiary ? syncDearDiaryProduct(product, dearDiaryRelease) : product),
    [isDearDiary, product, dearDiaryRelease]
  );
  const { detected, platform, setPlatform } = useDetectedPlatform(activeProduct);
  const { copiedKey, copy } = useClipboard();
  const androidIdx = latestReleaseIndex(activeProduct, "Android");
  const iosIdx = latestReleaseIndex(activeProduct, "iOS");
  const hasStoreReleases =
    activeProduct.status === "released" && (androidIdx >= 0 || iosIdx >= 0);
  const highlightIcons = [Sparkles, Lock, Heart, Bell, ShieldCheck];

  return (
    <ProductPageShell product={activeProduct} content={content}>
      <section className="pl-hero mobile-hero">
        <div className="pl-hero-content">
          <span className="eyebrow">
            <Smartphone size={14} />
            Mobile App
          </span>
          <h1>{activeProduct.name}</h1>
          <p className="pl-tagline">{cleanDisplayText(activeProduct.tagline)}</p>
          {isDearDiary && (
            <p className="pl-description" style={{ fontWeight: 500 }}>
              6 handcrafted themes · 100% free forever · 0 ads · No account required. Dear Diary is
              a private, offline-first Android journal for writing entries, tracking moods, and
              keeping photos and voice notes on your device by default. Connecting Google is
              optional and is used to create or restore backup snapshots in your Google Drive, not
              to sign in to Dear Diary. Read our{" "}
              <Link href="/dear-diary/privacy">Privacy Policy</Link> for details.
            </p>
          )}
          {!isDearDiary && (
            <p className="pl-description">
              {cleanDisplayText(activeProduct.description.split("\n\n")[0])}
            </p>
          )}

          {isDearDiary ? (
            <DearDiaryHeroDownloadBlock
              product={activeProduct}
              release={dearDiaryRelease}
              copiedKey={copiedKey}
              copy={copy}
            />
          ) : (
            <PrimaryCtaBlock product={activeProduct} detected={detected} platform={platform} />
          )}

          <div className="pl-platforms">
            {activeProduct.platforms.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </div>

        <div className="pl-hero-showcase">
          <ProductHeroVisual product={activeProduct} />
        </div>
      </section>

      <section className="pl-features" id="features">
        <h2>{isDearDiary ? "Built for calm, private reflection" : "Designed for mobile"}</h2>
        {isDearDiary ? (
          <div className="dd-highlights-grid">
            {DEAR_DIARY_HIGHLIGHTS.map((item, i) => {
              const Icon = highlightIcons[i % highlightIcons.length];
              return (
                <div key={item.title} className="pl-feature-card dd-highlight-card">
                  <span className="pl-feature-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  {item.pills && (
                    <div className="dd-sanctuary-pills" aria-label="Included visual themes">
                      {item.pills.map((theme) => (
                        <span key={theme}>{theme}</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="pl-features-grid mobile-features">
            {activeProduct.features.map((feature, i) => (
              <div key={i} className="pl-feature-card">
                <span className="pl-feature-icon" aria-hidden="true">
                  <Check size={18} />
                </span>
                <p>{cleanDisplayText(feature)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {hasStoreReleases && (
        <section className="pl-store-badges">
          <h2>Get {activeProduct.name}</h2>
          <div className="store-badge-row">
            {isDearDiary ? (
              <>
                <a
                  href={dearDiaryRelease.apkUrl}
                  rel="noopener noreferrer"
                  className="store-badge"
                  onClick={(e) =>
                    interceptDownloadClick(e, {
                      productSlug: activeProduct.slug,
                      productName: activeProduct.name,
                      version: dearDiaryRelease.versionName,
                      platform: "Android",
                      fileName: fileNameOf(dearDiaryRelease.apkUrl),
                      downloadUrl: dearDiaryRelease.apkUrl,
                    })
                  }
                >
                  <Download size={24} />
                  <div>
                    <small>
                      v{dearDiaryRelease.versionName} · {formatApkSizeMb(dearDiaryRelease.sizeBytes)} ·{" "}
                      {androidSdkRequirementLabel(dearDiaryRelease.minAndroidSdk)}
                    </small>
                    <strong>Download Dear Diary for Android</strong>
                  </div>
                </a>
                <a
                  href={DEAR_DIARY_GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="store-badge"
                >
                  <GithubIcon size={24} />
                  <div>
                    <small>SPLIT-ABI (ARM64-V8A), LINUX &amp; SOURCE</small>
                    <strong>GitHub Releases</strong>
                  </div>
                </a>
              </>
            ) : (
              <>
                {androidIdx >= 0 && (
                  <a
                    href={downloadHref(activeProduct, androidIdx)}
                    rel="nofollow"
                    className="store-badge"
                    onClick={(e) =>
                      interceptDownloadClick(e, {
                        productSlug: activeProduct.slug,
                        productName: activeProduct.name,
                        version: activeProduct.releases[androidIdx].version,
                        platform: "Android",
                        fileName: fileNameOf(activeProduct.releases[androidIdx].url),
                        downloadUrl: downloadHref(activeProduct, androidIdx),
                      })
                    }
                  >
                    <Download size={24} />
                    <div>
                      <small>DOWNLOAD FOR</small>
                      <strong>Android</strong>
                    </div>
                  </a>
                )}
                {iosIdx >= 0 && (
                  <a
                    href={downloadHref(activeProduct, iosIdx)}
                    rel="nofollow"
                    className="store-badge"
                    onClick={(e) =>
                      interceptDownloadClick(e, {
                        productSlug: activeProduct.slug,
                        productName: activeProduct.name,
                        version: activeProduct.releases[iosIdx].version,
                        platform: "iOS",
                        fileName: fileNameOf(activeProduct.releases[iosIdx].url),
                        downloadUrl: downloadHref(activeProduct, iosIdx),
                      })
                    }
                  >
                    <Download size={24} />
                    <div>
                      <small>DOWNLOAD FOR</small>
                      <strong>iOS</strong>
                    </div>
                  </a>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <ProductOverviewAndDownloads
        product={activeProduct}
        content={content}
        platform={platform}
        setPlatform={setPlatform}
        copiedKey={copiedKey}
        copy={copy}
      />
    </ProductPageShell>
  );
}

/** Product landing template for command-line tools. */
export function CliToolTemplate({
  product,
  content = defaultContent,
}: {
  product: Product;
  content?: SiteContent;
}) {
  const { detected, platform, setPlatform } = useDetectedPlatform(product);
  const { copiedKey, copy } = useClipboard();
  const isReleased = product.status === "released";
  const quickstartSnippet = `# Install
npm install -g ${product.slug}

# Initialize
${product.slug} init

# Run
${product.slug} start`;

  return (
    <ProductPageShell product={product} content={content}>
      <section className="pl-hero cli-hero">
        <div className="pl-hero-content">
          <span className="eyebrow">
            <Terminal size={14} />
            Command Line Tool
          </span>
          <h1>
            <code>{product.name.toLowerCase()}</code>
          </h1>
          <p className="pl-tagline">{cleanDisplayText(product.tagline)}</p>

          <div className="cli-install">
            <code>
              <span className="prompt">$</span> npm install -g {product.slug}
            </code>
            <button
              type="button"
              className={copiedKey === "cli-install" ? "copy-btn copied" : "copy-btn"}
              onClick={() => copy(`npm install -g ${product.slug}`, "cli-install")}
            >
              {copiedKey === "cli-install" ? "Copied ✓" : "Copy"}
            </button>
          </div>
          {!isReleased && (
            <p className="pl-cli-preview-note">
              Illustrative CLI preview: commands will work once {product.name} is released.
            </p>
          )}

          <p className="pl-description">{cleanDisplayText(product.description.split("\n\n")[0])}</p>

          <PrimaryCtaBlock
            product={product}
            detected={detected}
            platform={platform}
            labelPrefix="Download Binary for"
          />

          <div className="pl-platforms">
            {product.platforms.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </div>

        <div className="pl-hero-showcase">
          <ProductHeroVisual product={product} />
        </div>
      </section>

      <section className="pl-features cli-features" id="features">
        <h2>Developer friendly</h2>
        <div className="pl-features-grid">
          {product.features.map((feature, i) => (
            <div key={i} className="pl-feature-card">
              <span className="pl-feature-icon" aria-hidden="true">
                <Terminal size={18} />
              </span>
              <p>{cleanDisplayText(feature)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="pl-quickstart">
        <h2>Quick Start</h2>
        <div className="code-block">
          <div className="code-header">
            <div className="code-title">
              <span className="code-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>bash</span>
            </div>
            <button
              type="button"
              className={copiedKey === "cli-quickstart" ? "copied" : ""}
              onClick={() => copy(quickstartSnippet, "cli-quickstart")}
            >
              {copiedKey === "cli-quickstart" ? "Copied ✓" : "Copy"}
            </button>
          </div>
          <pre>
            <code>{quickstartSnippet}</code>
          </pre>
        </div>
        {!isReleased && (
          <p className="pl-cli-preview-note center">
            Example workflow preview. Verify the published package documentation upon release.
          </p>
        )}
      </section>

      <ProductOverviewAndDownloads
        product={product}
        content={content}
        platform={platform}
        setPlatform={setPlatform}
        copiedKey={copiedKey}
        copy={copy}
      />
    </ProductPageShell>
  );
}

/** Selects the landing page template matching a product's category. */
export function ProductTemplate({
  product,
  content = defaultContent,
}: {
  product: Product;
  content?: SiteContent;
}) {
  switch (product.category) {
    case "app":
      return <MobileAppTemplate product={product} content={content} />;
    case "cli":
      return <CliToolTemplate product={product} content={content} />;
    case "software":
    default:
      return <DesktopSoftwareTemplate product={product} content={content} />;
  }
}
