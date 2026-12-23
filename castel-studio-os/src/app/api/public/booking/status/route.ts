import { rateLimit } from "@/lib/rate-limit";
import { publicBusiness } from "@/server/services/online-booking";
import { getExperience } from "@/server/services/experience";
import { businessStatus, lastMinuteSlots, nearestSlot, popularServiceId, weeklyHours } from "@/server/services/arrival";
import { arrivalInfo } from "@/server/services/my-castel";
import { clientIp } from "../errors";
import { edgeCached, preflight, withCors } from "../cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * Live status for the website homepage — all computed from real data (Asia/Jerusalem):
 * open / closed / vacation / opening soon, the nearest genuinely free appointment, times freed by recent
 * cancellations (still free right now) and the owner's arrival text.
 */
export async function GET(req: Request) {
  if (!rateLimit(`bkst:${clientIp(req)}`, 30, 60_000).ok) return withCors(req, Response.json({ error: "rate_limited" }, { status: 429 }));
  const b = await publicBusiness();
  if (!b) return withCors(req, Response.json({ business: null, nearest: null, lastMinute: [] }));
  const now = new Date();
  const [business, nearest, lastMinute, exp, popular, hours] = await Promise.all([
    businessStatus(b.id, now).catch(() => null),
    nearestSlot(b.id, now).catch(() => null),
    lastMinuteSlots(b.id, now).catch(() => []),
    getExperience(b.id),
    // "פנוי היום" strip: the nearest free time for the service people actually book most (a haircut, not a 10-min trim)
    popularServiceId(b.id, now).then((id) => (id ? nearestSlot(b.id, now, id) : null)).catch(() => null),
    weeklyHours(b.id).catch(() => []),
  ]);
  return edgeCached(withCors(req, Response.json({ business, nearest, lastMinute, popular, hours, arrival: arrivalInfo(exp.arrival) }, { headers: { "Cache-Control": "public, max-age=30" } })), 20, 300);
}
