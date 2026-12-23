import { rateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { audit } from "@/server/audit";
import { cancelFromPortal } from "@/server/services/customer-portal";
import { deletePhoto, joinWaitlist, leaveWaitlist, recordReferral, saveHaircutProfile, updatePhoto, uploadPhoto } from "@/server/services/experience";
import { PortalError, portalCustomer, portalIcs, portalOverview, portalReview, referralByPhone } from "@/server/services/my-castel";
import { getRequest, removeRequest, saveRequest } from "@/server/services/client-features";
import { revealSurprise } from "@/server/services/experience";
import { RecurringError, createSeriesFromToken, endSeries } from "@/server/services/recurring";
import { findByToken } from "@/server/services/online-booking";
import { ArrivalError, arrivalTap, rescheduleByCustomer, rescheduleSlots } from "@/server/services/arrival";
import { PlusError, cancelTransfer, requestEarlier, requestTransfer, saveFavorites } from "@/server/services/booking-plus";
import { ReviewError } from "@/server/services/reviews";
import { LoyaltyError, claimOffer, redeemShopItem, setBirthday } from "@/server/services/loyalty";
import { getExperience } from "@/server/services/experience";
import { levelFor } from "@/domain/experience";
import { PersonalError, addPreferredStyle, closeConsultationByCustomer, createConsultation, glance, goalAction, journey, rateHaircut, saveHair, saveReminder, setPhotoMeta, wrapped } from "@/server/services/personal";
import { CommunityError, setPhotoConsent, vote } from "@/server/services/community";
import { SupportError, closeSupportByCustomer, createSupport, markNotificationsSeen } from "@/server/services/support";
import { listFavorites, removeFavorite, setFavorites } from "@/server/services/site";
import { getMessagePrefs, saveMessagePrefs } from "@/server/services/message-prefs";
import { clientIp } from "../booking/errors";
import { preflight, withCors } from "../booking/cors";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

type Body = Record<string, unknown> & { device?: unknown; action?: unknown };

/** Special requests work with the device key (MY CASTEL) or with the booking's private link token. */
async function requestOwner(body: Body) {
  if (typeof body.token === "string" && body.token) {
    const a = await findByToken(body.token);
    if (!a?.customerId) throw new PortalError("unauthorized");
    return { customer: { id: a.customerId, businessId: a.businessId }, appointmentId: a.id };
  }
  const c = await portalCustomer(body.device);
  return { customer: { id: c.id, businessId: c.businessId }, appointmentId: body.appointmentId };
}
const json = (req: Request, data: unknown, status = 200) => withCors(req, Response.json(data, { status, headers: { "Cache-Control": "no-store" } }));

/**
 * MY CASTEL API. One endpoint, one device key per call (sent in the body, never in the URL).
 * Every action resolves the customer from that key on the server — the browser never chooses whose data it gets.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`portal:${ip}`, 90, 60_000).ok) return json(req, { error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => ({}))) as Body;
  const action = String(body.action ?? "");
  try {
    switch (action) {
      case "overview": return json(req, await portalOverview(body.device));
      case "ics": return withCors(req, new Response(await portalIcs(body.device, body.appointmentId), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } }));
      case "cancel": { const r = await cancelFromPortal(body.device, body.appointmentId); return json(req, r, r.ok ? 200 : 400); }
      case "review": { const r = await portalReview(body.device, body.appointmentId, body as never); return json(req, { ok: true, status: r.status }); }
      case "haircut.save": { const c = await portalCustomer(body.device); await saveHaircutProfile(c.businessId, c.id, (body.profile ?? {}) as Record<string, unknown>); return json(req, { ok: true }); }
      case "photo.upload": {
        if (!rateLimit(`portalup:${ip}`, 20, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const c = await portalCustomer(body.device);
        return json(req, { ok: true, id: (await uploadPhoto(c.businessId, c.id, body.dataUrl, body.note)).id });
      }
      case "photo.update": { const c = await portalCustomer(body.device); await updatePhoto(c.id, body.id, body as never); return json(req, { ok: true }); }
      case "photo.delete": { const c = await portalCustomer(body.device); await deletePhoto(c.id, body.id); return json(req, { ok: true }); }
      case "waitlist.join": { const c = await portalCustomer(body.device); const e = await joinWaitlist(c.businessId, c.id, body as never); await audit({ businessId: c.businessId, userId: null, action: "waitlist.joined", entityType: "WaitlistEntry", entityId: e.id }); return json(req, { ok: true }); }
      case "waitlist.leave": { const c = await portalCustomer(body.device); await leaveWaitlist(c.id, body.id); return json(req, { ok: true }); }
      case "request.get": { const o = await requestOwner(body); return json(req, { request: await getRequest(o.customer.id, o.appointmentId) }); }
      case "request.save": {
        if (!rateLimit(`portalreq:${ip}`, 20, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const o = await requestOwner(body); await saveRequest(o.customer, o.appointmentId, (body.request ?? {}) as Record<string, unknown>); return json(req, { ok: true });
      }
      case "request.remove": { const o = await requestOwner(body); await removeRequest(o.customer.id, o.appointmentId); return json(req, { ok: true }); }
      case "recurring.create": {
        if (!rateLimit(`portalrec:${ip}`, 10, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const s = await createSeriesFromToken(body.token, body.intervalWeeks); return json(req, { ok: true, id: s.id });
      }
      case "recurring.end": { const c = await portalCustomer(body.device); return json(req, { ok: true, ...(await endSeries({ customerId: c.id }, body.id)) }); }
      // Arrival + smart reschedule: device key (MY il.cutzz) or the booking's private link token
      case "arrival.on_the_way": return json(req, { ok: true, ...(await arrivalTap(body, "on_the_way")) });
      case "arrival.arrived": return json(req, { ok: true, ...(await arrivalTap(body, "arrived")) });
      case "reschedule.slots": return json(req, await rescheduleSlots(body, body.date));
      case "reschedule.move": {
        if (!rateLimit(`resched:${ip}`, 10, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        return json(req, await rescheduleByCustomer(body, body as never));
      }
      case "favorites.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, favorites: await saveFavorites(c, body.favorites) }); }
      case "earlier.request": { const c = await portalCustomer(body.device); await requestEarlier(c, body as never); return json(req, { ok: true }); }
      case "transfer.request": {
        if (!rateLimit(`transfer:${ip}`, 5, 30 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        return json(req, await requestTransfer(body, body as never));
      }
      case "transfer.cancel": return json(req, await cancelTransfer(body));
      case "glance": { const c = await portalCustomer(body.device); return json(req, await glance(c)); }
      case "hair.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, hair: await saveHair(c, body.hair) }); }
      case "hair.addStyle": { const c = await portalCustomer(body.device); return json(req, { ok: true, hair: await addPreferredStyle(c, body.style) }); }
      case "goal.add": case "goal.progress": case "goal.done": case "goal.delete": {
        const c = await portalCustomer(body.device); return json(req, { ok: true, goals: await goalAction(c, String(body.action).slice(5) as never, body as never) });
      }
      case "photo.meta": { const c = await portalCustomer(body.device); await setPhotoMeta(c, body.id, body as never); return json(req, { ok: true }); }
      case "rating.save": { const c = await portalCustomer(body.device); return json(req, await rateHaircut(c, body.appointmentId, body as never)); }
      case "journey": { const c = await portalCustomer(body.device); return json(req, await journey(c)); }
      case "wrapped": { const c = await portalCustomer(body.device); return json(req, await wrapped(c, body.period)); }
      case "reminder.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, reminder: await saveReminder(c, body.reminder) }); }
      case "consult.create": {
        if (!rateLimit(`consult:${ip}`, 5, 60 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const c = await portalCustomer(body.device); return json(req, { ok: true, ...(await createConsultation(c, body as never)) });
      }
      case "consult.close": { const c = await portalCustomer(body.device); await closeConsultationByCustomer(c, body.id); return json(req, { ok: true }); }
      case "looks.list": { const c = await portalCustomer(body.device); return json(req, { looks: await listFavorites(c) }); }
      case "looks.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, looks: await setFavorites(c, body.looks) }); }
      case "looks.remove": { const c = await portalCustomer(body.device); return json(req, { ok: true, looks: await removeFavorite(c, body.id) }); }
      case "prefs.get": { const c = await portalCustomer(body.device); return json(req, await getMessagePrefs(c)); }
      case "prefs.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, ...(await saveMessagePrefs(c, { prefs: body.prefs, marketing: body.marketing })) }); }
      case "birthday.save": { const c = await portalCustomer(body.device); return json(req, { ok: true, birthday: await setBirthday(c, body.birthday) }); }
      case "offer.claim": case "shop.redeem": {
        if (!rateLimit(`loyal:${ip}`, 20, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const c = await portalCustomer(body.device);
        const exp = await getExperience(c.businessId);
        if (body.action === "shop.redeem") { if (!exp.loyalty.pointsEnabled) return json(req, { error: "not_found" }, 404); return json(req, await redeemShopItem(c, body.itemId, body.nonce, exp.loyalty.rewardExpiryDays)); }
        const vip = exp.vip.enabled && (await (await import("@/lib/db")).db.vipMembership.findUnique({ where: { customerId: c.id }, select: { status: true } }))?.status === "ACTIVE";
        const { syncCustomerPrograms } = await import("@/server/services/experience");
        const { club } = await syncCustomerPrograms(c.businessId, c.id, exp);
        return json(req, await claimOffer(c, body.offerId, { vip, level: levelFor(club.visits, exp.loyalty)?.current?.key ?? null, visits: club.visits }, exp.loyalty.rewardExpiryDays));
      }
      case "surprise.reveal": { const c = await portalCustomer(body.device); return json(req, await revealSurprise(c.id, body.id)); }
      case "referral.phone": {
        if (!rateLimit(`portalrefph:${ip}`, 20, 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        return json(req, await referralByPhone(body.phone));
      }
      case "referral.claim": {
        // Right after booking with a friend's link: proven by the new booking's private token (no device needed).
        if (!rateLimit(`portalref:${ip}`, 10, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const a = typeof body.token === "string" ? await findByToken(body.token) : null;
        if (!a) return json(req, { error: "not_found" }, 404);
        return json(req, await recordReferral(body.code, a));
      }
      case "photo.consent": { const c = await portalCustomer(body.device); return json(req, { ok: true, ...(await setPhotoConsent(c, body.id, body.consent)) }); }
      case "support.create": {
        if (!rateLimit(`support:${ip}`, 6, 60 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const c = await portalCustomer(body.device); return json(req, { ok: true, ...(await createSupport(c, body as never)) });
      }
      case "support.close": { const c = await portalCustomer(body.device); await closeSupportByCustomer(c, body.id); return json(req, { ok: true }); }
      case "notif.seen": { const c = await portalCustomer(body.device); return json(req, { ok: true, at: await markNotificationsSeen(c) }); }
      case "poll.vote": {
        if (!rateLimit(`vote:${ip}`, 30, 10 * 60_000).ok) return json(req, { error: "rate_limited" }, 429);
        const c = await portalCustomer(body.device); return json(req, { ok: true, poll: await vote(c.businessId, body.pollId, body.optionId, { customerId: c.id }) });
      }
      default: return json(req, { error: "unknown_action" }, 400);
    }
  } catch (e) {
    if (e instanceof CommunityError || e instanceof SupportError) return json(req, { error: e.message }, e.message === "not_found" ? 404 : 400);
    if (e instanceof PlusError) return json(req, { error: e.message }, e.message === "unauthorized" ? 401 : e.message === "not_found" ? 404 : 400);
    if (e instanceof LoyaltyError) return json(req, { error: e.message }, e.message === "not_found" ? 404 : 400);
    if (e instanceof PersonalError) return json(req, { error: e.message }, e.message === "not_found" ? 404 : 400);
    if (e instanceof ArrivalError) return json(req, { error: e.message }, e.message === "unauthorized" ? 401 : e.message === "not_found" ? 404 : 400);
    if (e instanceof RecurringError) return json(req, { error: e.message }, e.message === "not_found" ? 404 : 400);
    if (e instanceof PortalError || e instanceof ReviewError) return json(req, { error: e.message }, e.message === "unauthorized" ? 401 : 404);
    if (e instanceof Error && ["invalid", "too_big", "limit", "not_found", "photo", "too_late", "empty"].includes(e.message)) return json(req, { error: e.message }, 400);
    logger.error("portal.failed", { action, err: String(e) });
    return json(req, { error: "server" }, 500);
  }
}
