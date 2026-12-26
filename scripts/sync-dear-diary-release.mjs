#!/usr/bin/env node
/**
 * Syncs Dear Diary's latest GitHub Release into the manual-download catalogue `public/dear-diary/downloads.json`.
 * The separate automatic-update feed is only promoted in an explicitly reviewed change.
 *
 * Usage:
 *   node scripts/sync-dear-diary-release.mjs
 *   node scripts/sync-dear-diary-release.mjs --tag v6.0.8
 *   node scripts/sync-dear-diary-release.mjs --apk /path/to/dear-diary-v6.0.8-android-universal.apk
 *   node scripts/sync-dear-diary-release.mjs --changelog "Custom release highlights..."
 *   node scripts/sync-dear-diary-release.mjs --dry-run
 *
 * Zero Android SDK dependencies required: inspects the APK's binary AndroidManifest.xml
 * (packageId, versionCode, versionName, minAndroidSdk) and APK Signature Scheme v2/v3
 * signing certificate directly in Node.js, cross-checking with aapt2/apksigner/keytool
 * when installed.
 */

import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const REPO = "B-max12/dear_diary";
const EXPECTED_PACKAGE_ID = "com.yourname.deardiary";
const TRUSTED_DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "aurlabs.online",
]);
const DEFAULT_OUTPUT = path.resolve(process.cwd(), "public/dear-diary/downloads.json");
const HELD_UPDATE_FEED = path.resolve(process.cwd(), "public/dear-diary/release.json");
const DEFAULT_CURATED_CHANGELOG =
  "6 handcrafted UI themes (Classic, Storybook, Typewriter, Ethereal Glass, Jade Serenity, My World), BunBun Study Buddy, enhanced Gratitude Jar animations, full lossless E2EE & Google Drive backup, and reliable background reminders.";

function parseArgs(argv) {
  const opts = {
    tag: "",
    apk: "",
    changelog: "",
    versionCode: null,
    signingCert: "",
    minAndroidSdk: null,
    output: DEFAULT_OUTPUT,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === "--tag") opts.tag = next().trim();
    else if (arg === "--apk") opts.apk = path.resolve(next());
    else if (arg === "--changelog") opts.changelog = next().trim();
    else if (arg === "--version-code") opts.versionCode = Number(next());
    else if (arg === "--signing-cert") opts.signingCert = next().trim().toLowerCase().replace(/:/g, "");
    else if (arg === "--min-sdk") opts.minAndroidSdk = Number(next());
    else if (arg === "--output") opts.output = path.resolve(next());
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "-h" || arg === "--help") {
      console.log(`Usage: node scripts/sync-dear-diary-release.mjs [options]

Options:
  --tag <vX.Y.Z>         Fetch a specific GitHub release tag (default: latest)
  --apk <path>           Inspect an already-downloaded local universal APK
  --changelog <text>     Override the changelog string in downloads.json
  --version-code <int>   Override versionCode if needed
  --signing-cert <hex>   Override signingCertSha256 (64 lowercase hex chars)
  --min-sdk <int>        Override minAndroidSdk (default: read from APK manifest)
  --output <path>        Output path (default: public/dear-diary/downloads.json)
  --dry-run              Validate and print manifest without writing
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

async function fetchJson(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "aurlabs-dear-diary-release-sync/1.0",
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

async function downloadFile(url, destPath) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "aurlabs-dear-diary-release-sync/1.0" },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download APK (${res.status} ${res.statusText}): ${url}`);
  }
  const totalBytes = Number(res.headers.get("content-length") || 0);
  const out = fs.createWriteStream(destPath);
  const hash = crypto.createHash("sha256");
  let downloaded = 0;
  let lastLog = Date.now();

  try {
    for await (const chunk of res.body) {
      const buf = Buffer.from(chunk);
      hash.update(buf);
      downloaded += buf.length;
      if (!out.write(buf)) {
        await new Promise((resolve) => out.once("drain", resolve));
      }
      if (Date.now() - lastLog > 4000) {
        const pct = totalBytes > 0 ? ` (${((downloaded / totalBytes) * 100).toFixed(1)}%)` : "";
        process.stderr.write(`Downloading universal APK: ${(downloaded / 1048576).toFixed(1)} MB${pct}\n`);
        lastLog = Date.now();
      }
    }
    await new Promise((resolve, reject) => {
      out.end((err) => (err ? reject(err) : resolve()));
    });
  } catch (err) {
    out.destroy();
    throw err;
  }

  return { sha256: hash.digest("hex"), sizeBytes: downloaded };
}

