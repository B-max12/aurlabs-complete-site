import { defaultContent, type Article, type EditorialKind } from "@/lib/content";
import { authenticateDraftService, isEditorialKind } from "@/lib/draft-service";
import { audit, clientIp, database, json, parseBody, rateLimit } from "@/lib/server";
import { editorialDraftUpdateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function authErrorResponse(reason: "missing" | "invalid" | "revoked" | "expired") {
  const messages = {
    missing: "Missing draft service bearer token.",
    invalid: "Invalid draft service credentials.",
    revoked: "Draft service credentials have been revoked.",
    expired: "Draft service credentials have expired.",
  };
  return json({ error: messages[reason], code: `auth_${reason}` }, 401);
}

export async function GET(req: Request, context: RouteContext) {
  try {
    const auth = await authenticateDraftService(req);
    if (!auth.ok) return authErrorResponse(auth.reason);

    const { id } = await context.params;
    if (!/^[a-z0-9-]{1,100}$/.test(id)) {
      return json({ error: "Invalid draft ID.", code: "invalid_id" }, 400);
    }

    const row = await database()
      .prepare("SELECT id, kind, data, published, deleted, updated_at FROM content WHERE id = ?")
      .bind(id)
      .first<{ id: string; kind: string; data: string; published: number; deleted: number; updated_at?: number }>();

    if (!row || row.deleted === 1) {
      return json({ error: "Draft not found.", code: "not_found" }, 404);
    }
    if (!isEditorialKind(row.kind)) {
      return json({ error: "Draft service is restricted to editorial types (journal, research, columns).", code: "kind_forbidden" }, 403);
    }

    const parsed = JSON.parse(row.data) as Article;
    if (parsed.draftOwner !== auth.service.id) {
      return json({ error: "You can only read drafts owned by this service identity.", code: "cross_account_forbidden" }, 403);
    }

    return json({
      ok: true,
      id: row.id,
      kind: row.kind,
      status: row.published ? "published" : "draft",
      idempotencyKey: parsed.idempotencyKey,
      updatedAt: row.updated_at ? Number(row.updated_at) : undefined,
      draft: { ...parsed, published: !!row.published },
    });
  } catch {
    return json({ error: "Unable to read draft right now." }, 503);
  }
}

async function handleUpdate(req: Request, context: RouteContext) {
  try {
    const auth = await authenticateDraftService(req);
    if (!auth.ok) return authErrorResponse(auth.reason);

    const ip = clientIp(req);
    if (!(await rateLimit(`draft-svc-write:${auth.service.id}:${ip}`, 60, 300_000))) {
      return json({ error: "Too many draft requests. Please wait a few minutes." }, 429);
    }

    const { id } = await context.params;
    if (!/^[a-z0-9-]{1,100}$/.test(id)) {
      return json({ error: "Invalid draft ID.", code: "invalid_id" }, 400);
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

    if (raw.published === true || raw.published === 1 || raw.published === "true") {
      await audit(auth.service.id, "draft.publish_blocked", id);
      return json(
        {
          error: "Draft service cannot publish content. A human editor must review and publish drafts.",
          code: "publish_forbidden",
        },
        403
      );
    }

    if (raw.kind !== undefined && !isEditorialKind(raw.kind)) {
      return json(
        {
          error: "Draft service is restricted to editorial types (journal, research, columns).",
          code: "kind_forbidden",
        },
        403
      );
    }

    const row = await database()
      .prepare("SELECT id, kind, data, published, deleted FROM content WHERE id = ?")
      .bind(id)
      .first<{ id: string; kind: string; data: string; published: number; deleted: number }>();

    if (!row || row.deleted === 1) {
      return json({ error: "Draft not found.", code: "not_found" }, 404);
    }
    if (!isEditorialKind(row.kind)) {
      return json({ error: "Draft service is restricted to editorial types (journal, research, columns).", code: "kind_forbidden" }, 403);
    }
    if (raw.kind !== undefined && raw.kind !== row.kind) {
      return json({ error: "Cannot change the editorial type of an existing draft.", code: "kind_mismatch" }, 403);
    }
    if (row.published === 1) {
      await audit(auth.service.id, "draft.published_write_blocked", `${row.kind}:${id}`);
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

    const prev = JSON.parse(row.data) as Article;
    if (prev.draftOwner !== auth.service.id) {
      await audit(auth.service.id, "draft.cross_account_blocked", `${row.kind}:${id}`);
      return json(
        {
          error: "You can only update unpublished drafts owned by this service identity.",
          code: "cross_account_forbidden",
        },
        403
      );
    }

    const parsedPatch = editorialDraftUpdateSchema.safeParse(raw);
    if (!parsedPatch.success) {
      return json(
        {
          error: parsedPatch.error.issues.map((i) => i.path.join(".") + ": " + i.message).join(" · "),
          code: "validation_error",
        },
        400
      );
    }

    const patch = parsedPatch.data;
    const kind = row.kind as EditorialKind;
    const nextSlug = patch.slug ?? prev.slug;

    if (nextSlug !== prev.slug) {
      const kindRows = await database()
        .prepare("SELECT id, data FROM content WHERE kind = ? AND deleted = 0")
        .bind(kind)
        .all<{ id: string; data: string }>();
      const taken = new Set<string>(defaultContent[kind].filter((x) => x.id !== id).map((x) => x.slug));
      for (const r of kindRows.results) {
        if (r.id === id) continue;
        try {
          const p = JSON.parse(r.data) as Partial<Article>;
          if (p.slug) taken.add(p.slug);
        } catch {
          /* ignore */
        }
      }
      if (taken.has(nextSlug)) {
        return json({ error: "That URL slug is already in use.", code: "slug_conflict" }, 409);
      }
    }

    const updated: Article = {
      ...prev,
      ...patch,
      id,
      slug: nextSlug,
      draftOwner: auth.service.id,
      idempotencyKey: prev.idempotencyKey,
      published: false,
    };
    delete updated.publishedAt;

    await database()
      .prepare("UPDATE content SET data = ?, published = 0, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(updated), Date.now(), id)
      .run();

    await audit(auth.service.id, "draft.update", `${kind}:${id}`);
    return json({
      ok: true,
      id,
      slug: updated.slug,
      kind,
      status: "draft",
      idempotencyKey: updated.idempotencyKey,
      draft: updated,
    });
  } catch (error) {
    console.error("Draft service PATCH failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "Unable to update draft right now." }, 500);
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  return handleUpdate(req, context);
}

export async function PUT(req: Request, context: RouteContext) {
  return handleUpdate(req, context);
}

export async function DELETE(req: Request, context: RouteContext) {
  const auth = await authenticateDraftService(req);
  if (!auth.ok) return authErrorResponse(auth.reason);
  const { id } = await context.params;
  await audit(auth.service.id, "draft.delete_blocked", id);
  return json(
    {
      error: "Draft service does not have delete privileges.",
      code: "delete_forbidden",
    },
    403
  );
}
