/**
 * Business intelligence for il.cutzz — pure functions over the shop's real appointments.
 * No invented numbers: every figure is computed from records, and anything that depends on an
 * assumption (the Decision Lab) takes that assumption from the owner and says so.
 */
import { zonedParts } from "@/lib/dates";

export type IAppt = {
  id: string;
  startsAt: Date;
  createdAt: Date;
  cancelledAt: Date | null;
  status: "SCHEDULED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  revenue: number; // appointment price, or the service price when the appointment has none
  service: string;
  customerId: string | null;
  cancelReason: string | null;
  source: string;
  paymentStatus: string;
};

const DAY = 86400_000;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const round = (n: number) => Math.round(n);
const inRange = (d: Date, from: Date, to: Date) => d >= from && d < to;

export function periodStats(appts: IAppt[], from: Date, to: Date) {
  const inP = appts.filter((a) => inRange(a.startsAt, from, to));
  const completed = inP.filter((a) => a.status === "COMPLETED");
  const cancelled = inP.filter((a) => a.status === "CANCELLED");
  const noShow = inP.filter((a) => a.status === "NO_SHOW");
  const booked = inP.filter((a) => a.status !== "CANCELLED");
  const revenue = completed.reduce((s, a) => s + a.revenue, 0);
  const byService = new Map<string, { visits: number; revenue: number }>();
  for (const a of completed) { const r = byService.get(a.service) ?? { visits: 0, revenue: 0 }; r.visits++; r.revenue += a.revenue; byService.set(a.service, r); }
  return {
    total: inP.length,
    booked: booked.length,
    completed: completed.length,
    cancelled: cancelled.length,
    noShow: noShow.length,
    revenue: round(revenue),
    avgTicket: completed.length ? round(revenue / completed.length) : null,
    cancelRate: pct(cancelled.length, inP.length),
    noShowRate: pct(noShow.length, inP.length - cancelled.length),
    customers: new Set(completed.map((a) => a.customerId).filter(Boolean)).size,
    byService: [...byService.entries()].map(([service, v]) => ({ service, visits: v.visits, revenue: round(v.revenue) })).sort((a, b) => b.revenue - a.revenue),
  };
}
export type PeriodStats = ReturnType<typeof periodStats>;

export type Signal = { key: "bookings" | "cancellations" | "noShows" | "revenue" | "upcoming"; current: number; baseline: number; changePct: number; direction: "up" | "down"; good: boolean };

/**
 * Radar: the last 7 days against the average of the 4 weeks before them. A signal fires only when the
 * baseline is meaningful (≥ 3 per week) and the change is at least 30%.
 */
export function radar(appts: IAppt[], now = new Date()): Signal[] {
  const weekAgo = new Date(now.getTime() - 7 * DAY), base0 = new Date(now.getTime() - 35 * DAY);
  const count = (f: (a: IAppt) => boolean, from: Date, to: Date, by: (a: IAppt) => Date) => appts.filter((a) => f(a) && inRange(by(a), from, to)).length;
  const sum = (from: Date, to: Date) => appts.filter((a) => a.status === "COMPLETED" && inRange(a.startsAt, from, to)).reduce((s, a) => s + a.revenue, 0);
  const metrics: { key: Signal["key"]; cur: number; base: number; goodWhenUp: boolean }[] = [
    { key: "bookings", cur: count(() => true, weekAgo, now, (a) => a.createdAt), base: count(() => true, base0, weekAgo, (a) => a.createdAt) / 4, goodWhenUp: true },
    { key: "cancellations", cur: count((a) => a.status === "CANCELLED", weekAgo, now, (a) => a.cancelledAt ?? a.startsAt), base: count((a) => a.status === "CANCELLED", base0, weekAgo, (a) => a.cancelledAt ?? a.startsAt) / 4, goodWhenUp: false },
    { key: "noShows", cur: count((a) => a.status === "NO_SHOW", weekAgo, now, (a) => a.startsAt), base: count((a) => a.status === "NO_SHOW", base0, weekAgo, (a) => a.startsAt) / 4, goodWhenUp: false },
    { key: "revenue", cur: sum(weekAgo, now), base: sum(base0, weekAgo) / 4, goodWhenUp: true },
    { key: "upcoming", cur: count((a) => a.status !== "CANCELLED", now, new Date(now.getTime() + 7 * DAY), (a) => a.startsAt), base: count((a) => a.status !== "CANCELLED", base0, weekAgo, (a) => a.startsAt) / 4, goodWhenUp: true },
  ];
  const out: Signal[] = [];
  for (const m of metrics) {
    const minBase = m.key === "revenue" ? 1 : 3;
    if (m.base < minBase) continue;
    const change = ((m.cur - m.base) / m.base) * 100;
    if (Math.abs(change) < 30) continue;
    const up = change > 0;
    out.push({ key: m.key, current: round(m.cur), baseline: Math.round(m.base * 10) / 10, changePct: round(change), direction: up ? "up" : "down", good: up === m.goodWhenUp });
  }
  return out.sort((a, b) => Number(a.good) - Number(b.good) || Math.abs(b.changePct) - Math.abs(a.changePct));
}

