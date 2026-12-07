import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { zonedParts } from "@/lib/dates";
import { eligible, levelFor, type LoyaltyCfg } from "@/domain/experience";

/**
 * Phase 5 — loyalty & retention on top of the existing club / rewards / VIP infrastructure.
 * Points are a ledger (PointsEntry, unique refKey); every benefit a customer gets becomes a LoyaltyReward that the
 * shop marks as given — exactly like club rewards. Nothing is active until the owner turns it on and writes it.
 * No payments are taken here: memberships and gift cards are activated manually by the owner.
 */
export class LoyaltyError extends Error {}

type Cust = { id: string; businessId: string };
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => { const p = zonedParts(d); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);

async function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let i = 0; ; i++) {
    try { return await db.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (e) { if (i < 4 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") continue; throw e; }
  }
}

/** One qualifying visit per calendar day (same rule as the club): the first completed appointment of the day. */
async function visitDays(customerId: string) {
  const rows = await db.appointment.findMany({ where: { customerId, status: "COMPLETED" }, orderBy: { startsAt: "asc" }, select: { id: true, startsAt: true } });
  const seen = new Map<string, { id: string; startsAt: Date }>();
  for (const r of rows) { const k = dayKey(r.startsAt); if (!seen.has(k)) seen.set(k, r); }
  return [...seen.entries()].map(([day, r]) => ({ day, id: r.id, startsAt: r.startsAt }));
}

async function issue(businessId: string, customerId: string, kind: string, refKey: string, label: string, expiresAt: Date | null) {
  await db.loyaltyReward.createMany({ data: [{ businessId, customerId, kind, refKey, label, expiresAt }], skipDuplicates: true });
}

/** Birthday this year (or next, near the new year) as a day key, from the stored birthday (month + day only). */
export function birthdayWindow(birthday: Date | null, windowDays: number, now = new Date()) {
  if (!birthday) return null;
  const m = birthday.getUTCMonth(), d = birthday.getUTCDate(), y = zonedParts(now).year;
  const cands = [y - 1, y, y + 1].map((yy) => Date.UTC(yy, m, d, 12));
  const today = (() => { const p = zonedParts(now); return Date.UTC(p.year, p.month - 1, p.day, 12); })();
  const near = cands.reduce((a, b) => (Math.abs(b - today) < Math.abs(a - today) ? b : a));
  const diff = Math.round((near - today) / DAY);
  return { year: new Date(near).getUTCFullYear(), isToday: diff === 0, inWindow: Math.abs(diff) <= windowDays, daysAway: diff };
}

async function activityCount(c: Cust, metric: string, from: Date | null, to: Date | null) {
  const range = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  if (metric === "reviews") return db.review.count({ where: { customerId: c.id, ...(from || to ? { createdAt: range } : {}) } });
  if (metric === "referrals") return db.referral.count({ where: { referrerId: c.id, status: "QUALIFIED", ...(from || to ? { createdAt: range } : {}) } });
  const days = await visitDays(c.id);
  return days.filter((v) => (!from || v.startsAt >= from) && (!to || v.startsAt <= to)).length;
}

/**
 * Earn points for qualifying visits and issue birthday / comeback / challenge rewards the customer is entitled to.
 * Idempotent: every grant has a unique refKey.
 */
export async function syncLoyalty(c: Cust, cfg: LoyaltyCfg, ctx: { vip: boolean; clubVisits: number }, now = new Date()) {
  const days = await visitDays(c.id);
  if (cfg.pointsEnabled && cfg.pointsPerVisit > 0) {
    const earn = days.filter((v) => !cfg.pointsSince || v.day >= cfg.pointsSince);
    if (earn.length) await db.pointsEntry.createMany({ data: earn.map((v) => ({ businessId: c.businessId, customerId: c.id, delta: cfg.pointsPerVisit, reason: "visit", refKey: `visit:${v.id}`, label: v.day })), skipDuplicates: true });
  }
  const exp = cfg.rewardExpiryDays ? new Date(now.getTime() + cfg.rewardExpiryDays * DAY) : null;
  const cust = await db.customer.findUnique({ where: { id: c.id }, select: { birthday: true } });
  const bw = birthdayWindow(cust?.birthday ?? null, cfg.birthdayWindowDays, now);
  if (cfg.birthdayEnabled && cfg.birthdayBenefit && bw?.inWindow) await issue(c.businessId, c.id, "birthday", `birthday:${c.id}:${bw.year}`, cfg.birthdayBenefit, exp);
  if (cfg.comebackEnabled && cfg.comebackBenefit && days.length) {
    const last = days[days.length - 1];
    const upcoming = await db.appointment.count({ where: { customerId: c.id, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: now } } });
    if (!upcoming && now.getTime() - last.startsAt.getTime() >= cfg.comebackAfterDays * DAY) await issue(c.businessId, c.id, "comeback", `comeback:${c.id}:${last.day}`, cfg.comebackBenefit, exp);
  }
  const level = levelFor(ctx.clubVisits, cfg)?.current?.key ?? null;
  const challenges = await db.loyaltyChallenge.findMany({ where: { businessId: c.businessId, active: true } });
  for (const ch of challenges) {
    if (!ch.rewardLabel || (ch.startsAt && ch.startsAt > now) || !eligible(ch.eligibility, { vip: ctx.vip, level, visits: ctx.clubVisits })) continue;
    const progress = await activityCount(c, ch.metric, ch.startsAt, ch.endsAt);
    if (progress >= ch.target) await issue(c.businessId, c.id, "challenge", `challenge:${ch.id}:${c.id}`, `${ch.title}: ${ch.rewardLabel}`, exp);
  }
  return { days: days.length, level };
}

export async function pointsBalance(customerId: string, tx: Prisma.TransactionClient | typeof db = db) {
  const r = await tx.pointsEntry.aggregate({ where: { customerId }, _sum: { delta: true } });
  return r._sum.delta ?? 0;
}

/** Everything MY il.cutzz shows in the club tab for loyalty. Only active, eligible, genuine items. */
export async function loyaltyView(c: Cust, cfg: LoyaltyCfg, ctx: { vip: boolean; clubVisits: number }, now = new Date()) {
  const lvl = levelFor(ctx.clubVisits, cfg);
  const e = { vip: ctx.vip, level: lvl?.current?.key ?? null, visits: ctx.clubVisits };
  const live = (x: { startsAt: Date | null; endsAt: Date | null }) => (!x.startsAt || x.startsAt <= now) && (!x.endsAt || x.endsAt >= now);
  const [entries, offers, claims, challenges, items, membership, plans, cust] = await Promise.all([
    db.pointsEntry.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" } }),
    db.loyaltyOffer.findMany({ where: { businessId: c.businessId, active: true }, orderBy: { createdAt: "desc" } }),
    db.loyaltyOfferClaim.findMany({ where: { customerId: c.id }, select: { offerId: true } }),
    db.loyaltyChallenge.findMany({ where: { businessId: c.businessId, active: true }, orderBy: { createdAt: "desc" } }),
    db.rewardShopItem.findMany({ where: { businessId: c.businessId, active: true }, orderBy: { cost: "asc" } }),
    membershipFor(c, now),
    db.membershipPlan.findMany({ where: { businessId: c.businessId, active: true }, orderBy: { createdAt: "asc" } }),
    db.customer.findUnique({ where: { id: c.id }, select: { birthday: true } }),
  ]);
  const claimed = new Set(claims.map((x) => x.offerId));
  const visibleOffers = offers.filter((o) => live(o) && eligible(o.eligibility, e));
  const counts = new Map((await db.loyaltyOfferClaim.groupBy({ by: ["offerId"], where: { offerId: { in: visibleOffers.filter((o) => o.capacity != null).map((o) => o.id) } }, _count: { _all: true } })).map((g) => [g.offerId, g._count._all]));
  const offerView = (o: (typeof offers)[number]) => ({ id: o.id, kind: o.kind, title: o.title, description: o.description, conditions: o.conditions, startsAt: o.startsAt ? dayKey(o.startsAt) : null, endsAt: o.endsAt ? dayKey(o.endsAt) : null, serviceId: o.serviceId, claimed: claimed.has(o.id), remaining: o.capacity == null ? null : Math.max(0, o.capacity - (counts.get(o.id) ?? 0)) });
  const balance = entries.reduce((a, x) => a + x.delta, 0);
  const bw = birthdayWindow(cust?.birthday ?? null, cfg.birthdayWindowDays, now);
  const chView = [];
  for (const ch of challenges) {
    if (!live(ch) && !(ch.startsAt && ch.startsAt > now) ) continue;
    if (!eligible(ch.eligibility, e)) continue;
    const started = !ch.startsAt || ch.startsAt <= now;
    chView.push({ id: ch.id, title: ch.title, description: ch.description, metric: ch.metric, target: ch.target, progress: started ? Math.min(ch.target, await activityCount(c, ch.metric, ch.startsAt, ch.endsAt)) : 0, rewardLabel: ch.rewardLabel, startsAt: ch.startsAt ? dayKey(ch.startsAt) : null, endsAt: ch.endsAt ? dayKey(ch.endsAt) : null, started });
  }
  return {
    points: cfg.pointsEnabled ? {
      balance, perVisit: cfg.pointsPerVisit,
      earned: entries.filter((x) => x.delta > 0).reduce((a, x) => a + x.delta, 0),
      redeemed: -entries.filter((x) => x.reason === "redeem").reduce((a, x) => a + x.delta, 0),
      history: entries.slice(0, 15).map((x) => ({ delta: x.delta, reason: x.reason, label: x.label, date: dayKey(x.createdAt) })),
    } : null,
    level: lvl ? { ...lvl, benefits: lvl.current ? cfg.levels[lvl.current.key as "silver"].benefits : [], visits: ctx.clubVisits } : null,
    birthday: cfg.birthdayEnabled ? { set: !!cust?.birthday, date: cust?.birthday ? `${pad(cust.birthday.getUTCMonth() + 1)}-${pad(cust.birthday.getUTCDate())}` : null, today: !!bw?.isToday, inWindow: !!bw?.inWindow, benefit: cfg.birthdayBenefit || null } : null,
    comeback: cfg.comebackEnabled && cfg.comebackBenefit ? { afterDays: cfg.comebackAfterDays } : null,
    offers: visibleOffers.filter((o) => o.kind !== "drop").map(offerView),
    drops: visibleOffers.filter((o) => o.kind === "drop").map(offerView),
    challenges: chView,
    shop: cfg.pointsEnabled ? items.map((i) => ({ id: i.id, title: i.title, description: i.description, cost: i.cost, stock: i.stock, affordable: balance >= i.cost && (i.stock == null || i.stock > 0) })) : [],
    membership,
    plans: membership ? [] : plans.map((p) => ({ id: p.id, name: p.name, monthlyPrice: p.monthlyPrice, haircutsPerMonth: p.haircutsPerMonth, durationMonths: p.durationMonths, benefits: p.benefits, renewal: p.renewal, cancellation: p.cancellation })),
  };
}

/** Claim a personal offer / drop: eligibility, dates and real remaining capacity are checked inside one transaction. */
export async function claimOffer(c: Cust, offerId: unknown, ctx: { vip: boolean; level: string | null; visits: number }, rewardExpiryDays: number, now = new Date()) {
  if (typeof offerId !== "string") throw new LoyaltyError("not_found");
  return serializable(async (tx) => {
    const o = await tx.loyaltyOffer.findFirst({ where: { id: offerId, businessId: c.businessId, active: true } });
    if (!o || (o.startsAt && o.startsAt > now) || (o.endsAt && o.endsAt < now)) throw new LoyaltyError("not_found");
    if (!eligible(o.eligibility, ctx)) throw new LoyaltyError("not_eligible");
    if (await tx.loyaltyOfferClaim.findUnique({ where: { offerId_customerId: { offerId: o.id, customerId: c.id } } })) throw new LoyaltyError("already");
    if (o.capacity != null && (await tx.loyaltyOfferClaim.count({ where: { offerId: o.id } })) >= o.capacity) throw new LoyaltyError("sold_out");
    await tx.loyaltyOfferClaim.create({ data: { businessId: c.businessId, offerId: o.id, customerId: c.id } });
    const expiresAt = o.endsAt ?? (rewardExpiryDays ? new Date(now.getTime() + rewardExpiryDays * DAY) : null);
    await tx.loyaltyReward.create({ data: { businessId: c.businessId, customerId: c.id, kind: o.kind === "drop" ? "drop" : "offer", refKey: `offer:${o.id}:${c.id}`, label: o.title, expiresAt } });
    return { ok: true };
  });
}

/**
 * Rewards shop: points are checked and deducted atomically (SERIALIZABLE). The client's nonce makes a double tap
 * (or a retried request) a no-op instead of a second redemption.
 */
export async function redeemShopItem(c: Cust, itemId: unknown, nonce: unknown, rewardExpiryDays: number, now = new Date()) {
  if (typeof itemId !== "string") throw new LoyaltyError("not_found");
  const n = typeof nonce === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(nonce) ? nonce : randomBytes(9).toString("base64url");
  const refKey = `redeem:${c.id}:${n}`;
  try {
    return await serializable(async (tx) => {
      if (await tx.pointsEntry.findUnique({ where: { refKey } })) return { ok: true, duplicate: true, balance: await pointsBalance(c.id, tx) };
      const item = await tx.rewardShopItem.findFirst({ where: { id: itemId, businessId: c.businessId, active: true } });
      if (!item) throw new LoyaltyError("not_found");
      if (item.stock != null && item.stock <= 0) throw new LoyaltyError("sold_out");
      const balance = await pointsBalance(c.id, tx);
      if (balance < item.cost) throw new LoyaltyError("points");
      await tx.pointsEntry.create({ data: { businessId: c.businessId, customerId: c.id, delta: -item.cost, reason: "redeem", refKey, label: item.title } });
      if (item.stock != null) { const u = await tx.rewardShopItem.updateMany({ where: { id: item.id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } }); if (!u.count) throw new LoyaltyError("sold_out"); }
      await tx.loyaltyReward.create({ data: { businessId: c.businessId, customerId: c.id, kind: "shop", refKey: `shop:${c.id}:${n}`, label: item.title, expiresAt: rewardExpiryDays ? new Date(now.getTime() + rewardExpiryDays * DAY) : null } });
      return { ok: true, duplicate: false, balance: balance - item.cost };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: true, duplicate: true, balance: await pointsBalance(c.id) };
    throw e;
  }
}

/** Voluntary birthday (month + day; the year is optional and not needed). */
export async function setBirthday(c: Cust, value: unknown) {
  if (value === null || value === "") { await db.customer.update({ where: { id: c.id }, data: { birthday: null } }); return null; }
  const m = typeof value === "string" ? /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) throw new LoyaltyError("invalid");
  const y = m[1] ? Number(m[1]) : 2000, mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d, 12));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1900) throw new LoyaltyError("invalid");
  await db.customer.update({ where: { id: c.id }, data: { birthday: dt } });
  return `${m[2]}-${m[3]}`;
}

