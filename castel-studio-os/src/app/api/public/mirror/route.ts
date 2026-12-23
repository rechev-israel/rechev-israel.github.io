import { after } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { hydrateSecrets } from "@/server/secrets/store";
import { publicBusiness } from "@/server/services/online-booking";
import { MirrorError, deleteMirror, mirrorStatus, startMirror } from "@/server/services/mirror";
import { clientIp } from "../booking/errors";
import { preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = preflight;
const STATUS: Record<string, number> = { unauthorized: 401, unavailable: 503, consent: 422, style: 422, bad_image: 422, too_large: 413, visitor_limit: 429, shop_limit: 429, not_found: 404 };

/** AI Mirror: { action: start | status | delete }. The private key travels in the body, never in the URL. */
export async function POST(req: Request) {
  const json = (d: unknown, status = 200) => withCors(req, Response.json(d, { status, headers: { "Cache-Control": "no-store" } }));
  const ip = clientIp(req);
  if (!rateLimit(`mirror:${ip}`, 90, 60_000).ok) return json({ error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const b = await publicBusiness();
  if (!b) return json({ error: "unavailable" }, 503);
  try {
    if (body.action === "status") return json(await mirrorStatus(b.id, body));
    if (body.action === "delete") return json({ ok: true, deleted: await deleteMirror(b.id, body) });
    if (body.action !== "start") return json({ error: "bad_request" }, 400);
    if (!rateLimit(`mirrorstart:${ip}`, 8, 60 * 60_000).ok) return json({ error: "visitor_limit" }, 429);
    await hydrateSecrets();
    const { id, run } = await startMirror(b.id, body);
    after(run);
    return json({ ok: true, id }, 202);
  } catch (e) {
    if (e instanceof MirrorError) return json({ error: e.message }, STATUS[e.message] ?? 400);
    logger.error("mirror.error", { err: String(e).slice(0, 300) });
    return json({ error: "server" }, 500);
  }
}
