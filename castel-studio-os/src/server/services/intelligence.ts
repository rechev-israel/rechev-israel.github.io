import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { addMonths, monthKey, startOfMonth, zonedDate, zonedParts } from "@/lib/dates";
import { GOAL_METRICS, businessScore, dueCustomers, goalProgress, moneyLeaks, periodStats, radar, rootCause, weekdayLoad, type GoalMetric, type IAppt } from "@/domain/intelligence";

/** Everything here reads real records only; empty data shows as "not enough data", never as an invented number. */
export class IntelError extends Error {}
const DAY = 86400_000;

export async function loadAppts(businessId: string, from: Date, to: Date): Promise<IAppt[]> {
  const rows = await db.appointment.findMany({
    where: { businessId, startsAt: { gte: from, lt: to } },
    select: { id: true, startsAt: true, createdAt: true, cancelledAt: true, status: true, price: true, customerId: true, cancelReason: true, source: true, paymentStatus: true, service: { select: { nameHe: true, price: true } } },
  });
  return rows.map((r) => ({
    id: r.id, startsAt: r.startsAt, createdAt: r.createdAt, cancelledAt: r.cancelledAt, status: r.status, customerId: r.customerId, cancelReason: r.cancelReason, source: r.source, paymentStatus: r.paymentStatus,
    revenue: Number(r.price ?? r.service?.price ?? 0), service: r.service?.nameHe ?? "—",
  }));
}

const monthRange = (ym: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) throw new IntelError("bad_month");
  return { from: zonedDate(+m[1], +m[2], 1), to: zonedDate(+m[1], +m[2] + 1, 1) };
};

async function returningIn(businessId: string, appts: IAppt[], from: Date, to: Date) {
  const ids = [...new Set(appts.filter((a) => a.status === "COMPLETED" && a.startsAt >= from && a.startsAt < to && a.customerId).map((a) => a.customerId!))];
  if (!ids.length) return { customers: 0, returning: 0 };
  const before = await db.appointment.groupBy({ by: ["customerId"], where: { businessId, customerId: { in: ids }, status: "COMPLETED", startsAt: { lt: from } }, _count: true });
  const prior = new Set(before.map((b) => b.customerId));
  const twice = new Set(ids.filter((id) => appts.filter((a) => a.customerId === id && a.status === "COMPLETED" && a.startsAt >= from && a.startsAt < to).length >= 2));
  return { customers: ids.length, returning: ids.filter((id) => prior.has(id) || twice.has(id)).length };
}

async function monthActuals(businessId: string, ym: string) {
  const { from, to } = monthRange(ym);
  const appts = await loadAppts(businessId, from, to);
  const s = periodStats(appts, from, to);
  const newCustomers = await db.customer.count({ where: { businessId, createdAt: { gte: from, lt: to } } });
  return { stats: s, actual: { revenue: s.revenue, visits: s.completed, newCustomers, noShowRate: s.noShowRate } as Record<GoalMetric, number | null> };
}

