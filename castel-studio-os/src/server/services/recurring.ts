import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { zonedDate, zonedParts } from "@/lib/dates";
import { addDaysKey, MODEL_SERVICE_REF } from "@/domain/experience";
import { canCustomerCancel } from "@/domain/booking";
import { audit } from "@/server/audit";
import { sendPush } from "@/server/notify/push";
import { getExperience } from "./experience";
import { findByToken, getBookingSettings, getSlots, OCCUPYING } from "./online-booking";

/**
 * "תור קבוע" — a recurring appointment. Each visit is an ordinary appointment booked ahead (up to the owner's
 * horizon) through the same availability rules; a week whose time is taken or closed is skipped and reported —
 * never double-booked. Off until the owner turns it on.
 */
export class RecurringError extends Error {}
const pad = (n: number) => String(n).padStart(2, "0");
const dayKeyOf = (d: Date) => { const p = zonedParts(d); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
const DAYS_HE = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
export const seriesLabel = (s: { weekday: number; startMin: number; intervalWeeks: number }) => {
  const t = `${pad(Math.floor(s.startMin / 60))}:${pad(s.startMin % 60)}`, day = `יום ${DAYS_HE[s.weekday]}`;
  return s.intervalWeeks === 1 ? `כל ${day} ב־${t}` : `${s.intervalWeeks === 2 ? "כל שבועיים" : `כל ${s.intervalWeeks} שבועות`}, ב${day} ב־${t}`;
};

async function tellOwners(businessId: string, title: string, body: string, link: string, dedupeKey: string) {
  try { await db.notification.create({ data: { businessId, kind: "recurring", level: "info", title, body, link, dedupeKey } }); }
  catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return; throw e; }
  const owners = await db.user.findMany({ where: { businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(businessId, owners.map((o) => o.id), { title, body, url: link, tag: dedupeKey }).catch(() => null);
}

/** Turn a just-booked appointment (proven by its private link) into a recurring one. */
export async function createSeriesFromToken(token: unknown, intervalWeeks: unknown, now = new Date()) {
  if (typeof token !== "string") throw new RecurringError("not_found");
  const a = await findByToken(token);
  if (!a || !a.customerId || !a.serviceId) throw new RecurringError("not_found");
  return createSeries({ id: a.id, businessId: a.businessId, customerId: a.customerId, serviceId: a.serviceId, staffId: a.staffId, startsAt: a.startsAt, status: a.status, seriesId: a.seriesId }, intervalWeeks, now);
}

export async function createSeries(a: { id: string; businessId: string; customerId: string; serviceId: string; staffId: string | null; startsAt: Date; status: string; seriesId: string | null }, intervalWeeks: unknown, now = new Date()) {
  const cfg = (await getExperience(a.businessId)).recurring;
  if (!cfg.enabled) throw new RecurringError("disabled");
  const n = Number(intervalWeeks);
  if (!cfg.intervals.includes(n)) throw new RecurringError("interval");
  if (a.seriesId) throw new RecurringError("already");
  if (!["SCHEDULED", "CONFIRMED"].includes(a.status) || a.startsAt <= now) throw new RecurringError("not_active");
  const service = await db.service.findUnique({ where: { id: a.serviceId } });
  if (!service || service.premiumOnly || service.externalRef === MODEL_SERVICE_REF) throw new RecurringError("service");
  const customer = await db.customer.findUnique({ where: { id: a.customerId } });
  if (!customer || customer.status === "BLOCKED") throw new RecurringError("blocked");
  if ((await db.recurringSeries.count({ where: { customerId: a.customerId, status: "ACTIVE" } })) >= cfg.maxPerCustomer) throw new RecurringError("limit");
  const p = zonedParts(a.startsAt);
  const day = dayKeyOf(a.startsAt);
  const series = await db.recurringSeries.create({ data: { businessId: a.businessId, customerId: a.customerId, serviceId: a.serviceId, staffId: a.staffId, weekday: p.weekday, startMin: p.hour * 60 + p.minute, intervalWeeks: n, nextDate: addDaysKey(day, n * 7) } });
  await db.appointment.update({ where: { id: a.id }, data: { seriesId: series.id } });
  await audit({ businessId: a.businessId, userId: null, action: "recurring.created", entityType: "RecurringSeries", entityId: series.id });
  await generateSeries(series.id, now);
  await tellOwners(a.businessId, `נקבע תור קבוע: ${customer.firstName}`, `${service.nameHe} · ${seriesLabel(series)}`, `/crm/${customer.id}`, `recurring:${series.id}`).catch((e) => logger.error("notify.recurring_failed", { err: String(e) }));
  return db.recurringSeries.findUniqueOrThrow({ where: { id: series.id } });
}

/** Book the series ahead up to the horizon (and never beyond the booking window). */
export async function generateSeries(seriesId: string, now = new Date()) {
  const s = await db.recurringSeries.findUnique({ where: { id: seriesId } });
  if (!s || s.status !== "ACTIVE") return 0;
  const cfg = (await getExperience(s.businessId)).recurring;
  if (!cfg.enabled) return 0;
  const customer = await db.customer.findUnique({ where: { id: s.customerId }, select: { status: true, firstName: true } });
  if (!customer || customer.status === "BLOCKED") { await db.recurringSeries.update({ where: { id: s.id }, data: { status: "ENDED", endedAt: now } }); return 0; }
  const settings = await getBookingSettings(s.businessId);
  const today = dayKeyOf(now);
  const until = addDaysKey(today, Math.min(cfg.horizonWeeks * 7, settings.maxDaysAhead - 1));
  let next = s.nextDate, made = 0;
  const skipped: string[] = [];
  while (next <= until) {
    if (next >= today) {
      const ok = await bookOccurrence(s, next, settings.autoConfirm, now).catch((e) => { logger.warn("recurring.book_failed", { err: String(e) }); return false; });
      if (ok) made++; else skipped.push(next);
    }
    next = addDaysKey(next, s.intervalWeeks * 7);
  }
  if (next !== s.nextDate) await db.recurringSeries.update({ where: { id: s.id }, data: { nextDate: next, ...(skipped.length ? { skipped: { push: skipped } } : {}) } });
  for (const d of skipped) {
    await tellOwners(s.businessId, `תור קבוע לא נקבע: ${customer.firstName}`, `${d.split("-").reverse().join(".")} · השעה תפוסה או שהמספרה סגורה. כדאי לתאם איתו מועד אחר.`, `/crm/${s.customerId}`, `recurring-skip:${s.id}:${d}`).catch(() => null);
  }
  return made;
}

async function bookOccurrence(s: { id: string; businessId: string; customerId: string; serviceId: string; staffId: string | null; startMin: number }, day: string, autoConfirm: boolean, now: Date) {
  const [y, m, d] = day.split("-").map(Number);
  const startsAt = zonedDate(y, m, d, Math.floor(s.startMin / 60), s.startMin % 60);
  if (await db.appointment.findFirst({ where: { seriesId: s.id, startsAt } })) return true; // already there
  let slots;
  try { ({ slots } = await getSlots(s.businessId, { serviceId: s.serviceId, staffId: "any", date: day }, now)); } catch { return false; }
  const slot = slots.find((x) => x.start === startsAt.getTime());
  if (!slot) return false;
  const service = await db.service.findUniqueOrThrow({ where: { id: s.serviceId } });
  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
  const staffId = s.staffId && slot.staffIds.includes(s.staffId) ? s.staffId : slot.staffIds[0];
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await db.$transaction(async (tx) => {
        const clash = await tx.appointment.findFirst({ where: { businessId: s.businessId, status: { in: [...OCCUPYING] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, OR: [{ staffId }, { staffId: null }] }, select: { id: true } });
        if (clash) throw new RecurringError("taken");
        const branch = await tx.branch.findFirst({ where: { businessId: s.businessId, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
        await tx.appointment.create({ data: { businessId: s.businessId, branchId: branch?.id, customerId: s.customerId, serviceId: s.serviceId, staffId, startsAt, endsAt, status: autoConfirm ? "CONFIRMED" : "SCHEDULED", price: service.price, source: "recurring", seriesId: s.id, notes: "🔁 תור קבוע" } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15_000 });
      return true;
    } catch (e) {
      if (e instanceof RecurringError) return false;
      const c = (e as { code?: string }).code;
      if (c === "P2034" || /could not serialize|deadlock/i.test(String(e))) { await new Promise((r) => setTimeout(r, 30 + Math.random() * 80)); continue; }
      throw e;
    }
  }
  return false;
}

/** End a series. Future visits are cancelled (by the customer: only those still outside the cancellation notice). */
export async function endSeries(by: { customerId?: string; businessId?: string; userId?: string }, id: unknown, now = new Date()) {
  if (typeof id !== "string") throw new RecurringError("not_found");
  const s = await db.recurringSeries.findFirst({ where: { id, ...(by.customerId ? { customerId: by.customerId } : { businessId: by.businessId }) } });
  if (!s) throw new RecurringError("not_found");
  if (s.status !== "ACTIVE") return { kept: 0 };
  const settings = await getBookingSettings(s.businessId);
  const future = await db.appointment.findMany({ where: { seriesId: s.id, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: now } }, select: { id: true, startsAt: true } });
  const cancel = by.customerId ? future.filter((a) => canCustomerCancel(a.startsAt.getTime(), now.getTime(), settings.cancelNoticeMin)) : future;
  await db.$transaction([
    db.appointment.updateMany({ where: { id: { in: cancel.map((a) => a.id) } }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: by.customerId ? "customer_ended_recurring" : "recurring_ended" } }),
    db.recurringSeries.update({ where: { id: s.id }, data: { status: "ENDED", endedAt: now } }),
  ]);
  await audit({ businessId: s.businessId, userId: by.userId ?? null, action: "recurring.ended", entityType: "RecurringSeries", entityId: s.id, metadata: { cancelled: cancel.length } });
  return { kept: future.length - cancel.length };
}

/** Heartbeat: keep every active series booked ahead. */
export async function recurringTick(businessId: string, now = new Date()) {
  const cfg = (await getExperience(businessId)).recurring;
  if (!cfg.enabled) return 0;
  const list = await db.recurringSeries.findMany({ where: { businessId, status: "ACTIVE" }, select: { id: true } });
  let made = 0;
  for (const s of list) made += await generateSeries(s.id, now);
  return made;
}

export async function seriesForCustomer(customerId: string) {
  const list = await db.recurringSeries.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, take: 5 });
  const svc = await db.service.findMany({ where: { id: { in: list.map((s) => s.serviceId) } }, select: { id: true, nameHe: true, nameEn: true } });
  const upcoming = await db.appointment.findMany({ where: { seriesId: { in: list.map((s) => s.id) }, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, select: { seriesId: true, startsAt: true } });
  return list.map((s) => ({
    id: s.id, status: s.status, label: seriesLabel(s), weekday: s.weekday, time: `${pad(Math.floor(s.startMin / 60))}:${pad(s.startMin % 60)}`, intervalWeeks: s.intervalWeeks,
    service: svc.find((x) => x.id === s.serviceId) ? { he: svc.find((x) => x.id === s.serviceId)!.nameHe, en: svc.find((x) => x.id === s.serviceId)!.nameEn } : null,
    next: upcoming.filter((a) => a.seriesId === s.id).slice(0, 4).map((a) => dayKeyOf(a.startsAt)), skipped: s.skipped.filter((d) => d >= dayKeyOf(new Date())),
  }));
}
