import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { zonedParts } from "@/lib/dates";
import { sendPush } from "@/server/notify/push";
import { uploadPhoto } from "./experience";

/**
 * Phase 4 — the personal customer experience (MY il.cutzz): hair profile, goals, wishlist metadata, private haircut
 * ratings, journey, passport / customer card, WRAPPED, next-haircut guidance, reminder preferences and personal
 * consultations. Everything is computed from the customer's own real data; nothing is invented, and nothing here is
 * ever published. Answers to consultations come only from the shop.
 */
export class PersonalError extends Error {}

type Cust = { id: string; businessId: string };
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => { const p = zonedParts(d); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) || null : null);
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | null => (allowed.includes(v as T) ? (v as T) : null);
const DAY = 86_400_000;

// ───────── Hair profile ─────────

export const HAIR_TYPES = ["straight", "wavy", "curly", "coily"] as const;
export const HAIR_TEXTURES = ["fine", "medium", "thick"] as const;
export const HAIR_LENGTHS = ["short", "medium", "long"] as const;
export type Hair = { type: string | null; texture: string | null; length: string | null; styles: string[]; products: string | null; styling: string | null };

export function parseHair(v: unknown): Hair {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const styles = Array.isArray(o.styles) ? [...new Set(o.styles.map((s) => txt(s, 40)).filter((s): s is string => !!s))].slice(0, 12) : [];
  return { type: pick(o.type, HAIR_TYPES), texture: pick(o.texture, HAIR_TEXTURES), length: pick(o.length, HAIR_LENGTHS), styles, products: txt(o.products, 200), styling: txt(o.styling, 200) };
}
const hairEmpty = (h: Hair) => !h.type && !h.texture && !h.length && !h.styles.length && !h.products && !h.styling;

async function upsertProfile(c: Cust, data: { hair?: Hair | null; goals?: Goal[] }) {
  const json = (v: unknown) => (v == null ? Prisma.DbNull : (v as Prisma.InputJsonValue));
  const d: Prisma.HaircutProfileUpdateInput = {};
  if (data.hair !== undefined) d.hair = json(data.hair);
  if (data.goals !== undefined) d.goals = json(data.goals.length ? data.goals : null);
  await db.haircutProfile.upsert({ where: { customerId: c.id }, create: { businessId: c.businessId, customerId: c.id, hair: d.hair as never, goals: d.goals as never }, update: d });
}

export async function saveHair(c: Cust, input: unknown) {
  const h = parseHair(input);
  await upsertProfile(c, { hair: hairEmpty(h) ? null : h });
  return h;
}

/** Add one preferred style (from the style finder / style battle). Text only, no images invented. */
export async function addPreferredStyle(c: Cust, name: unknown) {
  const s = txt(name, 40);
  if (!s) throw new PersonalError("invalid");
  const p = await db.haircutProfile.findUnique({ where: { customerId: c.id }, select: { hair: true } });
  const h = parseHair(p?.hair);
  if (!h.styles.includes(s)) h.styles = [s, ...h.styles].slice(0, 12);
  await upsertProfile(c, { hair: h });
  return h;
}

// ───────── Hair goals ─────────

export const GOAL_KINDS = ["grow", "new_style", "routine", "keep", "gradual", "other"] as const;
export type Goal = { id: string; kind: string; note: string | null; createdAt: string; done: boolean; progress: { date: string; note: string }[] };

export function parseGoals(v: unknown): Goal[] {
  if (!Array.isArray(v)) return [];
  return v.filter((g) => g && typeof g === "object").slice(0, 10).map((g) => {
    const o = g as Record<string, unknown>;
    return {
      id: typeof o.id === "string" ? o.id : randomBytes(6).toString("hex"),
      kind: pick(o.kind, GOAL_KINDS) ?? "other",
      note: txt(o.note, 200),
      createdAt: typeof o.createdAt === "string" ? o.createdAt.slice(0, 10) : dayKey(new Date()),
      done: o.done === true,
      progress: Array.isArray(o.progress) ? o.progress.filter((x) => x && typeof x === "object").slice(-30).map((x) => ({ date: String((x as Record<string, unknown>).date ?? "").slice(0, 10), note: txt((x as Record<string, unknown>).note, 200) ?? "" })).filter((x) => x.note) : [],
    };
  });
}