/** The whole hub in one pass (owner/manager only — finance data). */
export async function intelligenceHub(businessId: string, now = new Date()) {
  const from180 = new Date(now.getTime() - 180 * DAY), to14 = new Date(now.getTime() + 14 * DAY);
  const appts = await loadAppts(businessId, from180, to14);
  const d30 = new Date(now.getTime() - 30 * DAY), d60 = new Date(now.getTime() - 60 * DAY), d90 = new Date(now.getTime() - 90 * DAY), d56 = new Date(now.getTime() - 56 * DAY);
  const cur = periodStats(appts, d30, now), prev = periodStats(appts, d60, d30), q = periodStats(appts, d90, now);
  const settings = await db.bookingSettings.findUnique({ where: { businessId } });
  const lateHours = Math.max(1, Math.round((settings?.cancelNoticeMin ?? 180) / 60));
  const [returning, reviewAgg, waitlist, openSupport, openConsult, pendingTransfers, unconfirmed, ym] = await Promise.all([
    returningIn(businessId, appts, d90, now),
    db.review.aggregate({ where: { businessId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true }),
    db.waitlistEntry.count({ where: { businessId, status: "ACTIVE" } }),
    db.supportRequest.count({ where: { businessId, status: "OPEN" } }),
    db.consultationRequest.count({ where: { businessId, status: "OPEN" } }),
    db.appointmentTransfer.count({ where: { businessId, status: "PENDING" } }),
    db.appointment.count({ where: { businessId, status: "SCHEDULED", startsAt: { gte: now } } }),
    Promise.resolve(monthKey(now)),
  ]);
  const due = dueCustomers(appts, now);
  const dueNames = due.length ? await db.customer.findMany({ where: { id: { in: due.slice(0, 12).map((d) => d.customerId) } }, select: { id: true, firstName: true, lastName: true, phone: true } }) : [];
  const goals = await db.businessGoal.findMany({ where: { businessId, month: ym } });
  const { actual } = await monthActuals(businessId, ym);
  const load = weekdayLoad(appts, d56, now);
  const openDays = load.filter((l) => l.perWeek > 0);
  return {
    cur, prev, q,
    radar: radar(appts, now),
    leaks: moneyLeaks(appts, d90, now, lateHours),
    causes: rootCause(appts, d90, now),
    due: due.slice(0, 12).map((d) => ({ ...d, customer: dueNames.find((c) => c.id === d.customerId) ?? null })),
    dueCount: due.length,
    dueValue: due.reduce((s, d) => s + d.avgTicket, 0),
    load,
    quietDays: openDays.length >= 2 ? [...openDays].sort((a, b) => a.perWeek - b.perWeek).slice(0, 2) : [],
    waitlist,
    score: businessScore(cur.total >= 5 ? q : cur, periodStats(appts, new Date(now.getTime() - 180 * DAY), d90), returning, { count: reviewAgg._count, avg: reviewAgg._avg.rating }),
    goals: GOAL_METRICS.map((metric) => { const g = goals.find((x) => x.metric === metric); return { metric, target: g?.target ?? null, actual: actual[metric], ...(g ? goalProgress(metric, g.target, actual[metric]) : { pct: null, met: false }) }; }),
    month: ym,
    focus: { unconfirmed, openSupport, openConsult, pendingTransfers, waitlist },
    lateHours,
    baseline: { visitsPerMonth: q.completed / 3, avgTicket: q.avgTicket ?? 0, avgDurationMin: Math.round((await db.service.aggregate({ where: { businessId, isActive: true }, _avg: { durationMin: true } }))._avg.durationMin ?? 30) },
  };
}

/** Time machine: two calendar months side by side. */
export async function compareMonths(businessId: string, a: string, b: string) {
  const [A, B] = await Promise.all([monthActuals(businessId, a), monthActuals(businessId, b)]);
  return { a: { month: a, ...A.stats, newCustomers: A.actual.newCustomers }, b: { month: b, ...B.stats, newCustomers: B.actual.newCustomers } };
}
export const recentMonths = (n = 12, now = new Date()) => Array.from({ length: n }, (_, i) => monthKey(addMonths(startOfMonth(now), -i)));

export async function saveGoal(businessId: string, month: unknown, metric: unknown, target: unknown) {
  if (typeof month !== "string" || !/^\d{4}-\d{2}$/.test(month)) throw new IntelError("bad_month");
  if (!GOAL_METRICS.includes(metric as GoalMetric)) throw new IntelError("bad_metric");
  const t = Number(target);
  if (target === "" || target === null || target === undefined) { await db.businessGoal.deleteMany({ where: { businessId, month, metric: metric as string } }); return null; }
  if (!Number.isFinite(t) || t <= 0 || t > 10_000_000) throw new IntelError("bad_target");
  return db.businessGoal.upsert({ where: { businessId_month_metric: { businessId, month, metric: metric as string } }, create: { businessId, month, metric: metric as string, target: t }, update: { target: t } });
}

// ───────── market intelligence (manual, with source + date) ─────────
export const MARKET_KINDS = ["competitor", "price", "trend", "other"] as const;
export async function addMarketEntry(businessId: string, userId: string, input: { kind?: unknown; subject?: unknown; detail?: unknown; price?: unknown; source?: unknown; observedAt?: unknown }) {
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const kind = MARKET_KINDS.includes(input.kind as never) ? (input.kind as string) : null;
  const subject = s(input.subject, 120), source = s(input.source, 300);
  if (!kind || !subject) throw new IntelError("bad_entry");
  if (!source) throw new IntelError("no_source"); // every entry must say where it came from
  const observedAt = typeof input.observedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.observedAt) ? new Date(`${input.observedAt}T12:00:00Z`) : null;
  if (!observedAt || observedAt.getTime() > Date.now() + DAY) throw new IntelError("bad_date");
  const price = input.price === "" || input.price === undefined || input.price === null ? null : Number(input.price);
  if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) throw new IntelError("bad_price");
  return db.marketEntry.create({ data: { businessId, kind, subject, detail: s(input.detail, 1000), price, source, observedAt, createdBy: userId } });
}
export async function deleteMarketEntry(businessId: string, id: unknown) {
  if (typeof id !== "string") throw new IntelError("not_found");
  const r = await db.marketEntry.deleteMany({ where: { id, businessId } });
  if (!r.count) throw new IntelError("not_found");
}

