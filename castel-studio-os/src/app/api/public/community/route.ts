import { rateLimit } from "@/lib/rate-limit";
import { publicBusiness } from "@/server/services/online-booking";
import { CommunityError, publicFeed, reportPost, vote } from "@/server/services/community";
import { clientIp } from "../booking/errors";
import { edgeCached, preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const empty = { stories: [], community: [], lookOfWeek: null, polls: [] };

/** Published stories, community posts, look of the week and open polls. Public information only — no customer details. */
export async function GET(req: Request) {
  if (!rateLimit(`comm:${clientIp(req)}`, 60, 60_000).ok) return withCors(req, Response.json({ error: "rate_limited" }, { status: 429 }));
  const b = await publicBusiness();
  return edgeCached(withCors(req, Response.json(b ? await publicFeed(b.id) : empty, { headers: { "Cache-Control": "public, max-age=30" } })), 30, 3600);
}

/** Anonymous vote (one per browser per poll) or report a post. */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`commpost:${ip}`, 20, 10 * 60_000).ok) return withCors(req, Response.json({ error: "rate_limited" }, { status: 429 }));
  const body = (await req.json().catch(() => ({}))) as { action?: unknown; pollId?: unknown; optionId?: unknown; clientId?: unknown; postId?: unknown; reason?: unknown; website?: unknown };
  if (body.website) return withCors(req, Response.json({ ok: true })); // honeypot
  const b = await publicBusiness();
  if (!b) return withCors(req, Response.json({ error: "not_found" }, { status: 404 }));
  try {
    const clientId = typeof body.clientId === "string" ? body.clientId : "";
    if (body.action === "vote") return withCors(req, Response.json({ ok: true, poll: await vote(b.id, body.pollId, body.optionId, { clientId }) }));
    if (body.action === "report") return withCors(req, Response.json(await reportPost(b.id, body.postId, clientId || `ip:${ip}`, body.reason)));
    return withCors(req, Response.json({ error: "unknown_action" }, { status: 400 }));
  } catch (e) {
    if (e instanceof CommunityError) return withCors(req, Response.json({ error: e.message }, { status: e.message === "not_found" ? 404 : 400 }));
    throw e;
  }
}