async function readGoals(c: Cust) { return parseGoals((await db.haircutProfile.findUnique({ where: { customerId: c.id }, select: { goals: true } }))?.goals); }

export async function goalAction(c: Cust, op: "add" | "progress" | "done" | "delete", input: { kind?: unknown; note?: unknown; id?: unknown; done?: unknown }, now = new Date()) {
  let goals = await readGoals(c);
  if (op === "add") {
    const kind = pick(input.kind, GOAL_KINDS);
    if (!kind) throw new PersonalError("invalid");
    if (goals.length >= 10) throw new PersonalError("limit");
    goals = [...goals, { id: randomBytes(6).toString("hex"), kind, note: txt(input.note, 200), createdAt: dayKey(now), done: false, progress: [] }];
  } else {
    const g = goals.find((x) => x.id === input.id);
    if (!g) throw new PersonalError("not_found");
    if (op === "progress") { const n = txt(input.note, 200); if (!n) throw new PersonalError("invalid"); g.progress = [...g.progress, { date: dayKey(now), note: n }].slice(-30); }
    else if (op === "done") g.done = input.done !== false;
    else goals = goals.filter((x) => x.id !== g.id);
  }
  await upsertProfile(c, { goals });
  return goals;
}

// ───────── Photo metadata (wishlist / before & after / journey) ─────────

export const PHOTO_KINDS = ["inspo", "wish", "before", "after"] as const;
export async function setPhotoMeta(c: Cust, id: unknown, input: { kind?: unknown; styleName?: unknown; appointmentId?: unknown }) {
  if (typeof id !== "string") throw new PersonalError("not_found");
  const data: Prisma.CustomerPhotoUpdateManyMutationInput = {};
  if (input.kind !== undefined) data.kind = pick(input.kind, PHOTO_KINDS);
  if (input.styleName !== undefined) data.styleName = txt(input.styleName, 60);
  if (input.appointmentId !== undefined) {
    if (input.appointmentId === null || input.appointmentId === "") data.appointmentId = null;
    else if (typeof input.appointmentId === "string" && (await db.appointment.findFirst({ where: { id: input.appointmentId, customerId: c.id }, select: { id: true } }))) data.appointmentId = input.appointmentId;
    else throw new PersonalError("not_found");
  }
  const r = await db.customerPhoto.updateMany({ where: { id, customerId: c.id }, data });
  if (!r.count) throw new PersonalError("not_found");
}

// ───────── Private haircut rating ─────────

const stars = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : null);
/** Rate one of the customer's own COMPLETED appointments. Private — never shown on the website. */
export async function rateHaircut(c: Cust, appointmentId: unknown, input: { overall?: unknown; style?: unknown; note?: unknown; next?: unknown }) {
  const overall = stars(input.overall);
  if (typeof appointmentId !== "string" || !overall) throw new PersonalError("invalid");
  const a = await db.appointment.findFirst({ where: { id: appointmentId, customerId: c.id, status: "COMPLETED" }, select: { id: true } });
  if (!a) throw new PersonalError("not_found");
  await db.appointment.update({ where: { id: a.id }, data: { ratingOverall: overall, ratingStyle: stars(input.style), ratingNote: txt(input.note, 500), ratingNext: txt(input.next, 300), ratedAt: new Date() } });
  return { ok: true };
}

// ───────── Journey, next haircut, achievements, WRAPPED ─────────

async function completedVisits(c: Cust) {
  return db.appointment.findMany({
    where: { customerId: c.id, businessId: c.businessId, status: "COMPLETED" }, orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true, serviceId: true, service: { select: { nameHe: true, nameEn: true } }, staff: { select: { name: true } }, ratingOverall: true, ratingStyle: true, ratingNote: true, ratingNext: true, notes: false },
  });
}

