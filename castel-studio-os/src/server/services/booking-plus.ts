import { normalizeChannel } from "@/lib/channels";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { zonedParts } from "@/lib/dates";
import { normalizeIsraeliPhone } from "@/domain/crm";
import { computeSlots } from "@/domain/booking";
import { audit } from "@/server/audit";
import { notifyAppointmentEvent } from "@/server/notify/owner";
import { sendPush } from "@/server/notify/push";
import { getExperience } from "./experience";
import { customerByDevice, ensureDevice } from "./customer-portal";
import { BookingError, bookableDates, bookableStaff, findByToken, getBookingSettings, hashManageToken, OCCUPYING, staffDays } from "./online-booking";

/**
 * Smart booking extras (customer side): VIP early access, favourites, "earlier appointment" requests, duo booking
 * and appointment transfer. Everything goes through the same availability engine and SERIALIZABLE transactions as a
 * normal booking — nothing here can double-book or confirm anything on the customer's behalf.
 */
export class PlusError extends Error {}
const pad = (n: number) => String(n).padStart(2, "0");
const hm = (t: number) => { const p = zonedParts(new Date(t)); return `${pad(p.hour)}:${pad(p.minute)}`; };
const isRetry = (e: unknown) => { const c = (e as { code?: string }).code; return c === "P2034" || /could not serialize|deadlock/i.test(String(e)); };
const ACTIVE = ["SCHEDULED", "CONFIRMED"] as const;

// ───────── VIP early access ─────────

/** Extra booking days for an active VIP member recognised by their device key (owner setting; 0 = off). */
export async function vipExtraDays(businessId: string, deviceToken: unknown) {
  if (typeof deviceToken !== "string" || !deviceToken) return 0;
  const exp = await getExperience(businessId);
  if (!exp.vip.enabled || !exp.vip.earlyAccessDays) return 0;
  const c = await customerByDevice(deviceToken);
  if (!c || c.businessId !== businessId) return 0;
  const vip = await db.vipMembership.findUnique({ where: { customerId: c.id } });
  return vip?.status === "ACTIVE" ? exp.vip.earlyAccessDays : 0;
}

// ───────── Favourites ─────────

export type Favorites = { serviceId: string | null; staffId: string | null; days: number[]; fromMin: number | null; toMin: number | null };
export function parseFavorites(v: unknown): Favorites {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 1440 ? (x as number) : null);
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  let fromMin = n(o.fromMin), toMin = n(o.toMin);
  // a half-open range is fine ("from 16:00" / "until 12:00"); an inverted one is dropped
  if (fromMin != null && toMin != null && toMin <= fromMin) fromMin = toMin = null;
  return { serviceId: typeof o.serviceId === "string" ? o.serviceId : null, staffId: typeof o.staffId === "string" ? o.staffId : null, days, fromMin, toMin };
}

/** Save the customer's favourites. Only real, bookable services and real barbers are accepted (never invented). */
export async function saveFavorites(customer: { id: string; businessId: string }, input: unknown) {
  const f = parseFavorites(input);
  if (f.serviceId && !(await db.service.findFirst({ where: { id: f.serviceId, businessId: customer.businessId, isActive: true, bookableOnline: true }, select: { id: true } }))) f.serviceId = null;
  if (f.staffId && !(await bookableStaff(customer.businessId)).some((s) => s.id === f.staffId)) f.staffId = null;
  await db.customer.update({ where: { id: customer.id }, data: { favorites: f as unknown as Prisma.InputJsonValue } });
  return f;
}

// ───────── Earlier appointment request (reuses the waitlist) ─────────

/**
 * Ask to be told when an EARLIER time opens for an existing appointment. The original appointment stays booked;
 * when a match appears the customer sees it in MY il.cutzz and moves the appointment themselves (smart reschedule).
 */
export async function requestEarlier(customer: { id: string; businessId: string }, input: { appointmentId?: unknown; dates?: unknown; fromMin?: unknown; toMin?: unknown }, now = new Date()) {
  if (typeof input.appointmentId !== "string") throw new PlusError("not_found");
  const a = await db.appointment.findFirst({ where: { id: input.appointmentId, customerId: customer.id, status: { in: [...ACTIVE] } } });
  if (!a || !a.serviceId || a.startsAt <= now) throw new PlusError("not_found");
  const p = zonedParts(a.startsAt), apptDay = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);
  const dates = Array.isArray(input.dates) ? [...new Set(input.dates.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= apptDay))].sort().slice(0, 7) : [];
  const fromMin = Number(input.fromMin ?? 0), toMin = Number(input.toMin ?? 1440);
  if (!dates.length || !Number.isInteger(fromMin) || !Number.isInteger(toMin) || fromMin < 0 || toMin > 1440 || toMin <= fromMin) throw new PlusError("invalid");
  await db.waitlistEntry.updateMany({ where: { customerId: customer.id, appointmentId: a.id, status: { in: ["ACTIVE", "NOTIFIED"] } }, data: { status: "LEFT" } });
  return db.waitlistEntry.create({ data: { businessId: customer.businessId, customerId: customer.id, serviceId: a.serviceId, dates, fromMin, toMin, appointmentId: a.id } });
}