/** Active membership + remaining haircuts this calendar month (completed visits with an included service). */
export async function membershipFor(c: Cust, now = new Date()) {
  const m = await db.customerMembership.findFirst({ where: { customerId: c.id, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gte: now } }] }, orderBy: { startsAt: "desc" } });
  if (!m) return null;
  const plan = await db.membershipPlan.findUnique({ where: { id: m.planId } });
  if (!plan) return null;
  const p = zonedParts(now);
  const from = new Date(Date.UTC(p.year, p.month - 1, 1) - 3 * 3600_000), to = new Date(Date.UTC(p.year, p.month, 1) - 2 * 3600_000);
  const used = await db.appointment.count({ where: { customerId: c.id, status: "COMPLETED", startsAt: { gte: from < m.startsAt ? m.startsAt : from, lt: to }, ...(plan.serviceIds.length ? { serviceId: { in: plan.serviceIds } } : {}) } });
  return { plan: { name: plan.name, haircutsPerMonth: plan.haircutsPerMonth, benefits: plan.benefits }, since: dayKey(m.startsAt), until: m.endsAt ? dayKey(m.endsAt) : null, used, remaining: Math.max(0, plan.haircutsPerMonth - used) };
}

// ───────── Owner side ─────────

const dateOrNull = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.length === 10 ? `${v}T00:00:00+02:00` : v) : null);
const ELIG = /^(all|vip|level:(silver|gold|black)|visits:\d{1,4})$/;

