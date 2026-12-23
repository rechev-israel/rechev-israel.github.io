import Link from "next/link";
import { Download } from "lucide-react";
import { pageGuard } from "@/server/auth/guard";
import { formatILS } from "@/lib/utils";
import { businessReport, parseRange } from "@/server/services/business-report";
import { SimpleBars } from "@/components/charts";
import { buttonClass, Card, CardTitle, EmptyState, Input, Label, Notice, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "דוח העסק" };
export const dynamic = "force-dynamic";

/** Owner-only business report. Every number is counted from rows in the system; nothing is estimated. */
export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; preset?: string }> }) {
  const { user, t, locale, allowed } = await pageGuard("business.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const range = parseRange(await searchParams), r = await businessReport(user.businessId, range);
  const ils = (n: number | null) => (n === null ? "—" : formatILS(n, locale)), pc = (n: number | null) => (n === null ? "—" : `${n}%`);
  const presets: [string, string][] = [["today", L("היום", "Today")], ["week", L("7 ימים", "7 days")], ["month", L("30 ימים", "30 days")], ["quarter", L("90 ימים", "90 days")], ["year", L("שנה", "Year")]];
  const label = (k: string) => (r.unit === "month" ? new Date(k + "-01T12:00:00Z").toLocaleDateString(he ? "he-IL" : "en-GB", { month: "short", year: "2-digit" }) : `${Number(k.slice(8, 10))}.${Number(k.slice(5, 7))}`);
  const days = he ? ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const open = r.hours.findIndex((h) => h > 0), close = r.hours.findLastIndex((h) => h > 0);
  const hours = open < 0 ? [] : r.hours.slice(open, close + 1).map((value, i) => ({ label: `${open + i}:00`, value }));
  const channels = r.channels.filter((c) => c.bookings || c.revenue);
  return (
    <div className="space-y-4">
      <PageHeader title={L("דוח העסק", "Business report")} subtitle={L("רק נתונים אמיתיים מהמערכת. מוצג לבעלים בלבד.", "Real data only. Visible to the owner only.")}
        actions={<a href={`/api/business/export?from=${range.from}&to=${range.to}`} className={buttonClass("secondary")}><Download size={14} /> {t.common.exportCsv}</a>} />
      <Card className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">{presets.map(([k, l]) => <Link key={k} href={`/business?preset=${k}`} aria-current={range.preset === k ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm ${range.preset === k ? "bg-gold text-black" : "bg-surface-2"}`}>{l}</Link>)}</div>
        <form className="flex flex-wrap items-end gap-2">
          <div><Label>{L("מתאריך", "From")}</Label><Input type="date" name="from" defaultValue={range.from} /></div>
          <div><Label>{L("עד", "To")}</Label><Input type="date" name="to" defaultValue={range.to} /></div>
          <button className={buttonClass("secondary")}>{L("הצגה", "Show")}</button>
        </form>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card><CardTitle>{L("כסף שנגבה בפועל", "Actually collected")}</CardTitle><p className="text-3xl font-semibold">{ils(r.collected)}</p><p className="mt-1 text-xs text-muted">{L(`הכנסות שנרשמו בתקופה, מתוכן אקדמיה ${ils(r.collectedAcademy)}. הוצאות: ${ils(r.expenses)}.`, `Recorded income, of which academy ${ils(r.collectedAcademy)}. Expenses: ${ils(r.expenses)}.`)}</p></Card>
        <Card><CardTitle>{L("צפוי מתורים עתידיים", "Expected from future bookings")}</CardTitle><p className="text-3xl font-semibold">{ils(r.expected.value)}</p><p className="mt-1 text-xs text-muted">{L(`${r.expected.count} תורים שנקבעו מעכשיו והלאה. עוד לא נגבה, ולא נכלל בסכום שנגבה.`, `${r.expected.count} upcoming appointments. Not collected yet and never added to the collected amount.`)}</p></Card>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={L("תורים שהושלמו", "Completed")} value={r.completed} hint={L(`שווי ${ils(r.completedValue)}`, `Worth ${ils(r.completedValue)}`)} />
        <Stat label={L("ממוצע לתור", "Average ticket")} value={ils(r.avgTicket)} />
        <Stat label={L("שווי לשעת עבודה", "Per working hour")} value={ils(r.perHour)} hint={L(`${r.workedHours} שעות בתורים`, `${r.workedHours} booked hours`)} />
        <Stat label={L("ביטולים / לא הגיעו", "Cancelled / no-show")} value={`${pc(r.cancellationRate)} / ${pc(r.noShowRate)}`} hint={`${r.cancelled} / ${r.noShow}`} />
        <Stat label={L("לקוחות שביקרו", "Customers")} value={r.customers} />
        <Stat label={L("חדשים", "New")} value={r.newCustomers} />
        <Stat label={L("חוזרים", "Returning")} value={r.returningCustomers} />
        <Stat label={L("שימור מהתקופה הקודמת", "Retention")} value={pc(r.retention)} hint={L(`מתוך ${r.retentionBase} שביקרו אז`, `Of ${r.retentionBase} who visited then`)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>{L("כסף שנגבה לאורך התקופה", "Collected over time")}</CardTitle>{r.collected ? <SimpleBars data={r.series.map((x) => ({ label: label(x.key), value: x.collected }))} locale={locale} money name={L("נגבה", "Collected")} /> : <EmptyState title={L("לא נרשמו הכנסות בתקופה הזו", "No income recorded in this period")} />}</Card>
        <Card><CardTitle>{L("תורים שהושלמו לאורך התקופה", "Completed appointments over time")}</CardTitle>{r.completed ? <SimpleBars data={r.series.map((x) => ({ label: label(x.key), value: x.completed }))} locale={locale} name={L("תורים", "Appointments")} /> : <EmptyState title={L("אין תורים שהושלמו בתקופה הזו", "No completed appointments")} />}</Card>
        <Card><CardTitle>{L("שעות עמוסות ושקטות", "Busy and quiet hours")}</CardTitle>{hours.length ? <SimpleBars data={hours} locale={locale} name={L("תורים", "Appointments")} /> : <EmptyState title={t.common.empty} />}</Card>
        <Card><CardTitle>{L("עומס לפי יום", "By weekday")}</CardTitle>{hours.length ? <SimpleBars data={r.days.map((value, i) => ({ label: days[i], value }))} locale={locale} name={L("תורים", "Appointments")} /> : <EmptyState title={t.common.empty} />}</Card>
      </div>

      <Card><CardTitle>{L("השירותים שמכניסים הכי הרבה", "Most profitable services")}</CardTitle>
        {r.services.length ? <Table><thead><tr><Th>{L("שירות", "Service")}</Th><Th>{L("תורים", "Count")}</Th><Th>{L("שווי", "Value")}</Th><Th>{L("לשעת עבודה", "Per hour")}</Th></tr></thead><tbody>{r.services.map((s) => <tr key={s.he}><Td>{he ? s.he : s.en}</Td><Td>{s.count}</Td><Td>{ils(s.value)}</Td><Td>{ils(s.perHour)}</Td></tr>)}</tbody></Table> : <EmptyState title={t.common.empty} />}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>{L("הסגנונות המבוקשים מהגלריה", "Most requested looks")}</CardTitle>
          {r.looks.length ? <Table><tbody>{r.looks.slice(0, 10).map((l) => <tr key={l.he}><Td>{he ? l.he : l.en}</Td><Td>{l.count}</Td></tr>)}</tbody></Table> : <EmptyState title={L("עוד לא נקבעו תורים מהגלריה", "No bookings from the gallery yet")} />}</Card>
        <Card><CardTitle>{L("מאיפה הגיעו התורים", "Where bookings came from")}</CardTitle>
          {channels.length ? <Table><thead><tr><Th>{L("מקור", "Source")}</Th><Th>{L("תורים", "Bookings")}</Th><Th>{L("חדשים", "New")}</Th><Th>{L("שווי שהושלם", "Completed value")}</Th></tr></thead><tbody>{channels.map((c) => <tr key={c.key}><Td>{he ? c.he : c.en}</Td><Td>{c.bookings}</Td><Td>{c.newCustomers}</Td><Td>{ils(c.revenue)}</Td></tr>)}</tbody></Table> : <EmptyState title={t.common.empty} />}</Card>
      </div>
      <Card><CardTitle>{L("אקדמיה ושיווק", "Academy & marketing")}</CardTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={L("פניות לאקדמיה", "Academy leads")} value={r.academy.leads} /><Stat label={L("נרשמו לקורס", "Enrolled")} value={r.academy.enrolled} />
          <Stat label={L("פניות שהפכו להרשמה", "Lead conversion")} value={pc(r.academy.conversion)} /><Stat label={L("קמפיינים בתקופה", "Campaigns")} value={r.campaigns} />
        </div></Card>
      <Notice>{L("הסכום שנגבה מבוסס על תורים שסומנו כ״הושלם״ ועל הכנסות שנרשמו בכספים. תור שלא סומן לא נספר.", "Collected is based on appointments marked completed and income recorded in Finance.")}</Notice>
    </div>
  );
}