async function hashLocalFile(filePath) {
  const stat = fs.statSync(filePath);
  const hash = crypto.createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return { sha256: hash.digest("hex"), sizeBytes: stat.size };
}

function readRange(fd, offset, length) {
  const buf = Buffer.alloc(length);
  let readTotal = 0;
  while (readTotal < length) {
    const n = fs.readSync(fd, buf, readTotal, length - readTotal, offset + readTotal);
    if (n <= 0) break;
    readTotal += n;
  }
  return readTotal === length ? buf : buf.subarray(0, readTotal);
}

/**
 * Locate ZIP End-of-Central-Directory and Central Directory offset/size.
 */
function readZipDirectory(fd, fileSize) {
  const tailLen = Math.min(fileSize, 65557);
  const tailOffset = fileSize - tailLen;
  const tail = readRange(fd, tailOffset, tailLen);

  let eocdPos = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === 0x06054b50) {
      const commentLen = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLen === tail.length) {
        eocdPos = i;
        break;
      }
    }
  }
  if (eocdPos < 0) throw new Error("Invalid APK/ZIP: End-of-Central-Directory not found");

  const cdSize = tail.readUInt32LE(eocdPos + 12);
  const cdOffset = tail.readUInt32LE(eocdPos + 16);
  const cdBuf = readRange(fd, cdOffset, cdSize);

  const entries = new Map();
  let pos = 0;
  while (pos + 46 <= cdBuf.length) {
    if (cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = cdBuf.readUInt16LE(pos + 10);
    const compressedSize = cdBuf.readUInt32LE(pos + 20);
    const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);
    const name = cdBuf.toString("utf8", pos + 46, pos + 46 + nameLen);
    entries.set(name, { name, method, compressedSize, uncompressedSize, localHeaderOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return { cdOffset, cdSize, entries };
}

function extractZipEntry(fd, entry) {
  const lfh = readRange(fd, entry.localHeaderOffset, 30);
  if (lfh.readUInt32LE(0) !== 0x04034b50) {
    throw new Error(`Invalid local file header for ${entry.name}`);
  }
  const nameLen = lfh.readUInt16LE(26);
  const extraLen = lfh.readUInt16LE(28);
  const dataOffset = entry.localHeaderOffset + 30 + nameLen + extraLen;
  const raw = readRange(fd, dataOffset, entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return zlib.inflateRawSync(raw);
  throw new Error(`Unsupported ZIP compression method ${entry.method} for ${entry.name}`);
}

/**
 * Pure-Node parser for Android binary XML (AndroidManifest.xml).
 * Extracts packageId, versionCode, versionName, and minSdkVersion.
 */
function parseAndroidBinaryManifest(buf) {
  if (buf.length < 8 || buf.readUInt16LE(0) !== 0x0003) {
    throw new Error("AndroidManifest.xml is not valid Android binary XML (AXML)");
  }

  let strings = [];
  let resourceMap = [];
  const result = {
    packageId: "",
    versionCode: null,
    versionCodeMajor: 0,
    versionName: "",
    minAndroidSdk: null,
  };

  let offset = buf.readUInt16LE(2); // usually 8
  while (offset + 8 <= buf.length) {
    const chunkType = buf.readUInt16LE(offset);
    const headerSize = buf.readUInt16LE(offset + 2);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkSize < 8 || offset + chunkSize > buf.length) break;

    if (chunkType === 0x0001) {
      // RES_STRING_POOL_TYPE
      const stringCount = buf.readUInt32LE(offset + 8);
      const flags = buf.readUInt32LE(offset + 16);
      const stringsStart = buf.readUInt32LE(offset + 20);
      const isUtf8 = (flags & 0x0100) !== 0;
      const offsetsBase = offset + headerSize;
      const dataBase = offset + stringsStart;
      strings = new Array(stringCount);

      for (let i = 0; i < stringCount; i++) {
        let p = dataBase + buf.readUInt32LE(offsetsBase + i * 4);
        if (isUtf8) {
          // UTF-16 char count (1 or 2 bytes)
          const c1 = buf[p++];
          if (c1 & 0x80) p++;
          // UTF-8 byte length (1 or 2 bytes)
          let byteLen = buf[p++];
          if (byteLen & 0x80) {
            byteLen = ((byteLen & 0x7f) << 8) | buf[p++];
          }
          strings[i] = buf.toString("utf8", p, p + byteLen);
        } else {
          // UTF-16LE char count (1 or 2 uint16)
          let charLen = buf.readUInt16LE(p);
          p += 2;
          if (charLen & 0x8000) {
            charLen = ((charLen & 0x7fff) << 16) | buf.readUInt16LE(p);
            p += 2;
          }
          strings[i] = buf.toString("utf16le", p, p + charLen * 2);
        }
      }
    } else if (chunkType === 0x0180) {
      // RES_XML_RESOURCE_MAP_TYPE
      const count = Math.floor((chunkSize - headerSize) / 4);
      resourceMap = new Array(count);
      for (let i = 0; i < count; i++) {
        resourceMap[i] = buf.readUInt32LE(offset + headerSize + i * 4);
      }
    } else if (chunkType === 0x0102) {
      // RES_XML_START_ELEMENT_TYPE
      const ext = offset + headerSize;
      const nameIdx = buf.readInt32LE(ext + 4);
      const attrStart = buf.readUInt16LE(ext + 8);
      const attrSize = buf.readUInt16LE(ext + 10);
      const attrCount = buf.readUInt16LE(ext + 12);
      const tagName = nameIdx >= 0 ? strings[nameIdx] : "";

      if (tagName === "manifest" || tagName === "uses-sdk") {
        for (let i = 0; i < attrCount; i++) {
          const a = ext + attrStart + i * attrSize;
          const attrNameIdx = buf.readInt32LE(a + 4);
          const rawValueIdx = buf.readInt32LE(a + 8);
          const dataType = buf[a + 15];
          const data = buf.readUInt32LE(a + 16);
          const attrName = attrNameIdx >= 0 ? strings[attrNameIdx] : "";
          const attrResId = attrNameIdx >= 0 && attrNameIdx < resourceMap.length ? resourceMap[attrNameIdx] : 0;

          const asString = () => {
            if (rawValueIdx >= 0 && rawValueIdx < strings.length) return strings[rawValueIdx];
            if (dataType === 0x03 && data < strings.length) return strings[data];
            return "";
          };
          const asInt = () => {
            if (dataType === 0x10 || dataType === 0x11) return data;
            const s = asString();
            return /^\d+$/.test(s) ? Number(s) : null;
          };

          if (tagName === "manifest") {
            if (attrName === "package") result.packageId = asString();
            else if (attrResId === 0x0101021b || attrName === "versionCode") result.versionCode = asInt();
            else if (attrResId === 0x01010576 || attrName === "versionCodeMajor") result.versionCodeMajor = asInt() || 0;
            else if (attrResId === 0x0101021c || attrName === "versionName") result.versionName = asString();
          } else if (tagName === "uses-sdk") {
            if (attrResId === 0x0101020c || attrName === "minSdkVersion") result.minAndroidSdk = asInt();
          }
        }
      }
    }

    offset += chunkSize;
  }

  if (result.versionCode !== null && result.versionCodeMajor) {
    result.versionCode = result.versionCodeMajor * 2 ** 32 + result.versionCode;
  }
  return result;
}

/**
 * Pure-Node extractor for the X.509 certificate SHA-256 inside the
 * APK Signing Block (APK Signature Scheme v2 / v3 / v3.1).
 */
function extractApkSigningBlockCertSha256(fd, cdOffset) {
  if (cdOffset < 32) return null;
  const footer = readRange(fd, cdOffset - 24, 24);
  const magic = footer.subarray(8, 24).toString("ascii");
  if (magic !== "APK Sig Block 42") return null;

  const blockSizeFooter = Number(footer.readBigUInt64LE(0));
  const blockStart = cdOffset - blockSizeFooter - 8;
  if (blockStart < 0) return null;

  const headerSizeBuf = readRange(fd, blockStart, 8);
  const blockSizeHeader = Number(headerSizeBuf.readBigUInt64LE(0));
  if (blockSizeHeader !== blockSizeFooter) return null;

  const pairsBuf = readRange(fd, blockStart + 8, blockSizeFooter - 24);
  const schemeIds = new Map([
    [0x7109871a, "v2"],
    [0xf05368c0, "v3"],
    [0x1b93ad61, "v3.1"],
  ]);

  const found = {};
  let pos = 0;
  while (pos + 12 <= pairsBuf.length) {
    const pairLen = Number(pairsBuf.readBigUInt64LE(pos));
    pos += 8;
    if (pairLen < 4 || pos + pairLen > pairsBuf.length) break;
    const pairId = pairsBuf.readUInt32LE(pos);
    const val = pairsBuf.subarray(pos + 4, pos + pairLen);
    pos += pairLen;

    const scheme = schemeIds.get(pairId);
    if (!scheme || val.length < 16) continue;

    try {
      // signers (len-prefixed) -> signer[0] (len-prefixed) -> signedData (len-prefixed)
      let p = 0;
      const signersLen = val.readUInt32LE(p);
      p += 4;
      if (p + signersLen > val.length) continue;
      const signerLen = val.readUInt32LE(p);
      p += 4;
      if (p + signerLen > val.length) continue;
      const signedDataLen = val.readUInt32LE(p);
      p += 4;
      const signedData = val.subarray(p, p + signedDataLen);

      // Inside signedData: digests (len-prefixed), certificates (len-prefixed)
      let sp = 0;
      const digestsLen = signedData.readUInt32LE(sp);
      sp += 4 + digestsLen;
      const certsLen = signedData.readUInt32LE(sp);
      sp += 4;
      if (sp + certsLen > signedData.length) continue;
      const firstCertLen = signedData.readUInt32LE(sp);
      sp += 4;
      const certDer = signedData.subarray(sp, sp + firstCertLen);
      if (certDer.length === firstCertLen && certDer.length > 32) {
        found[scheme] = crypto.createHash("sha256").update(certDer).digest("hex");
      }
    } catch {
      // ignore malformed scheme block
    }
  }

  return found.v3 || found.v2 || found["v3.1"] || null;
}

function tryCommandCertSha256(apkPath) {
  // Prefer apksigner when available
  try {
    const out = execFileSync("apksigner", ["verify", "--print-certs", apkPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const m = out.match(/certificate SHA-256 digest:\s*([0-9a-fA-F:]{64,95})/i);
    if (m) return { source: "apksigner", sha256: m[1].replace(/:/g, "").toLowerCase() };
  } catch {
    // apksigner not installed or failed
  }
  // Fallback to keytool (v1 JAR cert)
  try {
    const out = execFileSync("keytool", ["-printcert", "-jarfile", apkPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const m = out.match(/SHA256:\s*([0-9A-Fa-f:]{64,95})/);
    if (m) return { source: "keytool", sha256: m[1].replace(/:/g, "").toLowerCase() };
  } catch {
    // keytool not installed or v1 signature absent
  }
  return null;
}

function tryAapt2Badging(apkPath) {
  try {
    const out = execFileSync("aapt2", ["dump", "badging", apkPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const pkg = out.match(/package:\s+name='([^']+)'\s+versionCode='(\d+)'\s+versionName='([^']+)'/);
    const sdk = out.match(/sdkVersion:'(\d+)'/);
    if (!pkg) return null;
    return {
      packageId: pkg[1],
      versionCode: Number(pkg[2]),
      versionName: pkg[3],
      minAndroidSdk: sdk ? Number(sdk[1]) : null,
    };
  } catch {
    return null;
  }
}

function inspectApk(apkPath) {
  const stat = fs.statSync(apkPath);
  const fd = fs.openSync(apkPath, "r");
  try {
    const { cdOffset, entries } = readZipDirectory(fd, stat.size);
    const manifestEntry = entries.get("AndroidManifest.xml");
    if (!manifestEntry) {
      throw new Error("APK does not contain AndroidManifest.xml");
    }
    const manifestBytes = extractZipEntry(fd, manifestEntry);
    const axml = parseAndroidBinaryManifest(manifestBytes);
    const aapt = tryAapt2Badging(apkPath);
    if (aapt && axml.versionCode !== null && aapt.versionCode !== axml.versionCode) {
      throw new Error(`versionCode mismatch between AXML (${axml.versionCode}) and aapt2 (${aapt.versionCode})`);
    }

    const sigBlockCert = extractApkSigningBlockCertSha256(fd, cdOffset);
    const cliCert = tryCommandCertSha256(apkPath);
    if (sigBlockCert && cliCert && sigBlockCert !== cliCert.sha256) {
      throw new Error(
        `Signing certificate SHA-256 mismatch between APK Signing Block (${sigBlockCert}) and ${cliCert.source} (${cliCert.sha256})`
      );
    }

    return {
      packageId: aapt?.packageId || axml.packageId,
      versionCode: aapt?.versionCode ?? axml.versionCode,
      versionName: aapt?.versionName || axml.versionName,
      minAndroidSdk: aapt?.minAndroidSdk ?? axml.minAndroidSdk,
      signingCertSha256: sigBlockCert || cliCert?.sha256 || "",
      certSources: [
        ...(sigBlockCert ? ["apk-signing-block-v2/v3"] : []),
        ...(cliCert ? [cliCert.source] : []),
      ],
    };
  } finally {
    fs.closeSync(fd);
  }
}

function buildChangelogFromBody(body) {
  if (!body || typeof body !== "string") return DEFAULT_CURATED_CHANGELOG;
  const bullets = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line))
    .map((line) => line.replace(/^[-*]\s+/, "").replace(/\.+$/, "").trim())
    .filter(Boolean);
  if (bullets.length === 0) return DEFAULT_CURATED_CHANGELOG;
  const joined = bullets.slice(0, 5).join("; ") + ".";
  return joined.length <= 360 ? joined : joined.slice(0, 357).replace(/[;,\s]+$/, "") + "...";
}

function validateManifest(m) {
  const errors = [];
  if (m.packageId !== EXPECTED_PACKAGE_ID) {
    errors.push(`packageId must be "${EXPECTED_PACKAGE_ID}", got "${m.packageId}"`);
  }
  if (typeof m.versionName !== "string" || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(m.versionName)) {
    errors.push(`versionName must be a valid semantic version without leading "v", got "${m.versionName}"`);
  }
  if (!Number.isInteger(m.versionCode) || m.versionCode <= 8) {
    errors.push(`versionCode must be an integer > 8, got ${JSON.stringify(m.versionCode)}`);
  }
  try {
    const u = new URL(m.apkUrl);
    if (u.protocol !== "https:") errors.push(`apkUrl must use HTTPS: ${m.apkUrl}`);
    if (!TRUSTED_DOWNLOAD_HOSTS.has(u.hostname)) {
      errors.push(`apkUrl host "${u.hostname}" is not in trusted updater hosts`);
    }
    if (!u.pathname.endsWith(".apk")) errors.push(`apkUrl must end with .apk: ${m.apkUrl}`);
  } catch {
    errors.push(`apkUrl is not a valid URL: ${m.apkUrl}`);
  }
  if (typeof m.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(m.sha256)) {
    errors.push(`sha256 must be 64 lowercase hex chars, got "${m.sha256}"`);
  }
  if (!Number.isInteger(m.sizeBytes) || m.sizeBytes <= 0) {
    errors.push(`sizeBytes must be a positive integer, got ${JSON.stringify(m.sizeBytes)}`);
  }
  if (typeof m.changelog !== "string" || m.changelog.trim().length < 10) {
    errors.push(`changelog must be a non-empty summary`);
  }
  if (typeof m.signingCertSha256 !== "string" || !/^[a-f0-9]{64}$/.test(m.signingCertSha256)) {
    errors.push(`signingCertSha256 must be 64 lowercase hex chars, got "${m.signingCertSha256}"`);
  }
  if (!Number.isInteger(m.minAndroidSdk) || m.minAndroidSdk < 21) {
    errors.push(`minAndroidSdk must be an integer >= 21, got ${JSON.stringify(m.minAndroidSdk)}`);
  }
  const serialized = JSON.stringify(m);
  if (/<[A-Z0-9_]+>|PLACEHOLDER|TODO/i.test(serialized)) {
    errors.push("Manifest contains placeholder text");
  }
  if (errors.length > 0) {
    throw new Error("Release manifest validation failed:\n  - " + errors.join("\n  - "));
  }
}

const ABI_SUFFIXES = { universal: 0, "arm64-v8a": 2000, "armeabi-v7a": 1000, x86_64: 4000 };
const OTHER_SUFFIXES = [
  "android.aab", "windows-x86_64-portable.zip", "linux-x86_64.tar.gz",
  "macos-arm64.dmg", "macos-arm64.zip", "ios-unsigned.ipa",
];

function checkedAsset(release, filename) {
  const assets = (release.assets || []).filter((a) => a.name === filename);
  if (assets.length !== 1) throw new Error(`Missing or duplicate GitHub Release asset: ${filename}`);
  const a = assets[0];
  const url = `https://github.com/${REPO}/releases/download/${release.tag_name}/${filename}`;
  if (a.browser_download_url !== url || !Number.isSafeInteger(a.size) || a.size <= 0 || !/^sha256:[a-f0-9]{64}$/.test(a.digest || "")) {
    throw new Error(`Invalid GitHub asset metadata: ${filename}`);
  }
  return { url, sha256: a.digest.slice(7), sizeBytes: a.size };
}

async function fetchCheckedSmallAsset(asset) {
  if (asset.sizeBytes > 100_000) throw new Error("Unexpectedly large release metadata asset");
  const res = await fetch(asset.url, { headers: { "User-Agent": "aurlabs-dear-diary-release-sync/1.0" } });
  if (!res.ok || !TRUSTED_DOWNLOAD_HOSTS.has(new URL(res.url).hostname)) throw new Error(`Could not fetch trusted release metadata at ${asset.url}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length !== asset.sizeBytes || crypto.createHash("sha256").update(body).digest("hex") !== asset.sha256) {
    throw new Error(`Release metadata asset digest or size mismatch: ${asset.url}`);
  }
  return body.toString("utf8");
}

/**
 * Preserve release-generated multi-ABI metadata and require all ten exact
 * released files, as well as the official digest list. Never collapse a
 * verified multi-ABI feed to a universal-only file.
 */
async function getCompleteReleaseMetadata(release, manifest, existing) {
  const prefix = `dear-diary-${release.tag_name}-`;
  const candidateName = `${prefix}release-manifest.json`;
  if (!(release.assets || []).some((a) => a.name === candidateName)) {
    if (existing?.artifacts) throw new Error("Refusing to replace a multi-ABI feed with a release missing its ABI candidate");
    return {};
  }
  const candidateAsset = checkedAsset(release, candidateName);
  const candidate = JSON.parse(await fetchCheckedSmallAsset(candidateAsset));
  for (const key of ["packageId", "versionName", "versionCode", "apkUrl", "sha256", "sizeBytes", "signingCertSha256", "minAndroidSdk"]) {
    if (candidate[key] !== manifest[key]) throw new Error(`Release candidate disagrees with verified universal APK: ${key}`);
  }
  const sums = new Map();
  for (const line of (await fetchCheckedSmallAsset(checkedAsset(release, "SHA256SUMS.txt"))).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^([a-f0-9]{64})\s+\*?([^\s]+)$/);
    if (!match || sums.has(match[2])) throw new Error("Invalid or duplicate line in release checksum list");
    sums.set(match[2], match[1]);
  }
  const checkSum = (name, asset) => {
    if (sums.get(name) !== asset.sha256) throw new Error(`SHA256SUMS disagrees with GitHub: ${name}`);
  };
  checkSum(candidateName, candidateAsset);
  const artifacts = {};
  if (Object.keys(candidate.artifacts || {}).length !== Object.keys(ABI_SUFFIXES).length) throw new Error("Incomplete ABI candidate");
  for (const [abi, offset] of Object.entries(ABI_SUFFIXES)) {
    const filename = `${prefix}android-${abi}.apk`;
    const asset = checkedAsset(release, filename);
    checkSum(filename, asset);
    const art = candidate.artifacts[abi];
    if (!art || art.abi !== abi || art.versionCode !== manifest.versionCode + offset || art.apkUrl !== asset.url || art.sha256 !== asset.sha256 || art.sizeBytes !== asset.sizeBytes) {
      throw new Error(`Candidate disagrees with release asset: ${filename}`);
    }
    artifacts[abi] = art;
  }
  const packages = {};
  for (const suffix of OTHER_SUFFIXES) {
    const fileName = prefix + suffix;
    const asset = checkedAsset(release, fileName);
    checkSum(fileName, asset);
    packages[suffix] = asset;
  }
  const releaseDate = String(release.published_at || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) throw new Error("GitHub publication date missing");
  return { artifacts, packages, releaseDate };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.output === HELD_UPDATE_FEED) throw new Error("Automatic updater promotion requires an explicit reviewed change. Use the manual downloads catalogue; do not write release.json.");
  const existing = fs.existsSync(opts.output)
    ? JSON.parse(fs.readFileSync(opts.output, "utf8"))
    : null;

  const apiUrl = opts.tag
    ? `https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(opts.tag)}`
    : `https://api.github.com/repos/${REPO}/releases/latest`;

  process.stderr.write(`Fetching release metadata from ${apiUrl}...\n`);
  const release = await fetchJson(apiUrl);
  const tag = String(release.tag_name || "").trim();
  const versionNameFromTag = tag.replace(/^v/i, "");

  const universalAsset = (release.assets || []).find((a) =>
    /^dear-diary-.*-android-universal\.apk$/i.test(String(a.name || ""))
  );
  if (!universalAsset || !universalAsset.browser_download_url) {
    throw new Error(`No dear-diary-*-android-universal.apk asset found in release ${tag}`);
  }

  let apkPath = opts.apk;
  let tempDir = "";
  let sha256 = "";
  let sizeBytes = 0;

  try {
    if (apkPath) {
      if (!fs.existsSync(apkPath)) throw new Error(`Local APK not found: ${apkPath}`);
      process.stderr.write(`Hashing local APK: ${apkPath}\n`);
      ({ sha256, sizeBytes } = await hashLocalFile(apkPath));
    } else {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "dear-diary-release-"));
      apkPath = path.join(tempDir, universalAsset.name);
      process.stderr.write(`Downloading ${universalAsset.browser_download_url}...\n`);
      ({ sha256, sizeBytes } = await downloadFile(universalAsset.browser_download_url, apkPath));
    }

    if (typeof universalAsset.size === "number" && universalAsset.size !== sizeBytes) {
      throw new Error(
        `APK size mismatch: local/downloaded=${sizeBytes} bytes, GitHub Release asset=${universalAsset.size} bytes`
      );
    }
    if (typeof universalAsset.digest === "string" && universalAsset.digest.startsWith("sha256:")) {
      const ghSha = universalAsset.digest.slice("sha256:".length).toLowerCase();
      if (ghSha !== sha256) {
        throw new Error(`APK SHA-256 mismatch: computed=${sha256}, GitHub digest=${ghSha}`);
      }
    }

    process.stderr.write("Inspecting AndroidManifest.xml and APK signing certificate...\n");
    const inspected = inspectApk(apkPath);

    const versionName = inspected.versionName;
    if (versionName !== versionNameFromTag) throw new Error("APK versionName does not match the release tag");
    if (inspected.packageId !== EXPECTED_PACKAGE_ID) throw new Error("Unexpected APK package ID");
    if (!inspected.signingCertSha256 || !inspected.certSources.length) throw new Error("Unable to inspect the APK signing certificate; refusing to reuse a prior fingerprint");
    if (opts.signingCert && opts.signingCert !== inspected.signingCertSha256) throw new Error("Signing certificate override disagrees with inspected APK");
    if (existing?.signingCertSha256 && existing.signingCertSha256 !== inspected.signingCertSha256) throw new Error("APK signing identity differs from the existing release; verify migration before publishing");
    if (opts.versionCode !== null && opts.versionCode !== inspected.versionCode) throw new Error("Version code override disagrees with APK");
    if (opts.minAndroidSdk !== null && opts.minAndroidSdk !== inspected.minAndroidSdk) throw new Error("Minimum SDK override disagrees with APK");
    const versionCode = inspected.versionCode;
    const signingCertSha256 = inspected.signingCertSha256;
    const minAndroidSdk = inspected.minAndroidSdk;

    const changelog =
      opts.changelog ||
      (existing && existing.versionName === versionNameFromTag && existing.changelog
        ? existing.changelog
        : versionNameFromTag === "6.0.8"
          ? DEFAULT_CURATED_CHANGELOG
          : buildChangelogFromBody(release.body));

    const manifest = {
      packageId: inspected.packageId || EXPECTED_PACKAGE_ID,
      versionName: versionNameFromTag || versionName,
      versionCode,
      apkUrl: universalAsset.browser_download_url,
      sha256,
      sizeBytes,
      changelog,
      signingCertSha256,
      minAndroidSdk,
    };

    Object.assign(manifest, await getCompleteReleaseMetadata(release, manifest, existing));
    validateManifest(manifest);

    process.stderr.write(
      `Verified APK: packageId=${manifest.packageId}, version=${manifest.versionName} (code ${manifest.versionCode}), minSdk=${manifest.minAndroidSdk}, certSources=[${inspected.certSources.join(", ")}]\n`
    );

    const formatted = JSON.stringify(manifest, null, 2) + "\n";
    if (opts.dryRun) {
      process.stdout.write(formatted);
      return;
    }

    fs.mkdirSync(path.dirname(opts.output), { recursive: true });
    const tmpOut = `${opts.output}.tmp-${process.pid}`;
    fs.writeFileSync(tmpOut, formatted, "utf8");
    fs.renameSync(tmpOut, opts.output);
    process.stderr.write(`Wrote validated release manifest to ${opts.output}\n`);
    process.stdout.write(formatted);
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  process.stderr.write(`ERROR: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