/** Chronological haircut journey: only what really exists (visits, the customer's photos, ratings, goals). */
export async function journey(c: Cust) {
  const [visits, photos, goals] = await Promise.all([
    completedVisits(c),
    db.customerPhoto.findMany({ where: { customerId: c.id, kind: { not: "consult" } }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, styleName: true, note: true, appointmentId: true, createdAt: true } }),
    readGoals(c),
  ]);
  const byAppt = new Map<string, typeof photos>();
  for (const p of photos) if (p.appointmentId) byAppt.set(p.appointmentId, [...(byAppt.get(p.appointmentId) ?? []), p]);
  const ph = (p: (typeof photos)[number]) => ({ id: p.id, kind: p.kind, styleName: p.styleName, note: p.note, date: dayKey(p.createdAt) });
  return {
    visits: visits.map((v) => ({ id: v.id, date: dayKey(v.startsAt), service: { he: v.service?.nameHe ?? "", en: v.service?.nameEn ?? "" }, staff: v.staff?.name ?? null, rating: v.ratingOverall, styleRating: v.ratingStyle, note: v.ratingNote, next: v.ratingNext, photos: (byAppt.get(v.id) ?? []).map(ph) })),
    // transformation: before/after (and other dated) photos not tied to a visit, in time order
    photos: photos.filter((p) => !p.appointmentId && (p.kind === "before" || p.kind === "after")).map(ph),
    goals: goals.map((g) => ({ kind: g.kind, note: g.note, createdAt: g.createdAt, done: g.done })),
  };
}

export function avgGapDays(dates: Date[]) {
  if (dates.length < 2) return null;
  const gaps = dates.slice(1).map((d, i) => (d.getTime() - dates[i].getTime()) / DAY).filter((g) => g >= 5 && g <= 120);
  if (!gaps.length) return null;
  return Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
}

export type ReminderPrefs = { enabled: boolean; weeks: number | null };
export function parseReminder(v: unknown): ReminderPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { enabled: o.enabled === true, weeks: Number.isInteger(o.weeks) && (o.weeks as number) >= 2 && (o.weeks as number) <= 10 ? (o.weeks as number) : null };
}
export async function saveReminder(c: Cust, input: unknown) {
  const r = parseReminder(input);
  await db.customer.update({ where: { id: c.id }, data: { reminderPrefs: r as unknown as Prisma.InputJsonValue } });
  return r;
}

/**
 * Optional guidance for the next haircut: last completed visit + the customer's own average gap (or their chosen
 * reminder interval, or a 4-week rule of thumb, clearly labelled). Never books anything.
 */
export function nextCutFrom(visits: Date[], prefs: ReminderPrefs, hasUpcoming: boolean, now = new Date()) {
  if (!visits.length || hasUpcoming) return null;
  const last = visits[visits.length - 1];
  const gap = avgGapDays(visits);
  const days = prefs.weeks ? prefs.weeks * 7 : gap ?? 28;
  const basis = prefs.weeks ? "reminder" : gap ? "history" : "default";
  const due = new Date(last.getTime() + days * DAY);
  const daysSince = Math.floor((now.getTime() - last.getTime()) / DAY);
  return { lastDate: dayKey(last), daysSince, weeksSince: Math.floor(daysSince / 7), gapDays: days, basis, dueDate: dayKey(due), due: now >= due };
}

export const memberCode = (customerId: string) => "ILC-" + createHash("sha256").update("ilcutzz-member:" + customerId).digest("hex").slice(0, 8).toUpperCase();

/** Achievements computed only from real records. */
export async function achievements(c: Cust, visitsCount: number) {
  const [review, qualified, vip, prof] = await Promise.all([
    db.review.count({ where: { customerId: c.id } }),
    db.referral.count({ where: { referrerId: c.id, status: "QUALIFIED" } }),
    db.vipMembership.findUnique({ where: { customerId: c.id }, select: { status: true } }),
    db.haircutProfile.findUnique({ where: { customerId: c.id }, select: { hair: true, goals: true, style: true } }),
  ]);
  const goals = parseGoals(prof?.goals);
  const list: { id: string; earned: boolean }[] = [
    { id: "first", earned: visitsCount >= 1 },
    { id: "five", earned: visitsCount >= 5 },
    { id: "ten", earned: visitsCount >= 10 },
    { id: "twentyfive", earned: visitsCount >= 25 },
    { id: "profile", earned: !!prof && (!hairEmpty(parseHair(prof.hair)) || !!prof.style) },
    { id: "goal", earned: goals.some((g) => g.done) },
    { id: "reviewer", earned: review > 0 },
    { id: "ambassador", earned: qualified > 0 },
    { id: "vip", earned: vip?.status === "ACTIVE" },
  ];
  return list;
}