/** Money leaks over a window: no-shows, last-minute cancellations, completed visits still marked unpaid. */
export function moneyLeaks(appts: IAppt[], from: Date, to: Date, lateHours = 24) {
  const inP = appts.filter((a) => inRange(a.startsAt, from, to));
  const noShows = inP.filter((a) => a.status === "NO_SHOW");
  const late = inP.filter((a) => a.status === "CANCELLED" && a.cancelledAt && a.startsAt.getTime() - a.cancelledAt.getTime() < lateHours * 3600_000);
  const unpaid = inP.filter((a) => a.status === "COMPLETED" && a.paymentStatus === "UNPAID");
  const sum = (l: IAppt[]) => round(l.reduce((s, a) => s + a.revenue, 0));
  return {
    noShows: { count: noShows.length, value: sum(noShows) },
    lateCancels: { count: late.length, value: sum(late), hours: lateHours },
    unpaid: { count: unpaid.length, value: sum(unpaid) },
    total: sum(noShows) + sum(late),
  };
}

const HE_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const dayName = (i: number, he: boolean) => (he ? HE_DAYS : EN_DAYS)[i] ?? "";

type Bucket = { key: string; total: number; lost: number; rate: number | null };
function buckets(appts: IAppt[], keyOf: (a: IAppt) => string, order?: string[]): Bucket[] {
  const m = new Map<string, { total: number; lost: number }>();
  for (const a of appts) { const k = keyOf(a); const r = m.get(k) ?? { total: 0, lost: 0 }; r.total++; if (a.status === "CANCELLED" || a.status === "NO_SHOW") r.lost++; m.set(k, r); }
  const rows = [...m.entries()].map(([key, v]) => ({ key, ...v, rate: pct(v.lost, v.total) }));
  return order ? order.filter((k) => m.has(k)).map((k) => rows.find((r) => r.key === k)!) : rows.sort((a, b) => b.lost - a.lost);
}

/** Root cause: where cancellations and no-shows concentrate (day, hour, booking lead time, source, stated reason). */
export function rootCause(appts: IAppt[], from: Date, to: Date) {
  const inP = appts.filter((a) => inRange(a.startsAt, from, to) && a.status !== "SCHEDULED" && a.status !== "CONFIRMED");
  const lead = (a: IAppt) => { const h = (a.startsAt.getTime() - a.createdAt.getTime()) / 3600_000; return h < 24 ? "<24h" : h < 72 ? "1-3d" : h < 168 ? "3-7d" : "7d+"; };
  const hour = (a: IAppt) => { const h = zonedParts(a.startsAt).hour; return h < 12 ? "morning" : h < 16 ? "noon" : h < 19 ? "afternoon" : "evening"; };
  const lost = inP.filter((a) => a.status === "CANCELLED" || a.status === "NO_SHOW");
  const reasons = new Map<string, number>();
  for (const a of lost) { const r = (a.cancelReason ?? "").trim().toLowerCase(); if (r) reasons.set(r, (reasons.get(r) ?? 0) + 1); }
  return {
    lost: lost.length,
    total: inP.length,
    byDay: buckets(inP, (a) => String(zonedParts(a.startsAt).weekday), ["0", "1", "2", "3", "4", "5", "6"]),
    byHour: buckets(inP, hour, ["morning", "noon", "afternoon", "evening"]),
    byLead: buckets(inP, lead, ["<24h", "1-3d", "3-7d", "7d+"]),
    bySource: buckets(inP, (a) => a.source || "—"),
    reasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count).slice(0, 8),
  };
}

/** Customers whose usual gap between visits has passed (≥ 2 completed visits, no upcoming booking). */
export function dueCustomers(appts: IAppt[], now = new Date()) {
  const byC = new Map<string, IAppt[]>();
  for (const a of appts) if (a.customerId) { const l = byC.get(a.customerId) ?? []; l.push(a); byC.set(a.customerId, l); }
  const due: { customerId: string; lastVisit: Date; usualDays: number; overdueDays: number; avgTicket: number }[] = [];
  for (const [customerId, list] of byC) {
    if (list.some((a) => a.startsAt > now && (a.status === "SCHEDULED" || a.status === "CONFIRMED"))) continue;
    const visits = list.filter((a) => a.status === "COMPLETED").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    if (visits.length < 2) continue;
    const gaps = visits.slice(1).map((v, i) => (v.startsAt.getTime() - visits[i].startsAt.getTime()) / DAY);
    const usual = gaps.reduce((s, g) => s + g, 0) / gaps.length;
    const last = visits[visits.length - 1].startsAt;
    const since = (now.getTime() - last.getTime()) / DAY;
    if (since > usual + 3 && since < usual * 4) due.push({ customerId, lastVisit: last, usualDays: round(usual), overdueDays: round(since - usual), avgTicket: round(visits.reduce((s, v) => s + v.revenue, 0) / visits.length) });
  }
  return due.sort((a, b) => b.avgTicket - a.avgTicket || a.overdueDays - b.overdueDays);
}

