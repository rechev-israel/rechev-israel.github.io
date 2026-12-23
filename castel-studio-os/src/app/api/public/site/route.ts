import { rateLimit } from "@/lib/rate-limit";
import { hydrateSecrets } from "@/server/secrets/store";
import { publicBusiness } from "@/server/services/online-booking";
import { publicSite } from "@/server/services/site";
import { clientIp } from "../booking/errors";
import { edgeCached, preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/** Owner-managed website content (gallery, banner, offers, academy facts). Public information only. */
export async function GET(req: Request) {
  if (!rateLimit(`site:${clientIp(req)}`, 60, 60_000).ok) return withCors(req, Response.json({ error: "rate_limited" }, { status: 429 }));
  const b = await publicBusiness();
  if (!b) return withCors(req, Response.json({ error: "unavailable" }, { status: 503 }));
  await hydrateSecrets();
  return edgeCached(withCors(req, Response.json(await publicSite(b.id), { headers: { "Cache-Control": "no-store" } })), 30, 600);
}