/** il.cutzz WRAPPED: a summary of real completed visits in a period. Nothing is estimated or made up. */
export async function wrapped(c: Cust, period: unknown, now = new Date()) {
  const visits = await completedVisits(c);
  const y = zonedParts(now).year;
  const p = period === "all" ? "all" : period === "6m" ? "6m" : /^\d{4}$/.test(String(period)) ? String(period) : String(y);
  const from = p === "all" ? null : p === "6m" ? new Date(now.getTime() - 182 * DAY) : null;
  const inP = visits.filter((v) => (p === "all" ? true : p === "6m" ? v.startsAt >= from! : zonedParts(v.startsAt).year === Number(p)));
  const count = new Map<string, { n: number; he: string; en: string }>();
  for (const v of inP) if (v.service) { const k = v.serviceId ?? v.service.nameHe; const e = count.get(k) ?? { n: 0, he: v.service.nameHe, en: v.service.nameEn }; e.n++; count.set(k, e); }
  const top = [...count.values()].sort((a, b) => b.n - a.n)[0] ?? null;
  const barbers = new Map<string, number>(); for (const v of inP) if (v.staff?.name) barbers.set(v.staff.name, (barbers.get(v.staff.name) ?? 0) + 1);
  const rated = inP.filter((v) => v.ratingOverall);
  const rewards = await db.loyaltyReward.count({ where: { customerId: c.id, ...(p === "all" ? {} : p === "6m" ? { earnedAt: { gte: from! } } : { earnedAt: { gte: new Date(Date.UTC(Number(p), 0, 1)), lt: new Date(Date.UTC(Number(p) + 1, 0, 1)) } }) } });
  const prof = await db.haircutProfile.findUnique({ where: { customerId: c.id }, select: { style: true } });
  const years = [...new Set(visits.map((v) => zonedParts(v.startsAt).year))].sort();
  return {
    period: p, years,
    visits: inP.length,
    topService: top ? { he: top.he, en: top.en, count: top.n } : null,
    favoriteStyle: prof?.style ?? null,
    avgGapDays: avgGapDays(inP.map((v) => v.startsAt)),
    firstVisit: visits[0] ? dayKey(visits[0].startsAt) : null,
    firstInPeriod: inP[0] ? dayKey(inP[0].startsAt) : null,
    lastInPeriod: inP.length ? dayKey(inP[inP.length - 1].startsAt) : null,
    topBarber: barbers.size > 1 ? [...barbers.entries()].sort((a, b) => b[1] - a[1])[0][0] : null,
    avgRating: rated.length ? Math.round((rated.reduce((a, v) => a + v.ratingOverall!, 0) / rated.length) * 10) / 10 : null,
    rewards,
    months: new Set(inP.map((v) => { const z = zonedParts(v.startsAt); return `${z.year}-${z.month}`; })).size,
  };
}

