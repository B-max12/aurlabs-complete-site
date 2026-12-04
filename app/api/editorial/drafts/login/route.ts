import { audit, clientIp, json, parseBody, rateLimit, sameOrigin } from "@/lib/server";
import { authenticateDraftService } from "@/lib/draft-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return json({ error: "This action must come from the website." }, 403);
  }
  try {
    if (!(await rateLimit("draft-login:" + clientIp(req), 12, 900000))) {
      return json({ error: "Too many sign-in attempts. Please wait 15 minutes." }, 429);
    }

    let body: Record<string, unknown>;
    try {
      body = (await parseBody(req, 8000)) as Record<string, unknown>;
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "Invalid JSON request." }, 400);
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (name.length < 2 || name.length > 80 || token.length < 32 || token.length > 200) {
      return json({ error: "Enter the editor/service name and draft token." }, 400);
    }

    const checkReq = new Request(req.url, {
      headers: { authorization: `Bearer ${token}` },
    });
    const auth = await authenticateDraftService(checkReq);
    if (!auth.ok) {
      await audit("anonymous", "draft.login.failed", name.slice(0, 60));
      const msg =
        auth.reason === "revoked"
          ? "This draft editor token has been revoked."
          : auth.reason === "expired"
            ? "This draft editor token has expired."
            : "The editor name or draft token doesn’t match.";
      return json({ error: msg, code: "auth_" + auth.reason }, 401);
    }

    if (auth.service.name.trim().toLowerCase() !== name.toLowerCase()) {
      await audit("anonymous", "draft.login.failed", name.slice(0, 60));
      return json({ error: "The editor name or draft token doesn’t match." }, 401);
    }

    await audit(auth.service.id, "draft.login", auth.service.name);
    return json({
      ok: true,
      role: "draft_editor",
      serviceId: auth.service.id,
      name: auth.service.name,
      expiresAt: auth.service.expiresAt,
    });
  } catch {
    return json({ error: "Draft editor sign-in is temporarily unavailable." }, 503);
  }
}