export async function saveOffer(businessId: string, input: Record<string, unknown>) {
  const title = txt(input.title, 80);
  if (!title) throw new LoyaltyError("title");
  const data = {
    kind: input.kind === "drop" ? "drop" : "offer", title, description: txt(input.description, 400), conditions: txt(input.conditions, 300),
    eligibility: typeof input.eligibility === "string" && ELIG.test(input.eligibility) ? input.eligibility : "all",
    startsAt: dateOrNull(input.startsAt), endsAt: dateOrNull(input.endsAt) ? new Date(dateOrNull(input.endsAt)!.getTime() + DAY - 1000) : null,
    capacity: Number.isInteger(Number(input.capacity)) && Number(input.capacity) > 0 && String(input.capacity) !== "" ? Number(input.capacity) : null,
    serviceId: txt(input.serviceId, 40), active: input.active === true,
  };
  if (typeof input.id === "string" && input.id) { const r = await db.loyaltyOffer.updateMany({ where: { id: input.id, businessId }, data }); if (!r.count) throw new LoyaltyError("not_found"); return input.id; }
  return (await db.loyaltyOffer.create({ data: { businessId, ...data } })).id;
}

export async function saveChallenge(businessId: string, input: Record<string, unknown>) {
  const title = txt(input.title, 80);
  if (!title) throw new LoyaltyError("title");
  const target = Number(input.target);
  const data = {
    title, description: txt(input.description, 400), rewardLabel: txt(input.rewardLabel, 120),
    eligibility: typeof input.eligibility === "string" && ELIG.test(input.eligibility) ? input.eligibility : "all",
    metric: ["visits", "reviews", "referrals"].includes(String(input.metric)) ? String(input.metric) : "visits",
    target: Number.isInteger(target) && target >= 1 && target <= 100 ? target : 3,
    startsAt: dateOrNull(input.startsAt), endsAt: dateOrNull(input.endsAt) ? new Date(dateOrNull(input.endsAt)!.getTime() + DAY - 1000) : null, active: input.active === true,
  };
  if (typeof input.id === "string" && input.id) { const r = await db.loyaltyChallenge.updateMany({ where: { id: input.id, businessId }, data }); if (!r.count) throw new LoyaltyError("not_found"); return input.id; }
  return (await db.loyaltyChallenge.create({ data: { businessId, ...data } })).id;
}

