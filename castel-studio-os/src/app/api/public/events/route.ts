import { rateLimit } from "@/lib/rate-limit";
import { publicBusiness } from "@/server/services/online-booking";
import { IntelError, recordSiteEvent, recordVisitorEvent } from "@/server/services/intelligence";
import { clientIp } from "../booking/errors";
import { preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * Anonymous website analytics: only an allow-listed event name and the page path are counted per day.
 * No IP stored, no personal data. Sent with navigator.sendBeacon (text/plain JSON).
 * `v` is present only when the visitor accepted the site's own cookie; it is stored as a one-way hash.
 */
export async function POST(req: Request) {
  if (!rateLimit(`ev:${clientIp(req)}`, 120, 60_000).ok) return withCors(req, new Response(null, { status: 204 }));
  let body: { n?: unknown; p?: unknown; v?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch { /* ignore */ }
  const b = await publicBusiness();
  const quiet = (e: unknown) => { if (!(e instanceof IntelError)) throw e; };
  if (b) {
    await recordSiteEvent(b.id, body.n, body.p).catch(quiet);
    if (body.v !== undefined) await recordVisitorEvent(b.id, body.v, body.n).catch(quiet);
  }
  return withCors(req, new Response(null, { status: 204 }));
}