// ───────── Duo booking (two people, back to back, same barber) ─────────

async function duoServices(businessId: string, a: unknown, b: unknown) {
  if (typeof a !== "string" || typeof b !== "string") throw new BookingError("service");
  const rows = await db.service.findMany({ where: { id: { in: [a, b] }, businessId, isActive: true, bookableOnline: true, premiumOnly: false } });
  const sa = rows.find((r) => r.id === a), sb = rows.find((r) => r.id === b);
  if (!sa || !sb) throw new BookingError("service");
  return [sa, sb] as const;
}

/** Start times where ONE barber is free for both appointments in a row (validated with the regular engine). */
export async function duoSlots(businessId: string, q: { a?: unknown; b?: unknown; date?: unknown }, now = new Date()) {
  const settings = await getBookingSettings(businessId);
  if (!settings.enabled) throw new BookingError("disabled");
  const [sa, sb] = await duoServices(businessId, q.a, q.b);
  const date = typeof q.date === "string" ? q.date : "";
  if (!bookableDates(settings.maxDaysAhead, now).includes(date)) throw new BookingError("date");
  const staff = await bookableStaff(businessId);
  const days = await staffDays(businessId, date, staff.map((s) => s.id));
  // one combined block (the barber does both in a row); the buffer comes after the second appointment
  const slots = computeSlots({ staff: days, durationMin: sa.durationMin + sb.durationMin, stepMin: settings.slotStepMin, bufferMin: settings.bufferMin, now: now.getTime(), minNoticeMin: settings.minNoticeMin });
  return { a: { id: sa.id, durationMin: sa.durationMin, price: Number(sa.price) }, b: { id: sb.id, durationMin: sb.durationMin, price: Number(sb.price) }, slots: slots.map((s) => ({ start: s.start, label: hm(s.start), second: hm(s.start + sa.durationMin * 60_000), staffIds: s.staffIds })) };
}

export async function duoDays(businessId: string, q: { a?: unknown; b?: unknown }, now = new Date()) {
  const settings = await getBookingSettings(businessId);
  const out: { date: string; free: number }[] = [];
  for (const date of bookableDates(settings.maxDaysAhead, now)) {
    const r = await duoSlots(businessId, { ...q, date }, now).catch(() => null);
    out.push({ date, free: r?.slots.length ?? 0 });
  }
  return out;
}

export type DuoInput = { date?: unknown; start?: unknown; a?: { serviceId?: unknown; name?: unknown; phone?: unknown }; b?: { serviceId?: unknown; name?: unknown; phone?: unknown }; marketingConsent?: unknown; deviceToken?: unknown; channel?: unknown };

/**
 * Book both appointments in ONE transaction: either both are created (same barber, back to back) or neither.
 * The booker (person A) gets a device key for their own account only; person B's account is never opened by it.
 */