/** Booked visits per weekday over a window — shows the quietest days to fill. */
export function weekdayLoad(appts: IAppt[], from: Date, to: Date) {
  const weeks = Math.max(1, (to.getTime() - from.getTime()) / (7 * DAY));
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const a of appts) if (a.status !== "CANCELLED" && inRange(a.startsAt, from, to)) c[zonedParts(a.startsAt).weekday]++;
  return c.map((n, d) => ({ day: d, perWeek: Math.round((n / weeks) * 10) / 10 }));
}

export type ScorePart = { key: "reliability" | "retention" | "growth" | "reputation"; score: number | null; detail: string };
/**
 * Business score 0–100: the average of the parts that have enough data. Each part says how it was computed.
 * reliability = 100 − cancel% − no-show% · retention = share of customers who came back in the period ·
 * growth = revenue change vs the previous period (−50%→0, +50%→100) · reputation = average review × 20.
 */
export function businessScore(cur: PeriodStats, prev: PeriodStats, returning: { customers: number; returning: number }, reviews: { count: number; avg: number | null }) {
  const parts: ScorePart[] = [];
  const reliability = cur.total >= 5 ? Math.max(0, Math.min(100, round(100 - (cur.cancelRate ?? 0) - (cur.noShowRate ?? 0)))) : null;
  parts.push({ key: "reliability", score: reliability, detail: `${cur.cancelRate ?? 0}% / ${cur.noShowRate ?? 0}%` });
  const retention = returning.customers >= 5 ? round((returning.returning / returning.customers) * 100) : null;
  parts.push({ key: "retention", score: retention, detail: `${returning.returning}/${returning.customers}` });
  const growthPct = prev.revenue > 0 ? ((cur.revenue - prev.revenue) / prev.revenue) * 100 : null;
  parts.push({ key: "growth", score: growthPct === null ? null : Math.max(0, Math.min(100, round(50 + growthPct))), detail: growthPct === null ? "—" : `${growthPct > 0 ? "+" : ""}${round(growthPct)}%` });
  parts.push({ key: "reputation", score: reviews.count >= 3 && reviews.avg !== null ? round(reviews.avg * 20) : null, detail: reviews.avg === null ? "—" : `${reviews.avg.toFixed(1)}★ · ${reviews.count}` });
  const known = parts.filter((p) => p.score !== null);
  return { score: known.length ? round(known.reduce((s, p) => s + (p.score as number), 0) / known.length) : null, parts };
}

/**
 * Decision Lab: "what if" on top of the real monthly baseline. The owner supplies the assumptions
 * (how many customers a price change would lose, how full extra hours would be); nothing is guessed here.
 */
export function simulate(base: { visitsPerMonth: number; avgTicket: number; avgDurationMin: number }, input: { pricePct: number; lossPct: number; extraHoursWeek: number; fillPct: number }) {
  const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : 0));
  const pricePct = clamp(input.pricePct, -50, 100), lossPct = clamp(input.lossPct, 0, 100), extra = clamp(input.extraHoursWeek, 0, 60), fill = clamp(input.fillPct, 0, 100);
  const current = base.visitsPerMonth * base.avgTicket;
  const ticket = base.avgTicket * (1 + pricePct / 100);
  const visits = base.visitsPerMonth * (1 - lossPct / 100);
  const extraVisits = base.avgDurationMin > 0 ? ((extra * 60) / base.avgDurationMin) * (fill / 100) * 4.33 : 0;
  const projected = (visits + extraVisits) * ticket;
  // Break-even: how many customers a price rise can lose before revenue drops.
  const breakEvenLossPct = pricePct > 0 ? round((1 - 1 / (1 + pricePct / 100)) * 1000) / 10 : null;
  return { current: round(current), projected: round(projected), delta: round(projected - current), visits: round(visits + extraVisits), ticket: round(ticket), extraVisits: round(extraVisits), breakEvenLossPct };
}

export const GOAL_METRICS = ["revenue", "visits", "newCustomers", "noShowRate"] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];
/** Progress toward a monthly goal (noShowRate is "lower is better"). */
export function goalProgress(metric: GoalMetric, target: number, actual: number | null) {
  if (actual === null || target <= 0) return { pct: null, met: false };
  if (metric === "noShowRate") return { pct: actual <= target ? 100 : Math.max(0, round((target / actual) * 100)), met: actual <= target };
  return { pct: Math.min(100, round((actual / target) * 100)), met: actual >= target };
}
