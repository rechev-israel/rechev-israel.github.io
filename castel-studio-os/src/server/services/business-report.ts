import { db } from "@/lib/db";
import { addDays, startOfDay, toLocalInput, zonedDate, zonedParts } from "@/lib/dates";
import { toNumber } from "@/lib/utils";
import { channelReport } from "./acquisition";

/** Owner's business report for a date range. Real rows only. "Collected" = recorded income; "expected" = future bookings, never mixed. */
export type Range = { from: string; to: string };
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export function parseRange(q: { from?: string; to?: string; preset?: string }, now = new Date()): Range & { preset: string } {
  const today = toLocalInput(now, false), back = (n: number) => toLocalInput(addDays(startOfDay(now), -n), false);
  if (isDay(q.from) && isDay(q.to) && q.from <= q.to && (Date.parse(q.to) - Date.parse(q.from)) / 86400_000 <= 366) return { from: q.from, to: q.to, preset: "custom" };
  if (q.preset === "today") return { from: today, to: today, preset: "today" };
  if (q.preset === "week") return { from: back(6), to: today, preset: "week" };
  if (q.preset === "quarter") return { from: back(89), to: today, preset: "quarter" };
  if (q.preset === "year") return { from: back(364), to: today, preset: "year" };
  return { from: back(29), to: today, preset: "month" };
}
const at = (d: string, plus = 0) => { const [y, m, x] = d.split("-").map(Number); return zonedDate(y, m, x + plus); };
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const round = (n: number) => Math.round(n * 100) / 100;

export async function businessReport(businessId: string, r: Range, now = new Date()) {
  const from = at(r.from), to = at(r.to, 1), span = to.getTime() - from.getTime(), prevFrom = new Date(from.getTime() - span);
  const [appts, prev, txs, future, looks, leads, enrolled, campaigns, channels, firstVisits] = await Promise.all([
    db.appointment.findMany({ where: { businessId, startsAt: { gte: from, lt: to } }, select: { id: true, status: true, startsAt: true, endsAt: true, price: true, customerId: true, lookId: true, service: { select: { id: true, nameHe: true, nameEn: true } } } }),
    db.appointment.findMany({ where: { businessId, status: "COMPLETED", startsAt: { gte: prevFrom, lt: from }, customerId: { not: null } }, select: { customerId: true }, distinct: ["customerId"] }),
    db.transaction.findMany({ where: { businessId, kind: "ACTUAL", occurredAt: { gte: from, lt: to } }, select: { type: true, category: true, amount: true, occurredAt: true } }),
    db.appointment.aggregate({ where: { businessId, startsAt: { gte: now }, status: { in: ["SCHEDULED", "CONFIRMED"] } }, _count: true, _sum: { price: true } }),
    db.galleryLook.findMany({ where: { businessId }, select: { id: true, nameHe: true, nameEn: true } }),
    db.lead.findMany({ where: { businessId, kind: "academy", createdAt: { gte: from, lt: to } }, select: { status: true, source: true } }),
    db.enrollment.count({ where: { cohort: { course: { businessId } }, status: { not: "CANCELLED" }, createdAt: { gte: from, lt: to } } }),
    db.campaign.count({ where: { businessId, createdAt: { gte: from, lt: to } } }),
    channelReport(businessId, Math.max(1, Math.round(span / 86400_000)), to < now ? to : now),
    db.appointment.groupBy({ by: ["customerId"], where: { businessId, status: "COMPLETED", customerId: { not: null } }, _min: { startsAt: true } }),
  ]);
  const done = appts.filter((a) => a.status === "COMPLETED");
  const past = appts.filter((a) => a.startsAt < now), by = (s: string) => past.filter((a) => a.status === s).length;
  const income = txs.filter((t) => t.type === "INCOME"), sum = (xs: { amount: unknown }[]) => round(xs.reduce((n, x) => n + toNumber(x.amount as never), 0));
  const customers = new Set(done.map((a) => a.customerId).filter(Boolean) as string[]);
  const first = new Map(firstVisits.map((f) => [f.customerId, f._min.startsAt!]));
  const newCustomers = [...customers].filter((id) => first.get(id)! >= from).length;
  const prevIds = prev.map((p) => p.customerId!);
  const minutes = (a: { startsAt: Date; endsAt: Date }) => (a.endsAt.getTime() - a.startsAt.getTime()) / 60_000;
  const doneValue = round(done.reduce((n, a) => n + toNumber(a.price), 0)), doneMin = done.reduce((n, a) => n + minutes(a), 0);

  const services = new Map<string, { he: string; en: string; count: number; value: number; min: number }>();
  for (const a of done) {
    const k = a.service?.id ?? "", s = services.get(k) ?? { he: a.service?.nameHe ?? "ללא שירות", en: a.service?.nameEn ?? "No service", count: 0, value: 0, min: 0 };
    s.count++; s.value += toNumber(a.price); s.min += minutes(a); services.set(k, s);
  }
  const wanted = appts.filter((a) => a.lookId && a.status !== "CANCELLED").reduce<Record<string, number>>((m, a) => ((m[a.lookId!] = (m[a.lookId!] ?? 0) + 1), m), {});
  const hours = Array.from({ length: 24 }, () => 0), days = Array.from({ length: 7 }, () => 0);
  for (const a of appts) if (a.status !== "CANCELLED") { const z = zonedParts(a.startsAt); hours[z.hour]++; days[z.weekday]++; }

  // Series: per day up to 31 days, per week up to ~6 months, per month above
  const nDays = Math.round(span / 86400_000), unit: "day" | "week" | "month" = nDays <= 31 ? "day" : nDays <= 185 ? "week" : "month";
  const key = (d: Date) => { const s = toLocalInput(d, false); return unit === "month" ? s.slice(0, 7) : unit === "day" ? s : toLocalInput(addDays(startOfDay(d), -zonedParts(d).weekday), false); };
  const series = new Map<string, { key: string; collected: number; completed: number }>();
  for (let d = from; d < to; d = addDays(d, 1)) if (!series.has(key(d))) series.set(key(d), { key: key(d), collected: 0, completed: 0 });
  for (const t of income) { const x = series.get(key(t.occurredAt)); if (x) x.collected = round(x.collected + toNumber(t.amount)); }
  for (const a of done) { const x = series.get(key(a.startsAt)); if (x) x.completed++; }

  return {
    range: r, unit,
    collected: sum(income), expenses: sum(txs.filter((t) => t.type === "EXPENSE")), collectedAcademy: sum(income.filter((t) => t.category === "academy")),
    expected: { count: future._count, value: toNumber(future._sum.price) },
    completed: done.length, completedValue: doneValue, cancelled: by("CANCELLED"), noShow: by("NO_SHOW"),
    cancellationRate: pct(by("CANCELLED"), past.length), noShowRate: pct(by("NO_SHOW"), past.length - by("CANCELLED")),
    avgTicket: done.length ? Math.round(doneValue / done.length) : null,
    perHour: doneMin ? Math.round(doneValue / (doneMin / 60)) : null, workedHours: Math.round(doneMin / 6) / 10,
    customers: customers.size, newCustomers, returningCustomers: customers.size - newCustomers,
    retention: pct(prevIds.filter((id) => customers.has(id)).length, prevIds.length), retentionBase: prevIds.length,
    services: [...services.values()].map((s) => ({ ...s, value: round(s.value), perHour: s.min ? Math.round(s.value / (s.min / 60)) : 0 })).sort((a, b) => b.value - a.value),
    looks: Object.entries(wanted).map(([id, count]) => { const l = looks.find((x) => x.id === id); return { he: l?.nameHe ?? "סגנון שנמחק", en: l?.nameEn || l?.nameHe || "Deleted look", count }; }).sort((a, b) => b.count - a.count),
    hours, days, series: [...series.values()],
    academy: { leads: leads.length, enrolled, conversion: pct(leads.filter((l) => l.status === "ENROLLED").length, leads.length) },
    campaigns, channels,
  };
}
export type BusinessReport = Awaited<ReturnType<typeof businessReport>>;