export async function createDuoBooking(businessId: string, input: DuoInput, now = new Date()) {
  const settings = await getBookingSettings(businessId);
  const pa = normalizeIsraeliPhone(String(input.a?.phone ?? "")), pb = normalizeIsraeliPhone(String(input.b?.phone ?? ""));
  const na = String(input.a?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80), nb = String(input.b?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!pa || !pb) throw new BookingError("phone");
  if (na.length < 2 || nb.length < 2) throw new BookingError("phone");
  if (pa === pb) throw new PlusError("same_phone");
  const date = typeof input.date === "string" ? input.date : "", start = Number(input.start);
  const { slots } = await duoSlots(businessId, { a: input.a?.serviceId, b: input.b?.serviceId, date }, now);
  const slot = slots.find((s) => s.start === start);
  if (!slot) throw new BookingError("slot_taken");
  const [sa, sb] = await duoServices(businessId, input.a?.serviceId, input.b?.serviceId);
  const aStart = new Date(start), aEnd = new Date(start + sa.durationMin * 60_000), bEnd = new Date(aEnd.getTime() + sb.durationMin * 60_000);
  const duoId = randomBytes(10).toString("hex");
  const tokA = randomBytes(24).toString("base64url"), tokB = randomBytes(24).toString("base64url");
  const branch = await db.branch.findFirst({ where: { businessId, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const [apA, apB] = await db.$transaction(async (tx) => {
        const single = (await tx.user.count({ where: { businessId, isActive: true, acceptsBookings: true } })) <= 1;
        let staffId: string | null = null;
        for (const sid of slot.staffIds) {
          const clash = await tx.appointment.findFirst({ where: { businessId, status: { in: [...OCCUPYING] }, startsAt: { lt: bEnd }, endsAt: { gt: aStart }, OR: [{ staffId: sid }, ...(single ? [{ staffId: null }] : [])] }, select: { id: true } });
          if (!clash) { staffId = sid; break; }
        }
        if (!staffId) throw new BookingError("slot_taken");
        const person = async (phone: string, name: string, consent: boolean) => {
          let c = await tx.customer.findUnique({ where: { businessId_phone: { businessId, phone } } });
          if (c?.status === "BLOCKED") throw new BookingError("blocked");
          if (c) {
            const active = await tx.appointment.count({ where: { customerId: c.id, status: { in: [...ACTIVE] }, startsAt: { gt: now } } });
            if (active >= settings.maxActivePerPhone) throw new BookingError("limit");
          } else {
            const [first, ...rest] = name.split(" ");
            c = await tx.customer.create({ data: { businessId, firstName: first, lastName: rest.join(" ") || null, phone, source: "online-booking", ...(consent ? { marketingConsentWhatsapp: "OPTED_IN", marketingConsentSms: "OPTED_IN", consentUpdatedAt: new Date() } : {}) } });
          }
          return c;
        };
        const ca = await person(pa, na, input.marketingConsent === true), cb = await person(pb, nb, false);
        const status = settings.autoConfirm ? "CONFIRMED" : "SCHEDULED";
        const common = { businessId, branchId: branch?.id, staffId, status, source: "online", channel: normalizeChannel(input.channel), duoId } as const;
        const x = await tx.appointment.create({ data: { ...common, customerId: ca.id, serviceId: sa.id, startsAt: aStart, endsAt: aEnd, price: sa.price, notes: `👥 תור זוגי עם ${nb}`, manageTokenHash: hashManageToken(tokA) } });
        const y = await tx.appointment.create({ data: { ...common, customerId: cb.id, serviceId: sb.id, startsAt: aEnd, endsAt: bEnd, price: sb.price, notes: `👥 תור זוגי עם ${na} · נקבע ע״י ${na}`, bookedByName: na, bookedByPhone: pa, manageTokenHash: hashManageToken(tokB) } });
        return [x, y] as const;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15_000 });
      for (const ap of [apA, apB]) {
        await audit({ businessId, userId: null, action: "appointment.online_booked", entityType: "Appointment", entityId: ap.id, metadata: { duoId } });
        await notifyAppointmentEvent(settings.autoConfirm ? "booking_created" : "booking_pending", ap.id);
      }
      const deviceToken = await ensureDevice(apA.customerId!, typeof input.deviceToken === "string" ? input.deviceToken : null).catch(() => null);
      return { tokenA: tokA, tokenB: tokB, deviceToken, total: Number(sa.price) + Number(sb.price), a: { time: hm(start) }, b: { time: hm(aEnd.getTime()) } };
    } catch (e) {
      if (e instanceof BookingError || e instanceof PlusError) throw e;
      if (isRetry(e) && attempt < 5) { await new Promise((r) => setTimeout(r, 20 + Math.random() * 80 * (attempt + 1))); continue; }
      throw e;
    }
  }
  throw new BookingError("busy");
}

// ───────── Appointment transfer (owner approval) ─────────

async function ownAppt(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }) {
  if (typeof auth.token === "string" && auth.token) { const a = await findByToken(auth.token); if (!a) throw new PlusError("not_found"); return a; }
  const c = await customerByDevice(auth.device);
  if (!c) throw new PlusError("unauthorized");
  const a = typeof auth.appointmentId === "string" ? await db.appointment.findFirst({ where: { id: auth.appointmentId, customerId: c.id } }) : null;
  if (!a) throw new PlusError("not_found");
  return a;
}

