import { defaultContent, type Article, type EditorialKind } from "@/lib/content";
import {
  authenticateDraftService,
  isEditorialKind,
  karachiDateString,
  resolveEditorialIdempotencyKey,
} from "@/lib/draft-service";
import { audit, clientIp, database, json, parseBody, rateLimit } from "@/lib/server";
import { editorialDraftCreateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authErrorResponse(reason: "missing" | "invalid" | "revoked" | "expired") {
  const messages = {
    missing: "Missing draft service bearer token.",
    invalid: "Invalid draft service credentials.",
    revoked: "Draft service credentials have been revoked.",
    expired: "Draft service credentials have expired.",
  };
  return json({ error: messages[reason], code: `auth_${reason}` }, 401);
}

function defaultTagFor(kind: EditorialKind): string {
  if (kind === "research") return "Research direction";
  if (kind === "columns") return "Opinion";
  return "From the lab";
}

function makeDraftId(kind: EditorialKind, karachiDate: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `draft-${kind}-${karachiDate}-${suffix}`;
}

export async function GET(req: Request) {
  try {
    const auth = await authenticateDraftService(req);
    if (!auth.ok) return authErrorResponse(auth.reason);

    const ip = clientIp(req);
    if (!(await rateLimit(`draft-svc-read:${auth.service.id}:${ip}`, 120, 60_000))) {
      return json({ error: "Rate limit exceeded. Try again shortly." }, 429);
    }

    const url = new URL(req.url);
    const kindParam = url.searchParams.get("kind");
    if (kindParam && !isEditorialKind(kindParam)) {
      return json({ error: "Draft service is restricted to editorial types (journal, research, columns)." }, 403);
    }
    const dateParam = url.searchParams.get("date");
    const keyParam = url.searchParams.get("idempotencyKey");

    const rows = await database()
      .prepare("SELECT id, kind, data, published, deleted, updated_at FROM content WHERE deleted = 0 AND kind IN ('journal','research','columns') ORDER BY updated_at DESC")
      .all<{ id: string; kind: EditorialKind; data: string; published: number; deleted: number; updated_at?: number }>();

    const drafts: Array<{
      id: string;
      kind: EditorialKind;
      status: "draft" | "published";
      idempotencyKey?: string;
      updatedAt?: number;
      draft: Article;
    }> = [];

    for (const row of rows.results) {
      if (kindParam && row.kind !== kindParam) continue;
      let parsed: Article;
      try {
        parsed = JSON.parse(row.data) as Article;
      } catch {
        continue;
      }
      if (parsed.draftOwner !== auth.service.id) continue;
      if (dateParam && parsed.date !== dateParam) continue;
      if (keyParam && parsed.idempotencyKey !== keyParam) continue;

      drafts.push({
        id: row.id,
        kind: row.kind,
        status: row.published ? "published" : "draft",
        idempotencyKey: parsed.idempotencyKey,
        updatedAt: row.updated_at ? Number(row.updated_at) : undefined,
        draft: { ...parsed, published: !!row.published },
      });
    }

    return json({ ok: true, serviceId: auth.service.id, count: drafts.length, drafts });
  } catch {
    return json({ error: "Unable to list drafts right now." }, 503);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateDraftService(req);
    if (!auth.ok) return authErrorResponse(auth.reason);

    const ip = clientIp(req);
    if (
      !(await rateLimit(`draft-svc-write:${auth.service.id}`, 60, 300_000)) ||
      !(await rateLimit(`draft-svc-ip:${ip}`, 120, 300_000))
    ) {
      return json({ error: "Too many draft requests. Please wait a few minutes." }, 429);
    }

    let raw: Record<string, unknown>;
    try {
      raw = (await parseBody(req, 300_000)) as Record<string, unknown>;
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "Invalid JSON body." }, 400);
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return json({ error: "Send a JSON object payload." }, 400);
    }

    // Explicitly block any attempt to publish via the draft-only service.
    if (raw.published === true || raw.published === 1 || raw.published === "true") {
      await audit(auth.service.id, "draft.publish_blocked", String(raw.slug || raw.id || "unknown"));
      return json(
        {
          error: "Draft service cannot publish content. A human editor must review and publish drafts.",
          code: "publish_forbidden",
        },
        403
      );
    }

    // Explicitly block non-editorial content types.
    if (!isEditorialKind(raw.kind)) {
      await audit(auth.service.id, "draft.kind_blocked", String(raw.kind || "missing"));
      return json(
        {
          error: "Draft service is restricted to editorial types (journal, research, columns).",
          code: "kind_forbidden",
        },
        403
      );
    }

    const parsedInput = editorialDraftCreateSchema.safeParse(raw);
    if (!parsedInput.success) {
      return json(
        {
          error: parsedInput.error.issues.map((i) => i.path.join(".") + ": " + i.message).join(" · "),
          code: "validation_error",
        },
        400
      );
    }

    const input = parsedInput.data;
    const kind = input.kind;
    const karachiDate = karachiDateString();
    const headerKey = (req.headers.get("idempotency-key") || "").trim();
    if (headerKey && !/^[a-zA-Z0-9:._-]{4,120}$/.test(headerKey)) {
      return json({ error: "Invalid Idempotency-Key header format.", code: "invalid_idempotency_key" }, 400);
    }
    const idempotencyKey = resolveEditorialIdempotencyKey(kind, headerKey || input.idempotencyKey);

    // Inspect existing rows of this kind for idempotency match & slug collision.
    const kindRows = await database()
      .prepare("SELECT id, kind, data, published, deleted, updated_at FROM content WHERE kind = ? AND deleted = 0")
      .bind(kind)
      .all<{ id: string; kind: EditorialKind; data: string; published: number; deleted: number; updated_at?: number }>();

    for (const row of kindRows.results) {
      let existing: Article;
      try {
        existing = JSON.parse(row.data) as Article;
      } catch {
        continue;
      }
      if (existing.idempotencyKey === idempotencyKey) {
        if (existing.draftOwner !== auth.service.id) {
          await audit(auth.service.id, "draft.cross_account_blocked", `${kind}:${row.id}`);
          return json(
            {
              error: "This idempotency key belongs to another account.",
              code: "cross_account_forbidden",
            },
            403
          );
        }
        if (row.published === 1) {
          return json(
            {
              error: "The draft for this date and editorial type has already been published and cannot be modified by the draft service.",
              code: "already_published",
              id: row.id,
              slug: existing.slug,
              kind,
              status: "published",
              idempotencyKey,
            },
            403
          );
        }
        return json(
          {
            ok: true,
            id: row.id,
            slug: existing.slug,
            kind,
            status: "draft",
            deduplicated: true,
            idempotencyKey,
            draft: { ...existing, published: false },
          },
          200
        );
      }
    }

    // If caller supplied an explicit ID, verify it doesn't collide with another kind, published record, or another owner.
    const id = input.id || makeDraftId(kind, karachiDate);
    const existingById = await database()
      .prepare("SELECT id, kind, data, published, deleted FROM content WHERE id = ?")
      .bind(id)
      .first<{ id: string; kind: string; data: string; published: number; deleted: number }>();

    if (existingById && existingById.deleted === 0) {
      if (existingById.kind !== kind) {
        return json({ error: "This ID belongs to another content type.", code: "kind_mismatch" }, 403);
      }
      if (existingById.published === 1) {
        await audit(auth.service.id, "draft.published_write_blocked", `${kind}:${id}`);
        return json(
          {
            error: "Published articles cannot be modified by the draft service.",
            code: "published_immutable",
            id,
            status: "published",
          },
          403
        );
      }
      let existingParsed: Partial<Article> = {};
      try {
        existingParsed = JSON.parse(existingById.data) as Partial<Article>;
      } catch {
        /* ignore */
      }
      if (existingParsed.draftOwner !== auth.service.id) {
        await audit(auth.service.id, "draft.cross_account_blocked", `${kind}:${id}`);
        return json(
          {
            error: "You can only update unpublished drafts owned by this service identity.",
            code: "cross_account_forbidden",
          },
          403
        );
      }
    }

    // Prevent slug collision with existing records (including defaultContent seeds) of this kind.
    const takenSlugs = new Set<string>(
      defaultContent[kind].filter((x) => x.id !== id).map((x) => x.slug)
    );
    for (const row of kindRows.results) {
      if (row.id === id) continue;
      try {
        const parsed = JSON.parse(row.data) as Partial<Article>;
        if (parsed.slug) takenSlugs.add(parsed.slug);
      } catch {
        /* ignore */
      }
    }
    if (takenSlugs.has(input.slug)) {
      return json({ error: "That URL slug is already in use.", code: "slug_conflict" }, 409);
    }

    const now = Date.now();
    const article: Article = {
      id,
      slug: input.slug,
      title: input.title,
      summary: input.summary,
      body: input.body,
      tag: input.tag || defaultTagFor(kind),
      author: input.author || "Aur Labs",
      date: input.date || karachiDate,
      cover: input.cover || "",
      coverAlt: input.coverAlt || "",
      coverCredit: input.coverCredit || "",
      seoTitle: input.seoTitle || "",
      seoDescription: input.seoDescription || "",
      video: input.video || "",
      references: input.references || [],
      draftOwner: auth.service.id,
      idempotencyKey,
      published: false,
    };

    await database()
      .prepare(
        "INSERT INTO content (id, kind, data, published, deleted, updated_at) VALUES (?, ?, ?, 0, 0, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, published=0, deleted=0, updated_at=excluded.updated_at"
      )
      .bind(id, kind, JSON.stringify(article), now)
      .run();

    await audit(auth.service.id, "draft.create", `${kind}:${id}`);
    return json(
      {
        ok: true,
        id,
        slug: article.slug,
        kind,
        status: "draft",
        deduplicated: false,
        idempotencyKey,
        draft: article,
      },
      201
    );
  } catch (error) {
    console.error("Draft service POST failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "Unable to save draft right now." }, 500);
  }
}