export async function saveShopItem(businessId: string, input: Record<string, unknown>) {
  const title = txt(input.title, 80), cost = Number(input.cost);
  if (!title) throw new LoyaltyError("title");
  if (!Number.isInteger(cost) || cost < 1 || cost > 100000) throw new LoyaltyError("cost");
  const stock = String(input.stock ?? "") === "" ? null : Number(input.stock);
  const data = { title, description: txt(input.description, 300), cost, stock: stock != null && Number.isInteger(stock) && stock >= 0 ? stock : null, active: input.active === true };
  if (typeof input.id === "string" && input.id) { const r = await db.rewardShopItem.updateMany({ where: { id: input.id, businessId }, data }); if (!r.count) throw new LoyaltyError("not_found"); return input.id; }
  return (await db.rewardShopItem.create({ data: { businessId, ...data } })).id;
}

export async function savePlan(businessId: string, input: Record<string, unknown>) {
  const name = txt(input.name, 80);
  if (!name) throw new LoyaltyError("title");
  const price = String(input.monthlyPrice ?? "") === "" ? null : Number(input.monthlyPrice);
  const per = Number(input.haircutsPerMonth), dur = String(input.durationMonths ?? "") === "" ? null : Number(input.durationMonths);
  const svc = Array.isArray(input.serviceIds) ? input.serviceIds.filter((x): x is string => typeof x === "string") : [];
  const real = svc.length ? (await db.service.findMany({ where: { businessId, id: { in: svc } }, select: { id: true } })).map((s) => s.id) : [];
  const data = {
    name, monthlyPrice: price != null && Number.isInteger(price) && price >= 0 ? price : null, serviceIds: real,
    haircutsPerMonth: Number.isInteger(per) && per >= 1 && per <= 31 ? per : 1, durationMonths: dur != null && Number.isInteger(dur) && dur >= 1 ? dur : null,
    renewal: txt(input.renewal, 300), cancellation: txt(input.cancellation, 300),
    benefits: (Array.isArray(input.benefits) ? input.benefits : []).map((b) => txt(b, 120)).filter((b): b is string => !!b).slice(0, 6), active: input.active === true,
  };
  if (typeof input.id === "string" && input.id) { const r = await db.membershipPlan.updateMany({ where: { id: input.id, businessId }, data }); if (!r.count) throw new LoyaltyError("not_found"); return input.id; }
  return (await db.membershipPlan.create({ data: { businessId, ...data } })).id;
}