export function reportRows(r: BusinessReport): (string | number | null)[][] {
  const o: (string | number | null)[][] = [
    ["סיכום", "הכנסה שנגבתה", r.collected], ["סיכום", "מתוכה אקדמיה", r.collectedAcademy], ["סיכום", "הוצאות", r.expenses], ["צפי", "שווי תורים עתידיים", r.expected.value], ["צפי", "תורים עתידיים", r.expected.count],
    ["תורים", "הושלמו", r.completed], ["תורים", "בוטלו", r.cancelled], ["תורים", "לא הגיעו", r.noShow], ["תורים", "אחוז ביטולים", r.cancellationRate], ["תורים", "אחוז אי הגעה", r.noShowRate],
    ["תורים", "ממוצע לתור", r.avgTicket], ["תורים", "שווי לשעת עבודה", r.perHour], ["תורים", "שעות עבודה", r.workedHours],
    ["לקוחות", "ביקרו", r.customers], ["לקוחות", "חדשים", r.newCustomers], ["לקוחות", "חוזרים", r.returningCustomers], ["לקוחות", "שימור מהתקופה הקודמת %", r.retention],
    ["אקדמיה", "לידים", r.academy.leads], ["אקדמיה", "נרשמו", r.academy.enrolled], ["אקדמיה", "המרה %", r.academy.conversion],
  ];
  for (const s of r.services) o.push(["שירות", s.he, s.value], ["שירות · כמות", s.he, s.count], ["שירות · לשעה", s.he, s.perHour]);
  for (const l of r.looks) o.push(["סגנון מבוקש", l.he, l.count]);
  for (const c of r.channels) o.push(["מקור הגעה · תורים", c.he, c.bookings], ["מקור הגעה · הכנסה", c.he, c.revenue]);
  for (const x of r.series) o.push(["ציר זמן · נגבה", x.key, x.collected], ["ציר זמן · הושלמו", x.key, x.completed]);
  return o;
}
