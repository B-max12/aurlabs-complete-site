import { EDITORIAL_KINDS, type Article, type EditorialKind } from "./content";
import { constantTime, database, sha } from "./server";

export type ServiceMeta = {
  status: "active" | "revoked";
  expiresAt: number | null;
  rotatedAt: number;
  keyPrefix: string;
  revokedAt?: number;
};

export type DraftServiceIdentity = {
  id: string;
  name: string;
  source: "db" | "env";
  expiresAt: number | null;
};

export type DraftServiceRecord = {
  id: string;
  name: string;
  source: "db" | "env";
  status: "active" | "revoked" | "expired";
  keyPrefix: string;
  expiresAt: number | null;
  rotatedAt: number;
  createdAt: number;
};

export type DraftServiceAuthResult =
  | { ok: true; service: DraftServiceIdentity }
  | { ok: false; reason: "missing" | "invalid" | "revoked" | "expired" };

export function isEditorialKind(kind: unknown): kind is EditorialKind {
  return typeof kind === "string" && (EDITORIAL_KINDS as readonly string[]).includes(kind);
}

/** Formats a Date as YYYY-MM-DD in Asia/Karachi (PKT, UTC+5). */
export function karachiDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value || "1970";
  const m = parts.find((p) => p.type === "month")?.value || "01";
  const d = parts.find((p) => p.type === "day")?.value || "01";
  return `${y}-${m}-${d}`;
}

/**
 * Computes a deterministic idempotency key per Asia/Karachi date and editorial type.
 * Retries with the same date + editorial type (or same explicit key) resolve to the
 * same draft instead of creating duplicates.
 */