// ───────── website intelligence (anonymous counts) ─────────
export const SITE_EVENTS = ["page_view", "book_open", "book_service", "book_time", "book_details", "book_done", "my_open", "help_ask", "poll_vote", "story_open", "wa_click", "call_click"] as const;
const PATHS = /^\/(?:[a-z-]{1,20}\/?)?$/;
export async function recordSiteEvent(businessId: string, name: unknown, path: unknown, now = new Date()) {
  if (!SITE_EVENTS.includes(name as never)) throw new IntelError("bad_event");
  const p = typeof path === "string" && PATHS.test(path) ? (path.endsWith("/") || path === "/" ? path : `${path}/`) : "/other";
  const z = zonedParts(now);
  const day = `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`;
  await db.siteEvent.upsert({ where: { businessId_day_name_path: { businessId, day, name: name as string, path: p } }, create: { businessId, day, name: name as string, path: p, count: 1 }, update: { count: { increment: 1 } } });
}
export async function siteFunnel(businessId: string, days = 30, now = new Date()) {
  const z = zonedParts(new Date(now.getTime() - days * DAY));
  const since = `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`;
  const rows = await db.siteEvent.findMany({ where: { businessId, day: { gte: since } } });
  const by = (n: string) => rows.filter((r) => r.name === n).reduce((s, r) => s + r.count, 0);
  const pages = new Map<string, number>();
  for (const r of rows) if (r.name === "page_view") pages.set(r.path, (pages.get(r.path) ?? 0) + r.count);
  const daily = new Map<string, number>();
  for (const r of rows) if (r.name === "page_view") daily.set(r.day, (daily.get(r.day) ?? 0) + r.count);
  return {
    since,
    funnel: (["page_view", "book_open", "book_service", "book_time", "book_details", "book_done"] as const).map((k) => ({ step: k, count: by(k) })),
    pages: [...pages.entries()].map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count),
    daily: [...daily.entries()].sort().map(([day, count]) => ({ day, count })),
    other: (["my_open", "help_ask", "poll_vote", "story_open", "wa_click", "call_click"] as const).map((k) => ({ name: k, count: by(k) })),
    total: rows.reduce((s, r) => s + r.count, 0),
  };
}

// ───────── consenting visitors (site's own first-party cookie, only after "accept") ─────────
/** Furthest booking step for each event (0 = browsing). */
export const VISIT_STEP: Record<string, number> = { book_open: 1, book_service: 2, book_time: 3, book_details: 4, book_done: 5 };
const VID = /^[a-z0-9]{16,40}$/;
const dayKey = (d: Date) => { const z = zonedParts(d); return `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`; };
/** The raw cookie id is never stored — only this one-way hash. */
export const visitorHash = (businessId: string, vid: string) => createHash("sha256").update(`site|${businessId}|${vid}`).digest("hex");

