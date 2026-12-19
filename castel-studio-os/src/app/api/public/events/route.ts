import { rateLimit } from "@/lib/rate-limit";
import { publicBusiness } from "@/server/services/online-booking";
import { IntelError, recordSiteEvent } from "@/server/services/intelligence";
import { clientIp } from "../booking/errors";
import { preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * Anonymous website analytics: only an allow-listed event name and the page path are counted per day.
 * No cookies, no IP stored, no personal data. Sent with navigator.sendBeacon (text/plain JSON).
 */
export async function POST(req: Request) {
  if (!rateLimit(`ev:${clientIp(req)}`, 120, 60_000).ok) return withCors(req, new Response(null, { status: 204 }));
  let body: { n?: unknown; p?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch { /* ignore */ }
  const b = await publicBusiness();
  if (b) await recordSiteEvent(b.id, body.n, body.p).catch((e) => { if (!(e instanceof IntelError)) throw e; });
  return withCors(req, new Response(null, { status: 204 }));
}
