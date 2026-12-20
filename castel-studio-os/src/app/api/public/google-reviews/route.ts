import { rateLimit } from "@/lib/rate-limit";
import { googleReviews } from "@/server/services/google-reviews";
import { clientIp } from "../booking/errors";
import { edgeCached, preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/** The business's public Google rating and latest reviews (from Google, shown with attribution). */
export async function GET(req: Request) {
  if (!rateLimit(`grv:${clientIp(req)}`, 60, 60_000).ok) return withCors(req, Response.json({ error: "rate_limited" }, { status: 429 }));
  const data = await googleReviews();
  const res = withCors(req, Response.json(data, { headers: { "Cache-Control": "no-store" } }));
  return data.enabled ? edgeCached(res, 21600, 86400) : edgeCached(res, 300, 600);
}
