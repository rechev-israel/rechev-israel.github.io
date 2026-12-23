import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { zonedParts } from "@/lib/dates";
import { canCustomerCancel } from "@/domain/booking";
import { arrivalWindow } from "@/domain/experience";
import { audit } from "@/server/audit";
import { notifyAppointmentEvent } from "@/server/notify/owner";
import { getExperience } from "./experience";
import { availableDays, bookableDates, bookableStaff, findByToken, getBookingSettings, getSlots, OCCUPYING, parseDay, staffDays } from "./online-booking";
import { customerByDevice } from "./customer-portal";
import { parseFavorites } from "./booking-plus";

/**
 * Smart booking & arrival (customer side). Everything here is computed from real data:
 * opening hours + special dates + closures, actual free slots, the customer's own history and the customer's own taps.
 * Nothing is estimated or invented (no fake availability, no fake queue).
 */
export class ArrivalError extends Error {}
const pad = (n: number) => String(n).padStart(2, "0");
const hm = (t: number) => { const p = zonedParts(new Date(t)); return `${pad(p.hour)}:${pad(p.minute)}`; };
const dayKey = (t: number) => { const p = zonedParts(new Date(t)); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
const isRetry = (e: unknown) => { const c = (e as { code?: string }).code; return c === "P2034" || /could not serialize|deadlock/i.test(String(e)); };

// ───────── Live business status (Asia/Jerusalem) ─────────

export type BusinessStatus = { status: "open" | "closed" | "vacation" | "opening_soon"; until: { date: string; time: string } | null; nextOpen: { date: string; time: string } | null };

/** Shop opening windows for one day = the union of the bookable barbers' windows (special dates first, then weekly hours). */
async function shopWindows(businessId: string, date: string, staffIds: string[]) {
  const days = await staffDays(businessId, date, staffIds);
  return days.flatMap((d) => d.windows).sort((a, b) => a.start - b.start);
}

export async function businessStatus(businessId: string, now = new Date()): Promise<BusinessStatus> {
  const t = now.getTime();
  const staff = await bookableStaff(businessId);
  const ids = staff.map((s) => s.id);
  // A shop-wide closure (time off for everyone) that covers now and lasts most of a day or more = vacation.
  const closure = await db.timeOff.findFirst({ where: { businessId, staffId: null, startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { endsAt: "desc" } });
  const vacation = closure && closure.endsAt.getTime() - closure.startsAt.getTime() >= 20 * 3600_000 ? closure : null;
  const blocked = await db.timeOff.findMany({ where: { businessId, staffId: null, endsAt: { gt: now }, startsAt: { lt: new Date(t + 15 * 86400_000) } }, select: { startsAt: true, endsAt: true } });
  const isBlocked = (x: number) => blocked.some((b) => b.startsAt.getTime() <= x && b.endsAt.getTime() > x);

  let nextOpen: BusinessStatus["nextOpen"] = null, openUntil: number | null = null;
  if (ids.length) {
    for (let i = 0; i < 15 && !nextOpen; i++) {
      const date = dayKey(t + i * 86400_000);
      for (const w of await shopWindows(businessId, date, ids)) {
        if (w.end <= t) continue;
        if (w.start <= t && !isBlocked(t)) { openUntil = Math.max(openUntil ?? 0, w.end); continue; }
        // first future moment inside a window that isn't covered by a closure
        let s = Math.max(w.start, t);
        const cover = blocked.filter((b) => b.startsAt.getTime() <= s && b.endsAt.getTime() > s);
        if (cover.length) s = Math.max(...cover.map((b) => b.endsAt.getTime()));
        if (s < w.end && s > t) { nextOpen = { date: dayKey(s), time: hm(s) }; break; }
      }
    }
  }
  if (openUntil && !vacation) return { status: "open", until: { date: dayKey(openUntil), time: hm(openUntil) }, nextOpen: null };
  if (vacation) return { status: "vacation", until: { date: dayKey(vacation.endsAt.getTime()), time: hm(vacation.endsAt.getTime()) }, nextOpen };
  if (nextOpen && nextOpen.date === dayKey(t)) {
    const [h, m] = nextOpen.time.split(":").map(Number), p = zonedParts(now);
    if ((h * 60 + m) - (p.hour * 60 + p.minute) <= 60) return { status: "opening_soon", until: null, nextOpen };
  }
  return { status: "closed", until: null, nextOpen };
}

// ───────── Nearest real free slot + last-minute openings ─────────

async function defaultService(businessId: string) {
  return db.service.findFirst({ where: { businessId, isActive: true, bookableOnline: true, premiumOnly: false }, orderBy: [{ sortOrder: "asc" }, { price: "asc" }] });
}

/** The regular service customers book most (last 90 days); falls back to the first regular service. */
export async function popularServiceId(businessId: string, now = new Date()) {
  const rows = await db.appointment.groupBy({
    by: ["serviceId"],
    where: { businessId, serviceId: { not: null }, startsAt: { gte: new Date(now.getTime() - 90 * 86400_000) }, status: { in: ["SCHEDULED", "CONFIRMED", "COMPLETED"] } },
    _count: { serviceId: true }, orderBy: { _count: { serviceId: "desc" } }, take: 8,
  });
  for (const r of rows) {
    if (!r.serviceId) continue;
    const s = await db.service.findFirst({ where: { id: r.serviceId, businessId, isActive: true, bookableOnline: true, premiumOnly: false }, select: { id: true, externalRef: true } });
    if (s && s.externalRef !== "auto:model") return s.id;
  }
  return (await defaultService(businessId))?.id ?? null;
}

/** The nearest genuinely free appointment (first regular service, any barber). */
export async function nearestSlot(businessId: string, now = new Date(), serviceId?: string) {
  const s = await getBookingSettings(businessId);
  if (!s.enabled) return null;
  const service = serviceId ? await db.service.findFirst({ where: { id: serviceId, businessId, isActive: true, bookableOnline: true } }) : await defaultService(businessId);
  if (!service) return null;
  const days = await availableDays(businessId, { serviceId: service.id, staffId: "any", withSlots: true }, now).catch(() => []);
  for (const d of days) {
    const first = (d as { slots?: { start: number; label: string }[] }).slots?.[0];
    if (first) return { date: d.date, time: first.label, start: first.start, serviceId: service.id, service: { he: service.nameHe, en: service.nameEn }, durationMin: service.durationMin };
  }
  return null;
}

/**
 * Times that opened up because a booking was cancelled (cancelled in the last 48 h, starting in the next 3 days) and
 * are STILL free right now. Booked through the normal flow — no automatic discount.
 */
export async function lastMinuteSlots(businessId: string, now = new Date()) {
  const s = await getBookingSettings(businessId);
  if (!s.enabled) return [];
  const t = now.getTime();
  const freed = await db.appointment.findMany({
    where: { businessId, status: "CANCELLED", cancelledAt: { gte: new Date(t - 48 * 3600_000) }, startsAt: { gt: new Date(t + s.minNoticeMin * 60_000), lt: new Date(t + 3 * 86400_000) } },
    select: { startsAt: true, serviceId: true }, orderBy: { startsAt: "asc" }, take: 20,
  });
  if (!freed.length) return [];
  const service = await defaultService(businessId);
  if (!service) return [];
  const out: { date: string; time: string; start: number; serviceId: string }[] = [];
  const cache = new Map<string, number[]>();
  for (const f of freed) {
    const date = dayKey(f.startsAt.getTime());
    if (!cache.has(date)) cache.set(date, (await getSlots(businessId, { serviceId: service.id, staffId: "any", date }, now).catch(() => ({ slots: [] as { start: number }[] }))).slots.map((x) => x.start));
    const st = f.startsAt.getTime();
    if (cache.get(date)!.includes(st) && !out.some((o) => o.start === st)) out.push({ date, time: hm(st), start: st, serviceId: service.id });
  }
  return out.slice(0, 6);
}

// ───────── Smart booking (from the customer's own history) ─────────

/**
 * Recommend a real free time from the customer's completed visits: favourite service, usual weekday and time of day,
 * and usual gap between visits. Needs at least 2 completed visits; otherwise null (normal booking).
 */
export async function recommendation(businessId: string, customerId: string, now = new Date()) {
  const visits = await db.appointment.findMany({ where: { customerId, businessId, status: "COMPLETED" }, orderBy: { startsAt: "asc" }, select: { startsAt: true, serviceId: true, staffId: true }, take: 50 });
  if (!visits.length) return null; // after the first visit already: "your next cut in ~3 weeks"
  const mode = <T,>(xs: T[]) => { const m = new Map<T, number>(); xs.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const serviceIds = visits.map((v) => v.serviceId).filter((x): x is string => Boolean(x));
  const favs = parseFavorites((await db.customer.findUnique({ where: { id: customerId }, select: { favorites: true } }))?.favorites);
  const fav = favs.serviceId ?? mode(serviceIds);
  const service = fav ? await db.service.findFirst({ where: { id: fav, businessId, isActive: true, bookableOnline: true, premiumOnly: false } }) : null;
  if (!service) return null;
  const weekday = mode(visits.map((v) => { const p = zonedParts(v.startsAt); return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); }))!;
  const minutes = visits.map((v) => { const p = zonedParts(v.startsAt); return p.hour * 60 + p.minute; });
  const prefMin = minutes.sort((a, b) => a - b)[Math.floor(minutes.length / 2)];
  const gaps = visits.slice(1).map((v, i) => (v.startsAt.getTime() - visits[i].startsAt.getTime()) / 86400_000).filter((g) => g >= 5 && g <= 120);
  const gap = gaps.length ? Math.round(gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]) : 21;
  const upcoming = await db.appointment.count({ where: { customerId, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: now } } });
  if (upcoming) return null; // already booked — nothing to recommend
  const target = dayKey(Math.max(now.getTime(), visits[visits.length - 1].startsAt.getTime() + gap * 86400_000));
  const days = await availableDays(businessId, { serviceId: service.id, staffId: "any", withSlots: true }, now).catch(() => []);
  const candidates = days.filter((d) => d.date >= target && (d as { slots?: unknown[] }).slots?.length) as { date: string; slots: { start: number; label: string }[] }[];
  if (!candidates.length) return null;
  // Same barber as usual, when he still takes online bookings and is free then.
  const usual = mode(visits.map((v) => v.staffId).filter((x): x is string => Boolean(x)));
  const staffId = usual && (await bookableStaff(businessId)).some((x) => x.id === usual) ? usual : null;
  const wd = (date: string) => { const d = parseDay(date)!; return d.weekday; };
  // saved favourite days / time range win over habits
  const okDay = (date: string) => (favs.days.length ? favs.days.includes(wd(date)) : wd(date) === weekday);
  const inRange = (t: number) => { if (favs.fromMin == null && favs.toMin == null) return true; const p = zonedParts(new Date(t)), m = p.hour * 60 + p.minute; return m >= (favs.fromMin ?? 0) && m < (favs.toMin ?? 1440); };
  const mine = staffId ? candidates.map((d) => ({ ...d, slots: d.slots.filter((x) => ((x as { staff?: string[] }).staff ?? []).includes(staffId)) })).filter((d) => d.slots.length) : [];
  const base = mine.length ? mine : candidates;
  const ranged = base.map((d) => ({ ...d, slots: d.slots.filter((x) => inRange(x.start)) })).filter((d) => d.slots.length);
  const pool = ranged.length ? ranged : base;
  const day = pool.slice(0, 10).find((d) => okDay(d.date)) ?? pool[0];
  const target2 = favs.fromMin != null || favs.toMin != null ? ((favs.fromMin ?? Math.max(0, (favs.toMin ?? 0) - 240)) + (favs.toMin ?? Math.min(1440, (favs.fromMin ?? 0) + 240))) / 2 : prefMin;
  const best = day.slots.map((x) => { const p = zonedParts(new Date(x.start)); return { x, diff: Math.abs(p.hour * 60 + p.minute - target2) }; }).sort((a, b) => a.diff - b.diff)[0].x;
  return { serviceId: service.id, service: { he: service.nameHe, en: service.nameEn }, date: day.date, time: best.label, start: best.start, gapDays: gap, staffId: mine.length ? staffId : null, sameWeekday: wd(day.date) === weekday };
}

