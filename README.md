<div align="center">

<a href="https://aurlabs.online">
  <img src="public/logo-512.png" alt="Aur Labs Logo" width="110" height="110" />
</a>

# ✨ Aur Labs

### **Good software. For everyone.**

**The official web platform, product distribution hub, editorial CMS, and in-app update backend for [aurlabs.online](https://aurlabs.online).**  
*Built by an independent, non-profit software lab creating free, ad-free desktop, Android, and command-line tools.*

<br />

[![Live Site](https://img.shields.io/badge/🌐_Live-aurlabs.online-8D6613?style=for-the-badge)](https://aurlabs.online)
[![CI](https://img.shields.io/github/actions/workflow/status/B-max12/aurlabs-complete-site/ci.yml?branch=main&style=for-the-badge&label=CI%20Verify&logo=githubactions&logoColor=white)](https://github.com/B-max12/aurlabs-complete-site/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16.3.4-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2.6-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Lighthouse](https://img.shields.io/badge/Mobile_Lighthouse-100%2F100%2F100%2F100-067647?style=for-the-badge&logo=lighthouse&logoColor=white)](https://aurlabs.online)

<p>
  <a href="#-highlights"><b>Highlights</b></a> •
  <a href="#-flagship-products"><b>Products</b></a> •
  <a href="#-tech-stack"><b>Tech Stack</b></a> •
  <a href="#-quick-start"><b>Quick Start</b></a> •
  <a href="#-release-sync"><b>Release Sync</b></a> •
  <a href="#-testing--ci"><b>Testing</b></a> •
  <a href="#-connect-with-aur-labs"><b>Community</b></a>
</p>

</div>

---

## 🌟 Highlights

- **🛡️ Verifiable, Free Software Hub** — Showcases Aur Labs desktop, mobile, and CLI tools with **SHA-256 verification checksums**, zero ads, no forced accounts, and clean canonical product pages (`/<slug>`).
- **📲 Dear Diary In-App Updater & Synced Download Page** — Serves the verified HTTPS update manifest at [`/dear-diary/release.json`](https://aurlabs.online/dear-diary/release.json) (`Cache-Control: public, max-age=300`) and drives `/dear-diary` from the exact same source of truth so download links, versions, APK sizes, changelogs, and signing certificate hashes never drift.
- **📰 First-Class Editorial CMS & Feeds** — Powers **Journal** (`/journal`), **Research** (`/research`), and clearly labeled **Columns (Opinion)** (`/columns`) with interactive diagrams, auto-generated tables of contents, UTC `publishedAt` timestamps, **RSS 2.0** (`/feed.xml`), and **JSON Feed 1.1** (`/feed.json`).
- **🔐 Isolated Draft-Only Automation API** — Keeps human 30-minute `/admin` sessions strictly separate from automation via owner-revocable bearer tokens, server-enforced draft-only permissions, and daily **Asia/Karachi** idempotency keys.
- **🧭 Open-Source Discovery Directory** — Curates independent community open-source projects at [`/discovery`](https://aurlabs.online/discovery) with live GitHub star badges and direct links to original creator repositories.
- **🤖 Auri Interactive Guide** — Lazy-loaded 3D **Three.js** companion (`⌘K` command palette + team-authored knowledge base) that helps visitors without blocking initial page render.
- **⚡ 100/100/100/100 Mobile Lighthouse & SEO/GEO Ready** — Server-rendered App Router pages, unified `@graph` JSON-LD, `100%` `lastmod` dynamic [`/sitemap.xml`](https://aurlabs.online/sitemap.xml), [`/llms.txt`](https://aurlabs.online/llms.txt), Pearl & Bronze light/dark themes, and hardened security headers / CSP.

---

## 📱 Flagship Products

| Product | Category | Description | Live Page |
| :--- | :--- | :--- | :--- |
| **📔 Dear Diary** | Android Mobile App | **Offline-first private journal** with 6 handcrafted visual sanctuaries, Gratitude Jar, BunBun Study Buddy, and optional encrypted Google Drive backup snapshots. | [aurlabs.online/dear-diary](https://aurlabs.online/dear-diary) |
| **⬇️ GrabIt** | Desktop Utility | **Fast, dependable download manager** and everyday file utility built for clean, reliable transfers. | [aurlabs.online/grabit](https://aurlabs.online/grabit) |
| **🗂️ Cleora** | Desktop Utility | **Local-first file utility** designed for calm, clutter-free organization without subscriptions or telemetry. | [aurlabs.online/cleora](https://aurlabs.online/cleora) |
| **🎨 Mystique** | Linux Desktop Studio | **Reproducible GNOME Wayland theming studio** with snapshot safety and modular desktop customization. | [aurlabs.online/mystique](https://aurlabs.online/mystique) |
| **🧭 Discovery** | Open-Source Directory | **Community open-source picks** from independent creators with verified downloads and GitHub links. | [aurlabs.online/discovery](https://aurlabs.online/discovery) |

---

## 🧱 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **⚡ Framework** | **Next.js `16.3.4`** (App Router, Turbopack, Route Handlers, `proxy.ts` redirects) |
| **⚛️ UI & Runtime** | **React `19.2.6`**, **TypeScript `5.9.3`**, **Node.js `>=22.13.0`** |
| **🎨 Styling & Components** | **Tailwind CSS `4.2.1`**, custom Pearl & Bronze theme (`app/public-theme.css`), **Lucide Icons**, **Radix UI**, **Base UI**, **cmdk** |
| **🧊 3D & Interactive UI** | **Three.js `0.186.1`** (lazy-loaded Auri guide & 3D brand visuals), **Recharts** |
| **🗄️ Database & Storage** | **PostgreSQL** via **Supabase** (`postgres` transaction pooler adapter in `lib/db.ts`) |
| **✅ Validation & Security** | **Zod `3.25.76`**, PBKDF2-SHA256 admin auth, strict CSP, HSTS, rate limiting, same-origin UTM sanitization |
| **☁️ Hosting & CI** | **Vercel** (auto-deploy from `main`), **GitHub Actions** (`.github/workflows/ci.yml`) |

---

## 🗺️ Routes & Machine-Readable Endpoints

### 🌐 Public & Studio Routes
| Route | Purpose |
| :--- | :--- |
| `/` | Homepage with **Interactive Lab Workbench**, featured tools, mission, and tabbed editorial showcase |
| `/products` · `/<slug>` | Searchable catalogue & canonical product landing pages (301 redirects from `/products/<slug>` and legacy aliases) |
| `/<slug>/privacy` · `/terms` · `/support` | Per-product legal & OAuth verification pages with unique headings and `WebPage` JSON-LD |
| `/discovery` · `/discovery/<slug>` | Community open-source directory & project detail pages |
| `/journal` · `/research` · `/columns` | Editorial hubs with crawlable pagination (`?page=N`), search, topic filters, and article detail pages |
| `/about` · `/join` · `/support` · `/contact` | Lab story, team profiles, volunteer application, support info, and contact form |
| `/admin` | Protected **Admin Studio** (CMS, Team Access, Editorial Draft Service keys, Media Library, Submissions Inbox, Site Settings) |

### 🤖 Feeds, Manifests & APIs
| Endpoint | Purpose |
| :--- | :--- |
| `GET /dear-diary/release.json` | Verified Android in-app update manifest (`application/json; charset=utf-8`, `max-age=300`) |
| `GET /cleora/release.json` | Verified Cleora desktop auto-update manifest for Linux, Windows & macOS (`max-age=300, must-revalidate`) |
| `GET /sitemap.xml` · `GET /robots.txt` | Dynamic XML sitemap (`100%` `lastmod`, drafts excluded) & AI-search-friendly `robots.txt` |
| `GET /feed.xml` · `GET /feed.json` | Syndicated **RSS 2.0** and **JSON Feed 1.1** across Journal, Research, and Columns |
| `GET /llms.txt` | v2-validated Markdown map for AI coding agents (`text/markdown; charset=utf-8`) |
| `POST /api/editorial/drafts` | Draft-only automation endpoint with Bearer auth & daily Asia/Karachi idempotency |
| `GET /api/download` | Safe HTTPS redirect & rate-limited download counter for released builds |
| `GET /api/health` | Runtime and database connectivity health check |

---

## 📁 Project Structure

```text
.
├── app/
│   ├── [[...slug]]/page.tsx      # Dynamic SSR routing, metadata, and JSON-LD @graph
│   ├── [productSlug]/            # Per-product privacy, terms, and support routes
│   ├── api/                      # Admin, editorial drafts, media, download, Auri, GitHub stars, health
│   ├── product-templates.tsx     # Desktop, Mobile (Dear Diary release hub), and CLI product pages
│   ├── site.tsx                  # Public UI shell, editorial indexes/articles, footer, author bios
│   ├── sitemap.ts · robots.ts    # Dynamic sitemap.xml & robots.txt
│   └── feed.xml/ · feed.json/    # RSS 2.0 & JSON Feed 1.1 route handlers
├── lib/
│   ├── content.ts                # Core types, defaults, text cleanup, same-origin URL sanitizer
│   ├── dear-diary-release.ts     # Single source of truth tying release.json to UI, JSON-LD & downloads
│   ├── seo.ts                    # Canonical metadata helpers & Schema.org @graph builders
│   ├── social.ts                 # Strict social URL validation & Organization sameAs generator
│   ├── validation.ts             # Zod schemas for CMS items, drafts, settings, and forms
│   ├── server.ts · db.ts         # Cached public content reads, auth/sessions, Postgres pooler
│   └── draft-service.ts          # Scoped draft-only service tokens & idempotency enforcement
├── public/
│   ├── dear-diary/release.json   # Live Dear Diary Android updater manifest
│   ├── llms.txt                  # AI agent site summary (v2 spec)
│   └── logo-512.png              # 3D Aur Labs brand mark & OG assets
├── scripts/
│   └── sync-dear-diary-release.mjs # 1-command GitHub Release -> verified release.json sync
├── tests/                        # 6 zero-flaky Node.js verification suites run in CI
├── docs/                         # Editorial automation & Discovery contributor guides
├── next.config.ts                # Security headers, CSP, image optimization, release.json & llms.txt headers
└── proxy.ts                      # Single-hop 301 canonical & legacy slug redirects
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js `>= 22.13.0`**
- **pnpm `11.x`** (`corepack enable`)
- A **PostgreSQL / Supabase** connection string (optional for read-only fallback preview using built-in `defaultContent`)

### 1. Clone & Install
```bash
git clone https://github.com/B-max12/aurlabs-complete-site.git
cd aurlabs-complete-site
pnpm install --frozen-lockfile
```

### 2. Configure Environment
```bash
cp .env.example .env.local
```
Edit `.env.local` with your local or staging values (never commit real secrets).

### 3. Run Locally
```bash
pnpm dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### 4. Production Build
```bash
pnpm build && pnpm start
```

---

## ⚙️ Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `SUPABASE_DB_URL` | **Yes** | PostgreSQL connection string (Supabase transaction pooler, port `6543`; `DATABASE_URL` also supported) |
| `AUR_ADMIN_SETUP_TOKEN` | **Setup** | Random 32+ char token used once to provision the initial Owner account in `/admin` |
| `AUR_DRAFT_SERVICE_SECRET` | Optional | Secret-store bearer token for the draft-only editorial automation API (or manage keys in `/admin`) |
| `RESEND_API_KEY` | Optional | Enables outbound email notifications for `/contact` and `/join` form submissions |
| `MAIL_FROM` / `MAIL_TO` | Optional | Sender & recipient addresses for submission notifications (defaults to `aur@aurlabs.online`) |
| `DB_SSL` | Local only | Set `DB_SSL=off` only when connecting to a local non-SSL Postgres instance |

> **🔒 Security Note:** Keep all production credentials in Vercel Environment Variables or a trusted secret store. Never commit `.env.local`, bearer tokens, or API keys to Git.

---

## 🔄 Release Sync

Updating `aurlabs.online` for a new **Dear Diary** or **Cleora** release takes **one command**:

```bash
# Dear Diary (Android) -> public/dear-diary/release.json
pnpm run sync:dear-diary

# Cleora (Linux / Windows / macOS) -> public/cleora/release.json
pnpm run sync:cleora
```

**What [`scripts/sync-dear-diary-release.mjs`](scripts/sync-dear-diary-release.mjs) verifies automatically (zero Android SDK dependencies required):**
1. Fetches the latest release from `B-max12/dear_diary` and locates `dear-diary-*-android-universal.apk`.
2. Downloads the APK to a temp file and computes its exact **byte size** and **64-char SHA-256 checksum**.
3. Parses binary **`AndroidManifest.xml`** (`packageId`, `versionName`, `versionCode`, `minAndroidSdk`) and extracts the **APK Signature Scheme v2/v3** X.509 signing certificate SHA-256 in pure Node.js.
4. Validates every `AppUpdateService` rule and atomically updates [`public/dear-diary/release.json`](public/dear-diary/release.json) — keeping both the in-app updater and `/dear-diary` 100% in sync.

---

## 🧪 Testing & CI

Every pull request and push to `main` is verified by [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

```bash
# Type-check & lint
pnpm exec tsc --noEmit
pnpm lint

# Run all 6 verification suites
node tests/social-media-integration.mjs
node tests/security-and-features.mjs
node tests/editorial-columns-and-draft-service.mjs
node tests/discovery.mjs
node tests/dear-diary-release.mjs
node tests/cleora-release.mjs
node tests/seo-audit-fixes.mjs

# Verify production build
pnpm build
```

---

## 📚 Documentation

| Document | Contents |
| :--- | :--- |
| [**`docs/EDITORIAL_AUTOMATION_GUIDE.md`**](docs/EDITORIAL_AUTOMATION_GUIDE.md) | Provisioning, connecting, rotating, and revoking draft-only editorial automation tokens |
| [**`docs/DISCOVERY.md`**](docs/DISCOVERY.md) | Rules and verification criteria for `/discovery` open-source listings |
| [**`ARCHITECTURE.md`**](ARCHITECTURE.md) | File-by-file architecture reference |
| [**`DEPLOYMENT.md`**](DEPLOYMENT.md) | Hosting, environment, and production deployment notes |
| [**`ENV_AND_SECRETS.md`**](ENV_AND_SECRETS.md) | Secret handling and credential hygiene guidelines |

---

## 🌐 Connect with Aur Labs

<div align="center">

[![Website](https://img.shields.io/badge/Website-aurlabs.online-8D6613?style=flat-square&logo=googlechrome&logoColor=white)](https://aurlabs.online)
[![GitHub](https://img.shields.io/badge/GitHub-B--max12-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/B-max12)
[![YouTube](https://img.shields.io/badge/YouTube-@aurlabs-FF0000?style=flat-square&logo=youtube&logoColor=white)](https://www.youtube.com/@aurlabs)
[![Instagram](https://img.shields.io/badge/Instagram-@aur__labs-E4405F?style=flat-square&logo=instagram&logoColor=white)](https://www.instagram.com/aur_labs/)
[![TikTok](https://img.shields.io/badge/TikTok-@open.dot1-000000?style=flat-square&logo=tiktok&logoColor=white)](https://www.tiktok.com/@open.dot1)
[![Facebook](https://img.shields.io/badge/Facebook-Aur_Labs-1877F2?style=flat-square&logo=facebook&logoColor=white)](https://www.facebook.com/people/Aur-Labs/61596970122791/)
[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=flat-square&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y)

**Founded by Awab Ur Rehman** · **UI/UX Design by Nafisa** · **Contact:** [aur@aurlabs.online](mailto:aur@aurlabs.online)

*Built with care. Made for everyone.*

</div>