/** Owner activates a membership after payment at the shop (no online billing). */
export async function activateMembership(user: { id: string; businessId: string }, customerId: string, planId: string, now = new Date()) {
  const [c, plan] = await Promise.all([db.customer.findFirst({ where: { id: customerId, businessId: user.businessId } }), db.membershipPlan.findFirst({ where: { id: planId, businessId: user.businessId } })]);
  if (!c || !plan) throw new LoyaltyError("not_found");
  await db.customerMembership.updateMany({ where: { customerId, status: "ACTIVE" }, data: { status: "ENDED", endsAt: now } });
  const endsAt = plan.durationMonths ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + plan.durationMonths, now.getUTCDate(), 21, 59)) : null;
  return db.customerMembership.create({ data: { businessId: user.businessId, customerId, planId, startsAt: now, endsAt, createdById: user.id } });
}

export async function endMembership(businessId: string, customerId: string, now = new Date()) {
  await db.customerMembership.updateMany({ where: { businessId, customerId, status: "ACTIVE" }, data: { status: "ENDED", endsAt: now } });
}

/** Manual points correction by the owner (positive or negative), recorded in the ledger. */
export async function adjustPoints(user: { id: string; businessId: string }, customerId: string, delta: number, label: string) {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) throw new LoyaltyError("invalid");
  const c = await db.customer.findFirst({ where: { id: customerId, businessId: user.businessId }, select: { id: true } });
  if (!c) throw new LoyaltyError("not_found");
  return db.pointsEntry.create({ data: { businessId: user.businessId, customerId, delta, reason: "adjust", refKey: `adjust:${randomBytes(9).toString("hex")}`, label: txt(label, 80) ?? "תיקון ידני" } });
}