// ───────── Who is asking: device key (MY il.cutzz) or the booking's private link ─────────

async function ownAppointment(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }) {
  if (typeof auth.token === "string" && auth.token) {
    const a = await findByToken(auth.token);
    if (!a) throw new ArrivalError("not_found");
    return a;
  }
  const c = await customerByDevice(auth.device);
  if (!c) throw new ArrivalError("unauthorized");
  if (typeof auth.appointmentId !== "string") throw new ArrivalError("not_found");
  const a = await db.appointment.findFirst({ where: { id: auth.appointmentId, customerId: c.id }, include: { service: true } });
  if (!a) throw new ArrivalError("not_found");
  return a;
}

// ───────── "אני בדרך" / "הגעתי למספרה" (one tap each, no location tracking) ─────────

export async function arrivalTap(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }, kind: "on_the_way" | "arrived", now = new Date()) {
  const a = await ownAppointment(auth);
  const exp = await getExperience(a.businessId);
  if (!exp.arrival.buttons) throw new ArrivalError("disabled");
  const w = arrivalWindow(a, now.getTime());
  if (kind === "on_the_way" ? !w.onTheWay : !w.checkIn) throw new ArrivalError("too_early");
  const field = kind === "on_the_way" ? "onTheWayAt" : "arrivedAt";
  // Set once (conditional update) → exactly one notification even on double taps.
  const r = await db.appointment.updateMany({ where: { id: a.id, [field]: null }, data: { [field]: now } });
  if (r.count) {
    await audit({ businessId: a.businessId, userId: null, action: kind === "on_the_way" ? "appointment.customer_on_way" : "appointment.customer_arrived", entityType: "Appointment", entityId: a.id });
    await notifyAppointmentEvent(kind === "on_the_way" ? "customer_on_way" : "customer_arrived", a.id);
  }
  const fresh = await db.appointment.findUniqueOrThrow({ where: { id: a.id }, select: { onTheWayAt: true, arrivedAt: true } });
  return { onTheWay: Boolean(fresh.onTheWayAt), arrived: Boolean(fresh.arrivedAt) };
}