export async function recordVisitorEvent(businessId: string, vid: unknown, name: unknown, now = new Date()) {
  if (typeof vid !== "string" || !VID.test(vid)) throw new IntelError("bad_visitor");
  if (!SITE_EVENTS.includes(name as never)) throw new IntelError("bad_event");
  const h = visitorHash(businessId, vid), day = dayKey(now), step = VISIT_STEP[name as string] ?? 0;
  const prev = await db.siteVisitor.findUnique({ where: { businessId_visitorHash: { businessId, visitorHash: h } } });
  const returning = !!prev && prev.firstDay < day;
  if (!prev) await db.siteVisitor.create({ data: { businessId, visitorHash: h, firstDay: day, lastDay: day } }).catch(() => undefined);
  else if (prev.lastDay !== day) await db.siteVisitor.update({ where: { id: prev.id }, data: { lastDay: day, days: { increment: 1 } } });
  const visit = await db.siteVisit.upsert({ where: { businessId_day_visitorHash: { businessId, day, visitorHash: h } }, create: { businessId, day, visitorHash: h, step, events: 1, returning }, update: { events: { increment: 1 } } });
  if (step > visit.step) await db.siteVisit.update({ where: { id: visit.id }, data: { step } });
}

/** Visitors who accepted cookies: unique people, new vs returning, and where each one stopped on the way to booking. */
export async function visitorStats(businessId: string, days = 30, now = new Date()) {
  const since = dayKey(new Date(now.getTime() - days * DAY)), weekAgo = dayKey(new Date(now.getTime() - 7 * DAY));
  const visits = await db.siteVisit.findMany({ where: { businessId, day: { gte: since } }, select: { day: true, visitorHash: true, step: true, returning: true } });
  const people = new Map<string, { step: number; days: number; returning: boolean; week: boolean }>();
  for (const v of visits) {
    const p = people.get(v.visitorHash) ?? { step: 0, days: 0, returning: false, week: false };
    p.step = Math.max(p.step, v.step); p.days += 1; p.returning ||= v.returning; p.week ||= v.day >= weekAgo;
    people.set(v.visitorHash, p);
  }
  const all = [...people.values()];
  const stoppedAt = [0, 1, 2, 3, 4, 5].map((s) => ({ step: s, count: all.filter((p) => p.step === s).length }));
  return {
    since, unique: all.length, week: all.filter((p) => p.week).length,
    returning: all.filter((p) => p.returning || p.days > 1).length,
    booked: all.filter((p) => p.step === 5).length,
    startedBooking: all.filter((p) => p.step >= 1).length,
    stoppedAt,
  };
}

// ───────── system health (live checks, nothing simulated) ─────────
export async function healthChecks(businessId: string) {
  const SITE = "https://remarkable-sfogliatella-b3c7b4.netlify.app";
  const timed = async (fn: () => Promise<unknown>) => { const t = Date.now(); try { await fn(); return { ok: true, ms: Date.now() - t }; } catch (e) { return { ok: false, ms: Date.now() - t, err: String(e).slice(0, 120) }; } };
  const fetchOk = (u: string) => async () => { const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; };
  const [dbc, site, siteVer, booking, push, lastNotif, lastBooking] = await Promise.all([
    timed(() => db.$queryRaw`SELECT 1`),
    timed(fetchOk(SITE + "/")),
    fetch(SITE + "/version.json", { cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ v?: string } | null>,
    db.bookingSettings.findUnique({ where: { businessId }, select: { enabled: true } }),
    db.pushSubscription.count({ where: { businessId } }).catch(() => 0),
    db.notification.findFirst({ where: { businessId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.appointment.findFirst({ where: { businessId, source: { in: ["ONLINE", "online"] } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  return { db: dbc, site, siteVersion: siteVer?.v ?? null, bookingOpen: booking?.enabled ?? false, pushDevices: push, lastNotification: lastNotif?.createdAt ?? null, lastOnlineBooking: lastBooking?.createdAt ?? null };
}