export function resolveEditorialIdempotencyKey(
  kind: EditorialKind,
  explicitKey?: string | null,
  now: Date = new Date()
): string {
  const raw = (explicitKey || "").trim();
  if (!raw) {
    return `${karachiDateString(now)}:${kind}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return `${raw}:${kind}`;
  }
  if (raw.startsWith(`${kind}:`) || raw.endsWith(`:${kind}`)) {
    return raw;
  }
  return `${kind}:${raw}`;
}

/**
 * Authoritatively computes publishedAt in UTC:
 * - Preserves existing publishedAt on edit (never overwrites).
 * - Sets UTC ISO timestamp when an article first transitions to published.
 * - Never invents publication hours for older already-published articles lacking publishedAt.
 * - Never sets publishedAt on drafts.
 */
export function resolveArticlePublishedAt(params: {
  existingRow: { published: number } | null;
  prevData: Partial<Article> | null;
  nextPublished: boolean;
  nowIso?: string;
}): string | undefined {
  const { existingRow, prevData, nextPublished, nowIso = new Date().toISOString() } = params;
  if (prevData?.publishedAt && typeof prevData.publishedAt === "string") {
    return prevData.publishedAt;
  }
  if (!nextPublished) {
    return undefined;
  }
  const wasAlreadyPublished = existingRow?.published === 1;
  if (wasAlreadyPublished) {
    return undefined;
  }
  return nowIso;
}

function parseServiceMeta(raw: string, fallbackCreatedAt = 0): ServiceMeta {
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceMeta>;
    return {
      status: parsed.status === "revoked" ? "revoked" : "active",
      expiresAt: typeof parsed.expiresAt === "number" && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : null,
      rotatedAt: typeof parsed.rotatedAt === "number" ? parsed.rotatedAt : fallbackCreatedAt,
      keyPrefix: typeof parsed.keyPrefix === "string" ? parsed.keyPrefix : "aur_draft_…",
      ...(typeof parsed.revokedAt === "number" ? { revokedAt: parsed.revokedAt } : {}),
    };
  } catch {
    return { status: "revoked", expiresAt: null, rotatedAt: fallbackCreatedAt, keyPrefix: "aur_draft_…" };
  }
}

function generateDraftToken(): { token: string; keyPrefix: string } {
  const token =
    "aur_draft_" +
    crypto.randomUUID().replace(/-/g, "") +
    crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  return { token, keyPrefix: token.slice(0, 16) + "…" };
}

function extractBearerToken(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const alt = req.headers.get("x-aur-service-token") || "";
  return alt.trim();
}

function parseEnvExpiresAt(): number | null {
  const raw = (process.env.AUR_DRAFT_SERVICE_EXPIRES_AT || "").trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Authenticates a dedicated draft-only service identity.
 * Never accepts human admin unlock tokens or browser cookies.
 */
export async function authenticateDraftService(req: Request): Promise<DraftServiceAuthResult> {
  const token = extractBearerToken(req);
  if (!token) return { ok: false, reason: "missing" };
  if (token.length < 24 || token.length > 256) return { ok: false, reason: "invalid" };

  const tokenHash = await sha(token);
  const now = Date.now();

  const rows = await database()
    .prepare("SELECT id, user_id, username, password_hash, salt, created_at FROM administrators WHERE id LIKE 'service:%'")
    .all<{ id: string; user_id: string; username: string; password_hash: string; salt: string; created_at: number }>();

  let envRevocationRow: { password_hash: string; salt: string; created_at: number } | null = null;
  for (const row of rows.results) {
    if (row.id === "service:env") {
      envRevocationRow = row;
      continue;
    }
    if (row.password_hash && constantTime(row.password_hash, tokenHash)) {
      const meta = parseServiceMeta(row.salt, row.created_at);
      if (meta.status === "revoked") return { ok: false, reason: "revoked" };
      if (meta.expiresAt !== null && meta.expiresAt <= now) return { ok: false, reason: "expired" };
      return {
        ok: true,
        service: { id: row.user_id, name: row.username, source: "db", expiresAt: meta.expiresAt },
      };
    }
  }

  // Optional trusted secret store token configured via environment variable.
  const envSecret = (process.env.AUR_DRAFT_SERVICE_SECRET || "").trim();
  if (envSecret.length >= 32) {
    const envHash = await sha(envSecret);
    if (constantTime(envHash, tokenHash)) {
      if (envRevocationRow) {
        const meta = parseServiceMeta(envRevocationRow.salt, envRevocationRow.created_at);
        if (meta.status === "revoked" && constantTime(envRevocationRow.password_hash, tokenHash)) {
          return { ok: false, reason: "revoked" };
        }
      }
      const envExpiresAt = parseEnvExpiresAt();
      if (envExpiresAt !== null && envExpiresAt <= now) {
        return { ok: false, reason: "expired" };
      }
      return {
        ok: true,
        service: {
          id: "service:env",
          name: (process.env.AUR_DRAFT_SERVICE_NAME || "Secret-Store Draft Service").trim(),
          source: "env",
          expiresAt: envExpiresAt,
        },
      };
    }
  }

  return { ok: false, reason: "invalid" };
}

export async function listDraftServices(): Promise<DraftServiceRecord[]> {
  const now = Date.now();
  const rows = await database()
    .prepare("SELECT id, username, password_hash, salt, created_at FROM administrators WHERE id LIKE 'service:%' ORDER BY created_at DESC")
    .all<{ id: string; username: string; password_hash: string; salt: string; created_at: number }>();

  const out: DraftServiceRecord[] = [];
  let envRow: { password_hash: string; salt: string; created_at: number } | null = null;

  for (const row of rows.results) {
    if (row.id === "service:env") {
      envRow = row;
      continue;
    }
    const meta = parseServiceMeta(row.salt, row.created_at);
    const status =
      meta.status === "revoked"
        ? "revoked"
        : meta.expiresAt !== null && meta.expiresAt <= now
          ? "expired"
          : "active";
    out.push({
      id: row.id,
      name: row.username,
      source: "db",
      status,
      keyPrefix: meta.keyPrefix,
      expiresAt: meta.expiresAt,
      rotatedAt: meta.rotatedAt,
      createdAt: row.created_at,
    });
  }

  const envSecret = (process.env.AUR_DRAFT_SERVICE_SECRET || "").trim();
  if (envSecret.length >= 32) {
    const envHash = await sha(envSecret);
    const envExpiresAt = parseEnvExpiresAt();
    let status: "active" | "revoked" | "expired" =
      envExpiresAt !== null && envExpiresAt <= now ? "expired" : "active";
    if (envRow) {
      const meta = parseServiceMeta(envRow.salt, envRow.created_at);
      if (meta.status === "revoked" && constantTime(envRow.password_hash, envHash)) {
        status = "revoked";
      }
    }
    out.unshift({
      id: "service:env",
      name: (process.env.AUR_DRAFT_SERVICE_NAME || "Secret-Store Draft Service").trim(),
      source: "env",
      status,
      keyPrefix: "env:AUR_DRAFT_…",
      expiresAt: envExpiresAt,
      rotatedAt: envRow?.created_at || 0,
      createdAt: envRow?.created_at || 0,
    });
  }

  return out;
}

export async function createDraftService(params: { name: string; expiresInDays?: number | null }) {
  const now = Date.now();
  const id = "service:" + crypto.randomUUID();
  const { token, keyPrefix } = generateDraftToken();
  const tokenHash = await sha(token);
  const expiresAt =
    params.expiresInDays && params.expiresInDays > 0
      ? now + Math.round(params.expiresInDays * 86400 * 1000)
      : null;
  const meta: ServiceMeta = {
    status: "active",
    expiresAt,
    rotatedAt: now,
    keyPrefix,
  };
  await database()
    .prepare("INSERT INTO administrators (id, user_id, username, password_hash, salt, created_at) VALUES (?,?,?,?,?,?)")
    .bind(id, id, params.name, tokenHash, JSON.stringify(meta), now)
    .run();
  return { id, name: params.name, token, keyPrefix, expiresAt, rotatedAt: now };
}

export async function rotateDraftService(params: { id: string; expiresInDays?: number | null }) {
  const existing = await database()
    .prepare("SELECT id, username, salt, created_at FROM administrators WHERE id = ? AND id LIKE 'service:%'")
    .bind(params.id)
    .first<{ id: string; username: string; salt: string; created_at: number }>();
  if (!existing || existing.id === "service:env") {
    return null;
  }
  const now = Date.now();
  const { token, keyPrefix } = generateDraftToken();
  const tokenHash = await sha(token);
  const prevMeta = parseServiceMeta(existing.salt, existing.created_at);
  const expiresAt =
    params.expiresInDays === undefined
      ? prevMeta.expiresAt
      : params.expiresInDays && params.expiresInDays > 0
        ? now + Math.round(params.expiresInDays * 86400 * 1000)
        : null;
  const meta: ServiceMeta = {
    status: "active",
    expiresAt,
    rotatedAt: now,
    keyPrefix,
  };
  await database()
    .prepare("UPDATE administrators SET password_hash = ?, salt = ? WHERE id = ?")
    .bind(tokenHash, JSON.stringify(meta), existing.id)
    .run();
  return { id: existing.id, name: existing.username, token, keyPrefix, expiresAt, rotatedAt: now };
}

export async function revokeDraftService(id: string): Promise<{ ok: boolean; name?: string }> {
  const now = Date.now();
  if (id === "service:env") {
    const envSecret = (process.env.AUR_DRAFT_SERVICE_SECRET || "").trim();
    if (envSecret.length < 32) return { ok: false };
    const envHash = await sha(envSecret);
    const meta: ServiceMeta = {
      status: "revoked",
      expiresAt: parseEnvExpiresAt(),
      rotatedAt: now,
      revokedAt: now,
      keyPrefix: "env:AUR_DRAFT_…",
    };
    const name = (process.env.AUR_DRAFT_SERVICE_NAME || "Secret-Store Draft Service").trim();
    await database()
      .prepare(
        "INSERT INTO administrators (id, user_id, username, password_hash, salt, created_at) VALUES ('service:env','service:env',?,?,?,?) ON CONFLICT(id) DO UPDATE SET password_hash=excluded.password_hash, salt=excluded.salt"
      )
      .bind(name, envHash, JSON.stringify(meta), now)
      .run();
    return { ok: true, name };
  }

  const existing = await database()
    .prepare("SELECT id, username, salt, created_at FROM administrators WHERE id = ? AND id LIKE 'service:%'")
    .bind(id)
    .first<{ id: string; username: string; salt: string; created_at: number }>();
  if (!existing) return { ok: false };

  const prevMeta = parseServiceMeta(existing.salt, existing.created_at);
  const meta: ServiceMeta = {
    ...prevMeta,
    status: "revoked",
    revokedAt: now,
  };
  await database()
    .prepare("UPDATE administrators SET salt = ? WHERE id = ?")
    .bind(JSON.stringify(meta), existing.id)
    .run();
  return { ok: true, name: existing.username };
}