/** Ask the owner to hand this appointment to someone else. The appointment stays exactly as it is until approval. */
export async function requestTransfer(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }, input: { name?: unknown; phone?: unknown }, now = new Date()) {
  const a = await ownAppt(auth);
  if (!ACTIVE.includes(a.status as (typeof ACTIVE)[number]) || a.startsAt <= now || !a.customerId) throw new PlusError("not_active");
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80), phone = normalizeIsraeliPhone(String(input.phone ?? ""));
  if (name.length < 2) throw new PlusError("name");
  if (!phone) throw new PlusError("phone");
  const me = await db.customer.findUnique({ where: { id: a.customerId }, select: { phone: true, firstName: true, lastName: true } });
  if (me?.phone === phone) throw new PlusError("same_phone");
  if (await db.appointmentTransfer.findFirst({ where: { appointmentId: a.id, status: "PENDING" } })) throw new PlusError("pending");
  const t = await db.appointmentTransfer.create({ data: { businessId: a.businessId, appointmentId: a.id, fromCustomerId: a.customerId, toName: name, toPhone: phone } });
  await audit({ businessId: a.businessId, userId: null, action: "appointment.transfer_requested", entityType: "Appointment", entityId: a.id });
  const p = zonedParts(a.startsAt);
  const title = `בקשת העברת תור: ${[me?.firstName, me?.lastName].filter(Boolean).join(" ")} → ${name}`;
  await db.notification.create({ data: { businessId: a.businessId, kind: "transfer_request", level: "warn", title, body: `${pad(p.day)}.${pad(p.month)} ${pad(p.hour)}:${pad(p.minute)} · מחכה לאישור שלך`, link: "/transfers", entityId: t.id, dedupeKey: `transfer:${t.id}` } }).catch(() => null);
  const owners = await db.user.findMany({ where: { businessId: a.businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(a.businessId, owners.map((o) => o.id), { title, body: "מחכה לאישור שלך", url: "/transfers", tag: `transfer-${t.id}` }).catch((e) => logger.warn("transfer.push_failed", { err: String(e) }));
  return { ok: true, status: "PENDING" };
}

export async function transferStatus(appointmentId: string) {
  const t = await db.appointmentTransfer.findFirst({ where: { appointmentId }, orderBy: { createdAt: "desc" }, select: { status: true, toName: true } });
  return t && t.status !== "CANCELLED" ? t : null;
}

export async function cancelTransfer(auth: { device?: unknown; token?: unknown; appointmentId?: unknown }) {
  const a = await ownAppt(auth);
  await db.appointmentTransfer.updateMany({ where: { appointmentId: a.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  return { ok: true };
}

/**
 * Owner decision. Approve = the appointment moves to the new person (found by phone or created) in one transaction;
 * the old private link stops working, so the previous holder can no longer change it.
 */
export async function decideTransfer(user: { id: string; businessId: string; role: string }, id: string, approve: boolean) {
  if (user.role !== "OWNER" && user.role !== "MANAGER") throw new PlusError("forbidden");
  const t = await db.appointmentTransfer.findFirst({ where: { id, businessId: user.businessId } });
  if (!t || t.status !== "PENDING") throw new PlusError("not_pending");
  if (!approve) {
    await db.appointmentTransfer.update({ where: { id }, data: { status: "REJECTED", decidedAt: new Date(), decidedById: user.id } });
    await audit({ businessId: user.businessId, userId: user.id, action: "appointment.transfer_rejected", entityType: "Appointment", entityId: t.appointmentId });
    return { ok: true };
  }
  await db.$transaction(async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id: t.appointmentId, businessId: user.businessId } });
    if (!a || !ACTIVE.includes(a.status as (typeof ACTIVE)[number])) throw new PlusError("not_active");
    let c = await tx.customer.findUnique({ where: { businessId_phone: { businessId: user.businessId, phone: t.toPhone } } });
    if (c?.status === "BLOCKED") throw new PlusError("blocked");
    if (!c) { const [first, ...rest] = t.toName.split(" "); c = await tx.customer.create({ data: { businessId: user.businessId, firstName: first, lastName: rest.join(" ") || null, phone: t.toPhone, source: "transfer" } }); }
    const from = await tx.customer.findUnique({ where: { id: t.fromCustomerId }, select: { firstName: true, lastName: true } });
    await tx.appointment.update({ where: { id: a.id }, data: { customerId: c.id, manageTokenHash: null, onTheWayAt: null, arrivedAt: null, notes: [a.notes, `↪ הועבר מ־${[from?.firstName, from?.lastName].filter(Boolean).join(" ")}`].filter(Boolean).join("\n") } });
    await tx.appointmentTransfer.update({ where: { id }, data: { status: "APPROVED", decidedAt: new Date(), decidedById: user.id } });
  });
  await audit({ businessId: user.businessId, userId: user.id, action: "appointment.transfer_approved", entityType: "Appointment", entityId: t.appointmentId });
  return { ok: true };
}
