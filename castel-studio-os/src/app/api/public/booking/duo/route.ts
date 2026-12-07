import { rateLimit } from "@/lib/rate-limit";
import { publicBusiness } from "@/server/services/online-booking";
import { PlusError, createDuoBooking, duoDays, duoSlots } from "@/server/services/booking-plus";
import { bookingErrorResponse, clientIp } from "../errors";
import { preflight, withCors } from "../cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;
const json = (req: Request, data: unknown, status = 200) => withCors(req, Response.json(data, { status, headers: { "Cache-Control": "no-store" } }));

/** Duo booking: GET ?a=&b= → days; &date= → start times where one barber is free for both in a row. */
export async function GET(req: Request) {
  if (!rateLimit(`duo:${clientIp(req)}`, 40, 60_000).ok) return json(req, { error: "rate_limited" }, 429);
  const u = new URL(req.url), a = u.searchParams.get("a"), b = u.searchParams.get("b"), date = u.searchParams.get("date");
  const biz = await publicBusiness();
  if (!biz) return json(req, { error: "disabled" }, 503);
  try {
    if (date) { const r = await duoSlots(biz.id, { a, b, date }); return json(req, { ...r, slots: r.slots.map(({ staffIds: _s, ...x }) => x) }); }
    return json(req, { days: await duoDays(biz.id, { a, b }) });
  } catch (e) { return withCors(req, bookingErrorResponse(e)); }
}

/** Both appointments in one transaction — both or neither. */
export async function POST(req: Request) {
  if (!rateLimit(`duob:${clientIp(req)}`, 4, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.website) return json(req, { ok: true });
  if (body.terms !== true) return json(req, { error: "validation" }, 422);
  const biz = await publicBusiness();
  if (!biz) return json(req, { error: "disabled" }, 503);
  try {
    return json(req, { ok: true, ...(await createDuoBooking(biz.id, body as never)) }, 201);
  } catch (e) {
    if (e instanceof PlusError) return json(req, { error: e.message }, 400);
    return withCors(req, bookingErrorResponse(e));
  }
}
