import Link from "next/link";
import { zonedParts } from "@/lib/dates";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { addMonths, monthKey, startOfMonth } from "@/lib/dates";
import { monthlySeries } from "@/domain/finance";
import { getTransactions, lastMonths } from "@/server/services/metrics";
import { bookingAnalytics } from "@/server/services/bookings";
import { Badge, Card, CardTitle, EmptyState, Notice, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { CategoryBars, RevenueChart } from "@/components/charts";
import { Forbidden } from "@/components/forbidden";
import { channelReport } from "@/server/services/acquisition";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const chDays = sp.days === "90" ? 90 : sp.days === "7" ? 7 : 30;
  const { user, t, locale, allowed } = await pageGuard("dashboard.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const since = addMonths(startOfMonth(), -5);
  const months = lastMonths(6);
  const [heat, txs, segments, leads, enrollments, b30, b90] = await Promise.all([
    db.appointment.findMany({ where: { businessId: user.businessId, status: { in: ["COMPLETED", "CONFIRMED", "SCHEDULED"] }, startsAt: { gte: new Date(Date.now() - 90 * 86400_000), lt: new Date() } }, select: { startsAt: true } }),
    getTransactions(user.businessId, since),
    db.customer.groupBy({ by: ["status"], where: { businessId: user.businessId, archivedAt: null }, _count: true }),
    db.lead.findMany({ where: { businessId: user.businessId, createdAt: { gte: since } }, select: { createdAt: true, source: true, status: true } }),
    db.enrollment.findMany({ where: { cohort: { course: { businessId: user.businessId } }, createdAt: { gte: since } }, select: { createdAt: true, status: true } }),
    bookingAnalytics(user.businessId, 30),
    bookingAnalytics(user.businessId, 90),
  ]);
  const channels = await channelReport(user.businessId, chDays);
  const he = locale === "he";
  const ils = (n: number) => `₪${Math.round(n).toLocaleString("he-IL")}`;
  const chTotal = channels.reduce((a, r) => ({ bookings: a.bookings + r.bookings, revenue: a.revenue + r.revenue, newCustomers: a.newCustomers + r.newCustomers }), { bookings: 0, revenue: 0, newCustomers: 0 });
  const totalCustomers = segments.reduce((s, x) => s + x._count, 0);
  const retained = segments.filter((s) => s.status === "ACTIVE" || s.status === "VIP").reduce((s, x) => s + x._count, 0);
  const leadSources = Object.entries(leads.reduce<Record<string, number>>((a, l) => ((a[l.source ?? "—"] = (a[l.source ?? "—"] ?? 0) + 1), a), {})).map(([label, amount]) => ({ label, amount }));
  const converted = leads.filter((l) => l.status === "ENROLLED" || l.status === "QUALIFIED").length;
  const perMonth = months.map((m) => ({ m, leads: leads.filter((l) => monthKey(l.createdAt) === m).length, enrollments: enrollments.filter((e) => monthKey(e.createdAt) === m && e.status !== "CANCELLED").length }));
  return (
    <>
      <PageHeader title={t.nav.analytics} actions={<Link href="/intelligence" className="inline-flex h-8 items-center rounded-full bg-surface-2 px-3 text-xs hover:text-gold">{locale === "he" ? "למרכז המודיעין העסקי ←" : "Business intelligence →"}</Link>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={locale === "he" ? "שימור לקוחות (פעיל+VIP)" : "Retention (active+VIP)"} value={totalCustomers ? `${Math.round((retained / totalCustomers) * 100)}%` : "—"} hint={`${retained}/${totalCustomers}`} />
        <Stat label={locale === "he" ? "המרת לידים (6 ח׳)" : "Lead conversion (6m)"} value={leads.length ? `${Math.round((converted / leads.length) * 100)}%` : "—"} hint={`${converted}/${leads.length}`} />
        <Stat label={`${t.bookings.noShowRate} 30/90`} value={`${b30.noShowRate ?? "—"}% / ${b90.noShowRate ?? "—"}%`} />
        <Stat label={`${t.bookings.cancellationRate} 30/90`} value={`${b30.cancellationRate ?? "—"}% / ${b90.cancellationRate ?? "—"}%`} />
      </div>
      <Card className="mb-4" id="channels">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{he ? "מאיפה מגיעים הלקוחות" : "Where customers come from"}</CardTitle>
          <div className="flex gap-1 text-xs">{[7, 30, 90].map((d) => <Link key={d} href={`/analytics?days=${d}#channels`} className={`rounded-full px-3 py-1 ${d === chDays ? "bg-gold text-black" : "bg-surface-2 hover:text-gold"}`}>{d} {he ? "יום" : "days"}</Link>)}</div>
        </div>
        {channels.length ? (
          <>
            <ul className="space-y-3">{channels.map((r) => (
              <li key={r.key}>
                <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{he ? r.he : r.en}</span><b className="shrink-0 tabular-nums text-gold">{ils(r.revenue)}</b></div>
                <div className="my-1 h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-gold" style={{ width: `${(r.bookings / Math.max(1, ...channels.map((c) => c.bookings))) * 100}%` }} /></div>
                <p className="text-xs tabular-nums text-muted">{r.bookings} {he ? "תורים" : "bookings"} · {r.newCustomers} {he ? "לקוחות חדשים" : "new customers"} · {chTotal.bookings ? Math.round((r.bookings / chTotal.bookings) * 100) : 0}%</p>
              </li>))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-white/10 pt-3 text-sm font-semibold"><span>{he ? "סה״כ" : "Total"}: {chTotal.bookings} {he ? "תורים" : "bookings"} · {chTotal.newCustomers} {he ? "לקוחות חדשים" : "new"}</span><span className="tabular-nums text-gold">{ils(chTotal.revenue)}</span></div>
            <p className="mt-2 text-xs text-muted">{he ? "לפי תורים שנקבעו בתקופה. המקור נרשם אוטומטית מהקישור שממנו הלקוח הגיע (למשל ilcutzz.com/ig מהביו באינסטגרם). הכנסה = מחיר תורים שסומנו \"הושלם\"." : "By bookings made in the period. The source is recorded from the link the customer came from. Revenue = price of completed appointments."}</p>
          </>
        ) : <EmptyState title={he ? "עוד אין תורים בתקופה הזו" : "No bookings in this period yet"} />}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>{t.dashboard.revenueTrend}</CardTitle><RevenueChart data={monthlySeries(txs, months)} locale={locale} labels={{ income: t.finance.income, expense: t.finance.expense, net: t.finance.net }} /></Card>
        <Card>
          <CardTitle>{t.crm.segment}</CardTitle>
          {segments.length ? <CategoryBars data={segments.map((s) => ({ label: t.segments[s.status], amount: s._count }))} locale="raw" /> : <EmptyState title={t.common.empty} />}
        </Card>
        <Card>
          <CardTitle>{t.academy.leads} / {t.academy.enrolled}</CardTitle>
          <Table><thead><tr><Th>{t.finance.month}</Th><Th className="text-end">{t.academy.leads}</Th><Th className="text-end">{t.academy.enrolled}</Th></tr></thead>
            <tbody>{perMonth.map((r) => <tr key={r.m}><Td className="tabular-nums">{r.m}</Td><Td className="text-end">{r.leads}</Td><Td className="text-end">{r.enrollments}</Td></tr>)}</tbody></Table>
        </Card>
        <Card><CardTitle>{t.common.source}</CardTitle>{leadSources.length ? <CategoryBars data={leadSources} locale="raw" /> : <EmptyState title={t.common.empty} />}</Card>
      </div>
      <Card className="mt-4">
        <CardTitle>{locale === "he" ? "שעות עומס (90 יום, תורים שלא בוטלו)" : "Busy hours (90 days, non-cancelled)"}</CardTitle>
        {(() => {
          const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
          for (const a of heat) { const z = zonedParts(a.startsAt); grid[z.weekday][z.hour]++; }
          const hours = Array.from({ length: 24 }, (_, i) => i).filter((h) => grid.some((d) => d[h] > 0));
          const max = Math.max(1, ...grid.flat());
          const days = locale === "he" ? ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          if (!hours.length) return <EmptyState title={t.common.empty} />;
          return (
            <div className="overflow-x-auto"><table className="text-xs"><thead><tr><th></th>{hours.map((h) => <th key={h} className="px-1 font-normal text-muted">{h}</th>)}</tr></thead>
              <tbody>{grid.map((row, d) => <tr key={d}><td className="pe-2 text-muted">{days[d]}</td>{hours.map((h) => <td key={h} title={`${row[h]}`} className="p-0.5"><div className="h-6 w-6 rounded" style={{ background: row[h] ? `rgba(200,205,212,${0.12 + (row[h] / max) * 0.8})` : "rgba(255,255,255,.04)" }} /></td>)}</tr>)}</tbody></table></div>
          );
        })()}
      </Card>
      <Notice tone="neutral" className="mt-4">{t.dashboard.marketingNA}</Notice>
    </>
  );
}