/** Public arrival state for an appointment the caller owns (shown on the appointment card). */
export function arrivalState(a: { status: string; startsAt: Date; endsAt: Date; onTheWayAt: Date | null; arrivedAt: Date | null }, buttons: boolean, now = Date.now()) {
  const w = arrivalWindow(a, now);
  return { canOnTheWay: buttons && w.onTheWay && !a.onTheWayAt && !a.arrivedAt, canCheckIn: buttons && w.checkIn && !a.arrivedAt, onTheWay: Boolean(a.onTheWayAt), arrived: Boolean(a.arrivedAt) };
}

// ───────── Smart reschedule (move, never cancel + rebook) ─────────

/**
 * Move the customer's own appointment to another free time of the same service. The new time is validated first
 * (inside a SERIALIZABLE transaction); only then does the appointment move, so it is never lost. Same appointment row:
 * history, service, price, special request and links stay. Uses the cancellation notice as the change policy.
 */
export async function rescheduleByCustomer(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }, input: { date?: unknown; start?: unknown }, now = new Date()) {
  const a = await ownAppointment(auth);
  if (a.status !== "SCHEDULED" && a.status !== "CONFIRMED") throw new ArrivalError("not_active");
  if (!a.serviceId) throw new ArrivalError("not_active");
  const settings = await getBookingSettings(a.businessId);
  if (!canCustomerCancel(a.startsAt.getTime(), now.getTime(), settings.cancelNoticeMin)) throw new ArrivalError("too_late");
  const date = typeof input.date === "string" ? input.date : "", start = Number(input.start);
  if (!bookableDates(settings.maxDaysAhead, now).includes(date)) throw new ArrivalError("slot_taken");
  const { slots } = await getSlots(a.businessId, { serviceId: a.serviceId, staffId: "any", date }, now, { excludeAppointmentId: a.id }).catch(() => ({ slots: [] as { start: number; staffIds: string[] }[] }));
  const slot = slots.find((s) => s.start === start);
  if (!slot) throw new ArrivalError("slot_taken");
  if (start === a.startsAt.getTime()) return { ok: true, date, time: hm(start) };
  const dur = a.endsAt.getTime() - a.startsAt.getTime();
  const startsAt = new Date(start), endsAt = new Date(start + dur);
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await db.$transaction(async (tx) => {
        const single = (await tx.user.count({ where: { businessId: a.businessId, isActive: true, acceptsBookings: true } })) <= 1;
        const prefer = a.staffId && slot.staffIds.includes(a.staffId) ? [a.staffId, ...slot.staffIds.filter((x) => x !== a.staffId)] : slot.staffIds;
        let staffId: string | null = null;
        for (const sid of prefer) {
          const clash = await tx.appointment.findFirst({ where: { businessId: a.businessId, id: { not: a.id }, status: { in: [...OCCUPYING] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, OR: [{ staffId: sid }, ...(single ? [{ staffId: null }] : [])] }, select: { id: true } });
          if (!clash) { staffId = sid; break; }
        }
        if (!staffId) throw new ArrivalError("slot_taken");
        await tx.appointment.update({ where: { id: a.id }, data: { startsAt, endsAt, staffId, onTheWayAt: null, arrivedAt: null, liveStatus: null, liveDelayMin: null } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15_000 });
      break;
    } catch (e) {
      if (e instanceof ArrivalError) throw e;
      if (isRetry(e) && attempt < 5) { await new Promise((r) => setTimeout(r, 20 + Math.random() * 80 * (attempt + 1))); continue; }
      throw e;
    }
  }
  // an "earlier appointment" request for this appointment is now fulfilled
  await db.waitlistEntry.updateMany({ where: { appointmentId: a.id, status: { in: ["ACTIVE", "NOTIFIED"] } }, data: { status: "BOOKED" } });
  await audit({ businessId: a.businessId, userId: null, action: "appointment.rescheduled_by_customer", entityType: "Appointment", entityId: a.id, metadata: { from: a.startsAt.toISOString(), to: startsAt.toISOString() } });
  await notifyAppointmentEvent("booking_rescheduled", a.id, { dedupeSuffix: String(start), previousStartsAt: a.startsAt });
  return { ok: true, date, time: hm(start) };
}

/** Free times for moving an appointment (its own current time does not block the new one). */
export async function rescheduleSlots(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }, date: unknown, now = new Date()) {
  const a = await ownAppointment(auth);
  if (!a.serviceId || (a.status !== "SCHEDULED" && a.status !== "CONFIRMED")) throw new ArrivalError("not_active");
  const settings = await getBookingSettings(a.businessId);
  const dates = bookableDates(settings.maxDaysAhead, now);
  if (typeof date !== "string" || !dates.includes(date)) {
    // no date → which days have room
    const days = await availableDays(a.businessId, { serviceId: a.serviceId, staffId: "any" }, now).catch(() => []);
    return { days: days.filter((d) => d.free > 0).map((d) => d.date).slice(0, 21), canChange: canCustomerCancel(a.startsAt.getTime(), now.getTime(), settings.cancelNoticeMin) };
  }
  const { slots } = await getSlots(a.businessId, { serviceId: a.serviceId, staffId: "any", date }, now, { excludeAppointmentId: a.id }).catch(() => ({ slots: [] as { start: number }[] }));
  return { slots: slots.filter((s) => s.start !== a.startsAt.getTime()).map((s) => ({ start: s.start, label: hm(s.start) })) };
}

/** Regular weekly opening hours exactly as the owner set them (0 = Sunday). Shop hours first; if none are set, the bookable barbers' hours. */
export async function weeklyHours(businessId: string): Promise<{ day: number; windows: string[] }[]> {
  const rules = await db.availabilityRule.findMany({
    where: { isActive: true, kind: "regular", branch: { businessId, isActive: true }, OR: [{ staffId: null }, { staff: { isActive: true, acceptsBookings: true } }] },
    select: { staffId: true, weekday: true, startTime: true, endTime: true },
  });
  const shop = rules.filter((r) => !r.staffId), use = shop.length ? shop : rules;
  return Array.from({ length: 7 }, (_, day) => {
    const merged: [string, string][] = [];
    for (const r of use.filter((x) => x.weekday === day).sort((a, b) => a.startTime.localeCompare(b.startTime))) {
      const last = merged[merged.length - 1];
      if (last && r.startTime <= last[1]) last[1] = r.endTime > last[1] ? r.endTime : last[1];
      else merged.push([r.startTime, r.endTime]);
    }
    return { day, windows: merged.map(([a, b]) => `${a}-${b}`) };
  });
}