/** Personal data used by MY il.cutzz overview (hair, goals, next haircut, reminder, achievements, member code). */
export async function personalOverview(c: Cust, hasUpcoming: boolean, now = new Date()) {
  const [prof, cust, visits, consults] = await Promise.all([
    db.haircutProfile.findUnique({ where: { customerId: c.id }, select: { hair: true, goals: true } }),
    db.customer.findUnique({ where: { id: c.id }, select: { reminderPrefs: true } }),
    db.appointment.findMany({ where: { customerId: c.id, businessId: c.businessId, status: "COMPLETED" }, orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
    consultationsFor(c),
  ]);
  const reminder = parseReminder(cust?.reminderPrefs);
  const dates = visits.map((v) => v.startsAt);
  return {
    hair: parseHair(prof?.hair), goals: parseGoals(prof?.goals), reminder,
    nextCut: nextCutFrom(dates, reminder, hasUpcoming, now),
    achievements: await achievements(c, dates.length),
    memberCode: memberCode(c.id),
    visitsTotal: dates.length,
    consultations: consults,
  };
}

// ───────── Personal consultation ─────────

export async function consultationsFor(c: Cust) {
  const rows = await db.consultationRequest.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" }, take: 10 });
  return rows.map((r) => ({ id: r.id, question: r.question, preferredStyle: r.preferredStyle, goals: r.goals, status: r.status, answer: r.answer, answeredAt: r.answeredAt ? dayKey(r.answeredAt) : null, createdAt: dayKey(r.createdAt), hasInspo: !!r.inspoPhotoId, hasCurrent: !!r.currentPhotoId }));
}

/** A customer asks the shop for advice. Photos are optional, private, and shared only with the shop. */
export async function createConsultation(c: Cust, input: { question?: unknown; preferredStyle?: unknown; goals?: unknown; inspoPhoto?: unknown; currentPhoto?: unknown }) {
  const question = typeof input.question === "string" ? input.question.trim().slice(0, 1000) : "";
  if (question.length < 5) throw new PersonalError("question");
  if ((await db.consultationRequest.count({ where: { customerId: c.id, status: "OPEN" } })) >= 3) throw new PersonalError("limit");
  const photo = async (v: unknown, note: string) => {
    if (typeof v !== "string" || !v) return null;
    const p = await uploadPhoto(c.businessId, c.id, v, note);
    await db.customerPhoto.update({ where: { id: p.id }, data: { sharedWithBarber: true, kind: "consult" } });
    return p.id;
  };
  const inspoPhotoId = await photo(input.inspoPhoto, "ייעוץ: השראה");
  const currentPhotoId = await photo(input.currentPhoto, "ייעוץ: השיער היום");
  const r = await db.consultationRequest.create({ data: { businessId: c.businessId, customerId: c.id, question, preferredStyle: txt(input.preferredStyle, 80), goals: txt(input.goals, 300), inspoPhotoId, currentPhotoId } });
  const me = await db.customer.findUnique({ where: { id: c.id }, select: { firstName: true, lastName: true } });
  const title = `בקשת ייעוץ אישי: ${[me?.firstName, me?.lastName].filter(Boolean).join(" ") || "לקוח"}`;
  await db.notification.create({ data: { businessId: c.businessId, kind: "consultation", level: "info", title, body: question.slice(0, 140), link: "/consultations", entityId: r.id, dedupeKey: `consult:${r.id}` } }).catch(() => null);
  const owners = await db.user.findMany({ where: { businessId: c.businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(c.businessId, owners.map((o) => o.id), { title, body: question.slice(0, 100), url: "/consultations", tag: `consult-${r.id}` }).catch((e) => logger.warn("consult.push_failed", { err: String(e) }));
  return { id: r.id };
}

export async function closeConsultationByCustomer(c: Cust, id: unknown) {
  if (typeof id !== "string") throw new PersonalError("not_found");
  const r = await db.consultationRequest.updateMany({ where: { id, customerId: c.id, status: { in: ["OPEN", "ANSWERED"] } }, data: { status: "CLOSED" } });
  if (!r.count) throw new PersonalError("not_found");
}

/** Owner / staff answer — the only source of consultation answers. */
export async function answerConsultation(businessId: string, userId: string, id: string, answer: string) {
  const a = answer.trim().slice(0, 2000);
  if (a.length < 2) throw new PersonalError("answer");
  const r = await db.consultationRequest.updateMany({ where: { id, businessId }, data: { answer: a, status: "ANSWERED", answeredAt: new Date(), answeredById: userId } });
  if (!r.count) throw new PersonalError("not_found");
}

export async function setConsultationStatus(businessId: string, id: string, status: "OPEN" | "CLOSED") {
  const r = await db.consultationRequest.updateMany({ where: { id, businessId }, data: { status } });
  if (!r.count) throw new PersonalError("not_found");
}

/** Small, privacy-safe glance for the homepage greeting (first name, next appointment, next-haircut hint). */
export async function glance(c: Cust & { firstName?: string | null }, now = new Date()) {
  const [cust, next, visits] = await Promise.all([
    db.customer.findUnique({ where: { id: c.id }, select: { firstName: true, reminderPrefs: true } }),
    db.appointment.findFirst({ where: { customerId: c.id, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: now } }, orderBy: { startsAt: "asc" }, select: { startsAt: true, service: { select: { nameHe: true, nameEn: true } } } }),
    db.appointment.findMany({ where: { customerId: c.id, status: "COMPLETED" }, orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
  ]);
  const p = next ? zonedParts(next.startsAt) : null;
  return {
    firstName: cust?.firstName ?? null,
    next: next && p ? { date: dayKey(next.startsAt), time: `${pad(p.hour)}:${pad(p.minute)}`, service: { he: next.service?.nameHe ?? "", en: next.service?.nameEn ?? "" } } : null,
    nextCut: nextCutFrom(visits.map((v) => v.startsAt), parseReminder(cust?.reminderPrefs), !!next, now),
    visits: visits.length,
  };
}
