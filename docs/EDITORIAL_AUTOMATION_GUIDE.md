# Editorial Draft Automation — Setup & Recovery Guide

This guide explains how to connect an approved scheduler, connector, or server-side job to the Aur Labs editorial draft API without granting admin or publish privileges.

> **Important:** Do not reuse browser cookies, the 30-minute human admin unlock token, or team admin tokens for automation. Keep production service secrets in a trusted secret store (Vercel Environment Variables, GitHub Actions Secrets, 1Password, or Vault) — never commit them to source, logs, or chat.

---

## 1. Provisioning a Draft-Only Service Identity (Owner Only)

You have two supported options:

### Option A — Studio-Managed Service Key (Recommended for rotation/revocation)
1. Sign in to `/admin` as the **Owner**.
2. Open **Team access → Editorial draft automation**.
3. Enter a service name (for example, `Daily Editorial Scheduler`) and an optional expiry (e.g., `90` days), then click **Create draft-only service key**.
4. Copy the one-time bearer token (`aur_draft_…`) directly into your scheduler's trusted secret store.

### Option B — Secret-Store Environment Variable
Set `AUR_DRAFT_SERVICE_SECRET` (at least 32 random characters) in your hosting secret store (e.g. Vercel Environment Variables). Optional:
- `AUR_DRAFT_SERVICE_NAME` — display label in Admin Studio.
- `AUR_DRAFT_SERVICE_EXPIRES_AT` — ISO-8601 UTC expiry timestamp (e.g. `2027-03-01T00:00:00Z`).

Even when configured via environment variable, the owner can revoke the active secret from `/admin → Team access` at any time.

---

## 2. Connecting a Scheduler or Approved Connector

### Create (or idempotently retry) a Draft
- **Endpoint:** `POST https://aurlabs.online/api/editorial/drafts`
- **Headers:**
  - `Authorization: Bearer <AUR_DRAFT_SERVICE_TOKEN>`
  - `Content-Type: application/json`
  - `Idempotency-Key` *(optional)*: defaults automatically to `<YYYY-MM-DD in Asia/Karachi>:<kind>` (e.g. `2026-12-05:columns`).

```json
{
  "kind": "columns",
  "slug": "why-local-first-software-endures",
  "title": "Why Local-First Software Endures",
  "summary": "A look at why tools that work offline respect users' time and autonomy.",
  "body": "First paragraph of the column.\n\n## Why it matters\n\nSecond paragraph.",
  "tag": "Opinion",
  "author": "Aur Labs Editorial",
  "date": "2026-12-05",
  "cover": "https://aurlabs.online/assets/aur-sculpture.png",
  "coverAlt": "Minimalist sculpture representing Aur Labs software",
  "coverCredit": "Aur Labs Studio",
  "seoTitle": "Why Local-First Software Endures | Opinion",
  "seoDescription": "Why offline-capable tools protect user autonomy and last longer.",
  "references": [
    { "label": "Aur Labs", "url": "https://aurlabs.online/" }
  ]
}
```

- **First call:** returns `201 Created` with `{ ok: true, id, slug, kind, status: "draft", deduplicated: false, idempotencyKey, draft }`.
- **Same-day retry (Asia/Karachi):** returns `200 OK` with `{ ok: true, id, status: "draft", deduplicated: true, idempotencyKey, draft }` — no duplicate draft is created.

### Read Back & Update Only Your Own Unpublished Drafts
- `GET /api/editorial/drafts?kind=columns` — lists drafts owned by this service identity only.
- `GET /api/editorial/drafts/<id>` — fetches a single draft owned by this service identity.
- `PATCH /api/editorial/drafts/<id>` — updates an unpublished draft owned by this service identity.

### Server-Side Guardrails (Always Enforced)
- `published: true` → **`403` (`publish_forbidden`)**
- Non-editorial `kind` (`products`, `team`, `settings`) → **`403` (`kind_forbidden`)**
- Editing a published article → **`403` (`published_immutable`)**
- Reading/updating another account's draft → **`403` (`cross_account_forbidden`)**
- `DELETE /api/editorial/drafts/<id>` → **`403` (`delete_forbidden`)**
- Calling `/api/admin` with a draft service token → **`401` / `403`**

---

## 3. Human Review & Publish Workflow

1. A human owner or team admin opens `/admin` → **Journal**, **Research**, or **Columns**.
2. Automation drafts appear as **Draft** with an **Automation draft** banner showing the service ID and idempotency key.
3. Click **Preview** to inspect copy, Opinion badge (for Columns), cover image, alt text, and references.
4. Toggle **Published on the website** and click **Save & publish**.
5. On first publish, the server records UTC `publishedAt` (preserved across future edits) and immediately revalidates `/sitemap.xml`, `/feed.xml`, `/feed.json`, and the public article page — no redeploy required.

---

## 4. Recovery & Key Rotation Runbook

- **Job retried or timed out:** Re-run safely with the same `kind` and Asia/Karachi date (or `Idempotency-Key`). The API returns the existing `id` with `deduplicated: true`.
- **Scheduled key rotation:** In `/admin → Team access`, click **Rotate** on the service identity, copy the new token into your secret store, and re-run a read check (`GET /api/editorial/drafts`). The old token stops working immediately (`401 auth_invalid`).
- **Suspected leak / incident:** In `/admin → Team access`, click **Revoke** immediately. All requests using that token immediately receive `401 auth_revoked`, and every action is recorded in `audit_log`.
- **Existing automation:** Existing ChatGPT automations and schedules are untouched by this setup.

---

## 5. Analytics Note
Existing hosting and app inspection shows no third-party client-side analytics trackers are installed (only first-party server-side download counters in `/api/admin/downloads`), consistent with the site's privacy notice. No tracking scripts were added.
