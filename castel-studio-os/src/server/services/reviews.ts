import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { sendPush } from "@/server/notify/push";
import { findByToken } from "./online-booking";
import { customerByPhone } from "./customer-portal";

export class ReviewError extends Error {}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** "Ilay Jerbi" → "Ilay J." — reviews are public, so only a first name and an initial are shown. */
export const publicName = (name: string) => { const [f, ...r] = name.trim().split(/\s+/); return r.length ? `${f} ${r[r.length - 1][0]}.` : f || ""; };

/**
 * A customer's review, left with the private booking link (so only real customers can review, one per appointment).
 * Reviews are published on the website immediately (the owner's choice); the owner can still hide or delete them.
 */
export async function submitReview(token: string, input: { rating: unknown; text?: unknown; name?: unknown }) {
  const a = await findByToken(token);
  if (!a) throw new ReviewError("not_found");
  if (a.status === "CANCELLED") throw new ReviewError("cancelled");
  return saveReview(a, input);
}

/**
 * From the website banner: a customer this device already knows (saved phone). The review is attached to their
 * most recent appointment that wasn't cancelled; customers without one can't review.
 */
export async function submitReviewByPhone(phone: unknown, input: { rating: unknown; text?: unknown; name?: unknown }) {
  const c = await customerByPhone(phone);
  if (!c) throw new ReviewError("not_found");
  const a = await db.appointment.findFirst({ where: { businessId: c.businessId, customerId: c.id, status: { not: "CANCELLED" } }, orderBy: { startsAt: "desc" }, include: { customer: { select: { firstName: true, lastName: true } } } });
  if (!a) throw new ReviewError("not_found");
  return saveReview(a, input);
}

export type ReviewInput = { rating: unknown; text?: unknown; name?: unknown; serviceRating?: unknown; suggestion?: unknown; publicConsent?: unknown };
export async function saveReview(a: { id: string; businessId: string; customerId: string | null; status?: string; customer: { firstName: string; lastName: string | null } | null }, input: ReviewInput) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ReviewError("rating");
  const sr = input.serviceRating == null || input.serviceRating === "" ? null : Number(input.serviceRating);
  if (sr != null && (!Number.isInteger(sr) || sr < 1 || sr > 5)) throw new ReviewError("rating");
  // Private extras: improvement ideas are never public; publishing needs the customer's consent (on unless they unticked it).
  const extra = { serviceRating: sr, suggestion: clean(input.suggestion, 600) || null, publicConsent: input.publicConsent !== false, verified: a.status === "COMPLETED" };
  const fallback = [a.customer?.firstName, a.customer?.lastName].filter(Boolean).join(" ");
  const name = clean(input.name, 60) || fallback || "לקוח";
  const text = clean(input.text, 600) || null;
  // One review per person: a customer who already reviewed (any visit) edits that review instead of adding another.
  const existing = (await db.review.findUnique({ where: { appointmentId: a.id } }))
    ?? (a.customerId ? await db.review.findFirst({ where: { businessId: a.businessId, customerId: a.customerId }, orderBy: { createdAt: "desc" } }) : null);
  if (existing) {
    return db.review.update({ where: { id: existing.id }, data: { rating, text, name, ...extra, status: existing.status === "HIDDEN" ? "HIDDEN" : "PUBLISHED" } });
  }
  const r = await db.review.create({ data: { businessId: a.businessId, customerId: a.customerId, appointmentId: a.id, rating, text, name, ...extra, status: "PUBLISHED" } });
  await notifyOwnerReview(r).catch((e) => logger.error("notify.review_failed", { err: String(e) }));
  return r;
}

async function notifyOwnerReview(r: { id: string; businessId: string; name: string; rating: number; text: string | null }) {
  const title = `ביקורת חדשה ${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}: ${r.name}`;
  const body = r.text ? r.text.slice(0, 140) : "ללא טקסט";
  try {
    await db.notification.create({ data: { businessId: r.businessId, kind: "review", level: r.rating <= 2 ? "warn" : "success", title, body, link: "/reviews", entityId: r.id, dedupeKey: `review:${r.id}` } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return;
    throw e;
  }
  const owners = await db.user.findMany({ where: { businessId: r.businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(r.businessId, owners.map((o) => o.id), { title, body, url: "/reviews", tag: `review-${r.id}` });
}

export async function reviewForAppointment(appointmentId: string) {
  const a = await db.appointment.findUnique({ where: { id: appointmentId }, select: { customerId: true, businessId: true } });
  const r = (await db.review.findUnique({ where: { appointmentId }, select: { rating: true, text: true, status: true } }))
    ?? (a?.customerId ? await db.review.findFirst({ where: { businessId: a.businessId, customerId: a.customerId }, orderBy: { createdAt: "desc" }, select: { rating: true, text: true, status: true } }) : null);
  return r ? { rating: r.rating, text: r.text ?? "", status: r.status } : null;
}

/** Published reviews for the website. */
export async function publicReviews(businessId: string, limit = 20) {
  // One review per person on the website (older duplicates stay in the system, they're just not shown twice).
  const all = await db.review.findMany({ where: { businessId, status: "PUBLISHED", publicConsent: true }, orderBy: { updatedAt: "desc" }, take: 500, select: { customerId: true, name: true, rating: true, text: true, createdAt: true } });
  const seen = new Set<string>();
  const unique = all.filter((r) => { const k = r.customerId ?? `anon:${r.name}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const avg = unique.length ? unique.reduce((s, r) => s + r.rating, 0) / unique.length : null;
  return {
    count: unique.length, average: avg ? Math.round(avg * 10) / 10 : null,
    items: unique.slice(0, limit).map((r) => ({ name: publicName(r.name), rating: r.rating, text: r.text ?? "", date: r.createdAt.toISOString().slice(0, 10) })),
  };
}

/**
 * "Review us on Google" is offered once per customer (= one phone number), right after a booking.
 * Atomic: only the first caller gets `true`; every later call (any device, any booking) gets `false`.
 */
export async function claimGoogleReviewAsk(customerId: string | null | undefined, now = new Date()): Promise<boolean> {
  if (!customerId) return false;
  const r = await db.customer.updateMany({ where: { id: customerId, googleReviewAskedAt: null }, data: { googleReviewAskedAt: now } });
  return r.count === 1;
}
