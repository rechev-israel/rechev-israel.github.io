import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/utils";
import { aiConfigured } from "@/server/ai/provider";
import { compareMonths, healthChecks, intelligenceHub, recentMonths, siteFunnel, visitorStats, MARKET_KINDS } from "@/server/services/intelligence";
import { dayName } from "@/domain/intelligence";
import { addMarketAction, boardroomAction, deleteMarketAction, saveGoalsAction } from "@/server/actions/intelligence";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, CardTitle, EmptyState, Notice, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";
import { DecisionLab } from "@/components/intel/decision-lab";

export const metadata = { title: "מרכז מודיעין עסקי" };
export const dynamic = "force-dynamic";

const TABS = ["overview", "money", "lab", "time", "market", "website", "ai", "health"] as const;
type Tab = (typeof TABS)[number];
const input = "h-10 w-full rounded-lg border border-border bg-transparent px-3 text-sm";

/** il.cutzz intelligence hub: radar, money leaks, root causes, opportunities, goals, decision lab, time machine, market, website, AI boardroom, health. */
export default async function IntelligencePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, t, locale, allowed } = await pageGuard("finance.view");
  if (!allowed || (user.role !== "OWNER" && user.role !== "MANAGER")) return <Forbidden message={t.errors.forbidden} />;
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "overview";
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `₪${Math.round(n).toLocaleString(he ? "he-IL" : "en-US")}`);
  const TAB_LABEL: Record<Tab, string> = { overview: L("תמונת מצב", "Overview"), money: L("כסף וסיבות", "Money & causes"), lab: L("מעבדת החלטות", "Decision lab"), time: L("מכונת זמן", "Time machine"), market: L("שוק ומתחרים", "Market"), website: L("האתר", "Website"), ai: L("חדר ישיבות AI", "AI boardroom"), health: L("בריאות המערכת", "System health") };
  const h = ["overview", "money", "lab"].includes(tab) ? await intelligenceHub(user.businessId) : null;

  return (
    <div className="space-y-5">
      <PageHeader title={L("מרכז מודיעין עסקי", "Business intelligence")} subtitle={L("כל המספרים מחושבים מהנתונים האמיתיים של il.cutzz. כשאין מספיק נתונים — כתוב שאין.", "Every number is computed from il.cutzz's real data. When there isn't enough data, it says so.")} />
      <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1" aria-label={L("לשוניות", "Tabs")}>
        {TABS.map((k) => <Link key={k} href={`/intelligence?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${tab === k ? "bg-gold text-black" : "bg-surface-2 text-muted hover:text-fg"}`}>{TAB_LABEL[k]}</Link>)}
      </nav>

      {tab === "overview" && h && (
        <>
          <Card className="p-4">
            <CardTitle>{L("פוקוס להיום", "Today's focus")}</CardTitle>
            <div className="flex flex-wrap gap-2 text-sm">
              {[
                [h.focus.unconfirmed, L("תורים שמחכים לאישור", "Bookings awaiting confirmation"), "/bookings"],
                [h.focus.openSupport, L("פניות פתוחות", "Open support requests"), "/support"],
                [h.focus.openConsult, L("בקשות ייעוץ", "Consultation requests"), "/consultations"],
                [h.focus.pendingTransfers, L("העברות תור ממתינות", "Pending transfers"), "/transfers"],
                [h.focus.waitlist, L("ברשימת המתנה", "On the waitlist"), "/bookings"],
              ].map(([n, label, href]) => <Link key={String(label)} href={String(href)} className={`rounded-full border px-3 py-1.5 ${Number(n) > 0 ? "border-gold/50 text-fg" : "border-border text-muted"}`}><b className="tabular-nums">{n}</b> {label}</Link>)}
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={L("הכנסה 30 יום", "Revenue 30d")} value={money(h.cur.revenue)} hint={`${L("קודם", "prev")}: ${money(h.prev.revenue)}`} />
            <Stat label={L("ביקורים שהושלמו", "Completed visits")} value={h.cur.completed} hint={`${L("קודם", "prev")}: ${h.prev.completed}`} />
            <Stat label={L("כרטיס ממוצע", "Avg ticket")} value={money(h.cur.avgTicket)} />
            <Stat label={L("ציון העסק", "Business score")} value={h.score.score === null ? "—" : `${h.score.score}/100`} hint={h.score.score === null ? L("אין מספיק נתונים", "Not enough data") : undefined} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <CardTitle>{L("רדאר — מה השתנה השבוע", "Radar — what changed this week")}</CardTitle>
              {!h.radar.length ? <p className="text-sm text-muted">{L("אין שינוי חריג (±30%) לעומת ממוצע 4 השבועות הקודמים.", "No unusual change (±30%) vs the previous 4-week average.")}</p> : (
                <ul className="space-y-2 text-sm">{h.radar.map((s) => {
                  const name = { bookings: L("הזמנות חדשות", "New bookings"), cancellations: L("ביטולים", "Cancellations"), noShows: L("אי־הגעות", "No-shows"), revenue: L("הכנסה", "Revenue"), upcoming: L("תורים לשבוע הקרוב", "Bookings next 7 days") }[s.key];
                  return <li key={s.key} className="flex items-center justify-between gap-2"><span>{s.good ? "🟢" : "🔴"} {name}</span><span className="tabular-nums text-muted">{s.key === "revenue" ? money(s.current) : s.current} {L("מול", "vs")} {s.key === "revenue" ? money(s.baseline) : s.baseline} <b className={s.good ? "text-success" : "text-danger"}>{s.changePct > 0 ? "+" : ""}{s.changePct}%</b></span></li>;
                })}</ul>
              )}
            </Card>
            <Card className="p-4">
              <CardTitle>{L("ציון העסק — איך הוא מחושב", "Business score — how it's computed")}</CardTitle>
              <ul className="space-y-2 text-sm">{h.score.parts.map((p) => (
                <li key={p.key} className="flex justify-between gap-2"><span>{{ reliability: L("אמינות (100 − ביטולים − אי־הגעות)", "Reliability (100 − cancel − no-show)"), retention: L("שימור (לקוחות שחזרו, 90 יום)", "Retention (returning, 90d)"), growth: L("צמיחה (הכנסה מול 90 הימים הקודמים)", "Growth (revenue vs prior 90d)"), reputation: L("מוניטין (ממוצע ביקורות × 20)", "Reputation (avg review × 20)") }[p.key]}</span><span className="tabular-nums">{p.score === null ? <span className="text-muted">{L("אין מספיק נתונים", "n/a")}</span> : <b>{p.score}</b>} <small className="text-muted">({p.detail})</small></span></li>
              ))}</ul>
            </Card>
          </div>
          <Card className="p-4">
            <CardTitle>{L(`יעדים לחודש ${h.month}`, `Goals for ${h.month}`)}</CardTitle>
            <div className="mb-4 grid gap-3 md:grid-cols-4">{h.goals.map((g) => {
              const label = { revenue: L("הכנסה", "Revenue"), visits: L("ביקורים", "Visits"), newCustomers: L("לקוחות חדשים", "New customers"), noShowRate: L("אי־הגעה (%) — נמוך יותר טוב", "No-show % (lower is better)") }[g.metric];
              const act = g.metric === "revenue" ? money(g.actual) : g.actual === null ? "—" : g.metric === "noShowRate" ? `${g.actual}%` : g.actual;
              return <div key={g.metric} className="rounded-lg border border-border p-3 text-sm"><p className="text-muted">{label}</p><p className="text-lg font-semibold tabular-nums">{act}{g.target !== null && <span className="text-sm font-normal text-muted"> / {g.metric === "revenue" ? money(g.target) : g.target}</span>}</p>{g.pct !== null && <div className="mt-2 h-1.5 rounded bg-surface-2"><div className={`h-1.5 rounded ${g.met ? "bg-success" : "bg-gold"}`} style={{ width: `${g.pct}%` }} /></div>}</div>;
            })}</div>
            <ActionForm action={saveGoalsAction} className="grid gap-2 md:grid-cols-5">
              <input type="hidden" name="month" value={h.month} />
              {h.goals.map((g) => <input key={g.metric} name={g.metric} type="number" min="0" step="any" defaultValue={g.target ?? ""} className={input} placeholder={{ revenue: L("יעד הכנסה ₪", "Revenue ₪"), visits: L("יעד ביקורים", "Visits"), newCustomers: L("לקוחות חדשים", "New customers"), noShowRate: L("אי־הגעה מקס׳ %", "Max no-show %") }[g.metric]} aria-label={g.metric} />)}
              <SubmitButton size="sm">{L("שמירת יעדים", "Save goals")}</SubmitButton>
            </ActionForm>
          </Card>
        </>
      )}

      {tab === "money" && h && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={L("אי־הגעות (90 יום)", "No-shows (90d)")} value={money(h.leaks.noShows.value)} hint={`${h.leaks.noShows.count} ${L("תורים", "appts")}`} />
            <Stat label={L(`ביטולים ברגע האחרון (<${h.leaks.lateCancels.hours} ש׳)`, `Late cancels (<${h.leaks.lateCancels.hours}h)`)} value={money(h.leaks.lateCancels.value)} hint={`${h.leaks.lateCancels.count} ${L("תורים", "appts")}`} />
            <Stat label={L("הושלמו ולא סומנו כשולמו", "Completed, not marked paid")} value={money(h.leaks.unpaid.value)} hint={`${h.leaks.unpaid.count} ${L("תורים", "appts")}`} />
            <Stat label={L("לקוחות שהגיע זמנם", "Customers due back")} value={h.dueCount} hint={h.dueCount ? `${L("פוטנציאל", "potential")} ${money(h.dueValue)}` : undefined} />
          </div>
          <Notice tone="neutral">{L("״לא סומנו כשולמו״ = תורים שהושלמו וסטטוס התשלום שלהם ביומן עדיין ״לא שולם״. ייתכן ששולמו ופשוט לא סומנו.", "\"Not marked paid\" = completed appointments still marked unpaid in the calendar. They may have been paid and simply not marked.")}</Notice>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <CardTitle>{L("הזדמנויות", "Opportunities")}</CardTitle>
              <ul className="space-y-2 text-sm">
                <li>✂️ {L(`${h.dueCount} לקוחות קבועים עברו את הקצב הרגיל שלהם ואין להם תור.`, `${h.dueCount} regulars are past their usual interval with no booking.`)}</li>
                <li>⏳ {L(`${h.waitlist} פעילים ברשימת ההמתנה — ביקוש שלא נוצל.`, `${h.waitlist} active on the waitlist — unmet demand.`)}</li>
                {h.quietDays.length > 0 && <li>📅 {L("הימים השקטים ביותר (8 שבועות): ", "Quietest days (8 weeks): ")}{h.quietDays.map((d) => `${dayName(d.day, he)} (${d.perWeek}/${L("שבוע", "wk")})`).join(", ")}</li>}
                {h.cur.byService[0] && <li>⭐ {L("השירות המכניס ביותר ב־30 יום: ", "Top-earning service (30d): ")}<b>{h.cur.byService[0].service}</b> · {money(h.cur.byService[0].revenue)}</li>}
              </ul>
              {h.due.length > 0 && <Table className="mt-3"><thead><tr><Th>{L("לקוח", "Customer")}</Th><Th>{L("ביקור אחרון", "Last visit")}</Th><Th className="text-end">{L("באיחור", "Overdue")}</Th></tr></thead><tbody>{h.due.map((d) => <tr key={d.customerId}><Td>{d.customer ? <Link href={`/crm/${d.customerId}`} className="hover:text-gold">{[d.customer.firstName, d.customer.lastName].filter(Boolean).join(" ")}</Link> : "—"}</Td><Td>{formatDate(d.lastVisit, locale)}</Td><Td className="text-end tabular-nums">{d.overdueDays} {L("ימים", "d")}</Td></tr>)}</tbody></Table>}
            </Card>
            <Card className="p-4">
              <CardTitle>{L("ניתוח שורש — איפה הולכים לאיבוד תורים (90 יום)", "Root cause — where appointments are lost (90d)")}</CardTitle>
              {h.causes.total < 5 ? <p className="text-sm text-muted">{L("אין עדיין מספיק תורים לניתוח.", "Not enough appointments to analyse yet.")}</p> : (
                <div className="space-y-4 text-sm">
                  <p className="text-muted">{L(`${h.causes.lost} מתוך ${h.causes.total} תורים בוטלו או שלא הגיעו.`, `${h.causes.lost} of ${h.causes.total} were cancelled or no-shows.`)}</p>
                  {([[L("לפי יום", "By day"), h.causes.byDay.map((b) => ({ ...b, label: dayName(+b.key, he) }))], [L("לפי שעה", "By time"), h.causes.byHour.map((b) => ({ ...b, label: { morning: L("בוקר", "Morning"), noon: L("צהריים", "Midday"), afternoon: L("אחה״צ", "Afternoon"), evening: L("ערב", "Evening") }[b.key] ?? b.key }))], [L("לפי זמן מראש", "By lead time"), h.causes.byLead.map((b) => ({ ...b, label: { "<24h": L("פחות מיום", "<1 day"), "1-3d": L("1–3 ימים", "1–3 days"), "3-7d": L("3–7 ימים", "3–7 days"), "7d+": L("שבוע+", "1 week+") }[b.key] ?? b.key }))]] as const).map(([title, rows]) => (
                    <div key={title}><p className="mb-1 text-xs text-muted">{title}</p><div className="space-y-1">{rows.map((r) => <div key={r.key} className="grid grid-cols-[6rem_1fr_4.5rem] items-center gap-2"><span>{r.label}</span><div className="h-1.5 rounded bg-surface-2"><div className="h-1.5 rounded bg-danger/70" style={{ width: `${r.rate ?? 0}%` }} /></div><span className="text-end tabular-nums text-muted">{r.rate ?? 0}% · {r.lost}</span></div>)}</div></div>
                  ))}
                  {h.causes.reasons.length > 0 && <div><p className="mb-1 text-xs text-muted">{L("סיבות שנרשמו", "Recorded reasons")}</p><ul>{h.causes.reasons.map((r) => <li key={r.reason}>{r.reason} · {r.count}</li>)}</ul></div>}
                </div>
              )}
            </Card>
          </div>
          <Card className="p-4">
            <CardTitle>{L("הכנסה לפי שירות (30 יום)", "Revenue by service (30d)")}</CardTitle>
            {!h.cur.byService.length ? <EmptyState title={t.common.empty} /> : <Table><thead><tr><Th>{L("שירות", "Service")}</Th><Th className="text-end">{L("ביקורים", "Visits")}</Th><Th className="text-end">{L("הכנסה", "Revenue")}</Th></tr></thead><tbody>{h.cur.byService.map((s) => <tr key={s.service}><Td>{s.service}</Td><Td className="text-end tabular-nums">{s.visits}</Td><Td className="text-end tabular-nums">{money(s.revenue)}</Td></tr>)}</tbody></Table>}
          </Card>
        </>
      )}

      {tab === "lab" && h && <Card className="p-4"><CardTitle>{L("מעבדת החלטות — ״מה יקרה אם…״", "Decision lab — \"what if…\"")}</CardTitle><DecisionLab base={h.baseline} he={he} /></Card>}

      {tab === "time" && <TimeMachine businessId={user.businessId} a={sp.a} b={sp.b} L={L} money={money} />}
      {tab === "market" && <Market businessId={user.businessId} L={L} money={money} locale={locale} />}
      {tab === "website" && <Website businessId={user.businessId} L={L} />}
      {tab === "ai" && (
        <Card className="space-y-3 p-4">
          <CardTitle>{L("חדר ישיבות AI", "AI boardroom")}</CardTitle>
          {!aiConfigured() ? <Notice tone="warning">{L("AI עדיין לא מוגדר. כדי להפעיל: הוסף מפתח ANTHROPIC_API_KEY בעמוד החיבורים. עד אז — כל שאר הלשוניות עובדות בלי AI.", "AI isn't configured yet. Add an ANTHROPIC_API_KEY on the integrations page. Everything else works without AI.")} <Link href="/integrations" className="text-gold underline">{L("לחיבורים", "Integrations")}</Link></Notice> : (
            <>
              <p className="text-sm text-muted">{L("שאל שאלה עסקית. ה־AI מקבל את המספרים האמיתיים מהלשוניות האלה, ונדרש לא להמציא נתונים. שום דבר לא נשלח ללקוחות.", "Ask a business question. The AI gets the real numbers from these tabs and is told not to invent data. Nothing is sent to customers.")}</p>
              <ActionForm action={boardroomAction} className="space-y-2">
                <textarea name="q" rows={3} maxLength={600} required className="w-full rounded-lg border border-border bg-transparent p-2 text-sm" placeholder={L("למשל: איך להוריד את אי־ההגעות בחודש הבא?", "e.g. How do I cut no-shows next month?")} />
                <SubmitButton size="sm" pendingLabel={L("חושב…", "Thinking…")}>{L("שאל", "Ask")}</SubmitButton>
              </ActionForm>
              <AiHistory businessId={user.businessId} L={L} locale={locale} />
            </>
          )}
        </Card>
      )}
      {tab === "health" && <Health businessId={user.businessId} L={L} locale={locale} owner={user.role === "OWNER"} />}
    </div>
  );
}

type Lf = (h: string, e: string) => string;

async function TimeMachine({ businessId, a, b, L, money }: { businessId: string; a?: string; b?: string; L: Lf; money: (n: number | null) => string }) {
  const months = recentMonths(18);
  const A = a && months.includes(a) ? a : months[0], B = b && months.includes(b) ? b : months[1];
  const c = await compareMonths(businessId, A, B);
  const rows: [string, number | null, number | null, boolean][] = [
    [L("הכנסה", "Revenue"), c.a.revenue, c.b.revenue, true], [L("ביקורים שהושלמו", "Completed"), c.a.completed, c.b.completed, false], [L("כרטיס ממוצע", "Avg ticket"), c.a.avgTicket, c.b.avgTicket, true],
    [L("ביטולים", "Cancelled"), c.a.cancelled, c.b.cancelled, false], [L("אי־הגעות", "No-shows"), c.a.noShow, c.b.noShow, false], [L("לקוחות שונים", "Distinct customers"), c.a.customers, c.b.customers, false], [L("לקוחות חדשים", "New customers"), c.a.newCustomers, c.b.newCustomers, false],
  ];
  return (
    <Card className="space-y-4 p-4">
      <CardTitle>{L("מכונת זמן — השוואת חודשים", "Time machine — compare months")}</CardTitle>
      <form className="flex flex-wrap items-end gap-2" action="/intelligence">
        <input type="hidden" name="tab" value="time" />
        <label className="text-sm">{L("חודש", "Month")} A<select name="a" defaultValue={A} className={input}>{months.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="text-sm">{L("חודש", "Month")} B<select name="b" defaultValue={B} className={input}>{months.map((m) => <option key={m}>{m}</option>)}</select></label>
        <button className="h-10 rounded-lg bg-surface-2 px-4 text-sm">{L("השוואה", "Compare")}</button>
      </form>
      <Table><thead><tr><Th></Th><Th className="text-end">{A}</Th><Th className="text-end">{B}</Th><Th className="text-end">{L("שינוי", "Change")}</Th></tr></thead><tbody>{rows.map(([label, x, y, isMoney]) => {
        const ch = x !== null && y ? Math.round(((x - y) / y) * 100) : null;
        return <tr key={label}><Td>{label}</Td><Td className="text-end tabular-nums">{isMoney ? money(x) : x ?? "—"}</Td><Td className="text-end tabular-nums">{isMoney ? money(y) : y ?? "—"}</Td><Td className="text-end tabular-nums">{ch === null ? "—" : `${ch > 0 ? "+" : ""}${ch}%`}</Td></tr>;
      })}</tbody></Table>
    </Card>
  );
}

async function Market({ businessId, L, money, locale }: { businessId: string; L: Lf; money: (n: number | null) => string; locale: string }) {
  const rows = await db.marketEntry.findMany({ where: { businessId }, orderBy: { observedAt: "desc" }, take: 100 });
  const ours = await db.service.findMany({ where: { businessId, isActive: true }, select: { nameHe: true, price: true }, orderBy: { price: "asc" } });
  const KIND: Record<string, string> = { competitor: L("מתחרה", "Competitor"), price: L("מחיר", "Price"), trend: L("טרנד", "Trend"), other: L("אחר", "Other") };
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      <Card className="space-y-3 p-4">
        <CardTitle>{L("הוספת מידע מהשוק", "Add market info")}</CardTitle>
        <p className="text-xs text-muted">{L("רק מידע שראית בעצמך, עם מקור ותאריך. המערכת לא אוספת ולא ממציאה נתוני מתחרים.", "Only info you saw yourself, with a source and date. The system never scrapes or invents competitor data.")}</p>
        <ActionForm action={addMarketAction} className="space-y-2" resetOnSuccess>
          <select name="kind" className={input}>{MARKET_KINDS.map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select>
          <input name="subject" required maxLength={120} className={input} placeholder={L("נושא (למשל: שם מספרה / שירות)", "Subject (shop / service)")} />
          <input name="price" type="number" min="0" step="any" className={input} placeholder={L("מחיר ₪ (לא חובה)", "Price ₪ (optional)")} />
          <textarea name="detail" rows={2} maxLength={1000} className="w-full rounded-lg border border-border bg-transparent p-2 text-sm" placeholder={L("פרטים", "Details")} />
          <input name="source" required maxLength={300} className={input} placeholder={L("מקור (קישור / אינסטגרם / ביקור)", "Source (link / Instagram / visit)")} />
          <label className="block text-xs text-muted">{L("תאריך שבו ראית", "Date observed")}<input name="observedAt" type="date" max={today} defaultValue={today} required className={input} /></label>
          <SubmitButton size="sm">{L("שמירה", "Save")}</SubmitButton>
        </ActionForm>
      </Card>
      <div className="space-y-4">
        <Card className="p-4"><CardTitle>{L("המחירים שלנו (להשוואה)", "Our prices (for comparison)")}</CardTitle><p className="text-sm">{ours.map((s) => `${s.nameHe} ${money(Number(s.price))}`).join(" · ") || "—"}</p></Card>
        <Card className="p-4">
          <CardTitle>{L("יומן שוק", "Market log")}</CardTitle>
          {!rows.length ? <EmptyState title={L("עוד לא נוסף מידע", "Nothing added yet")} /> : <Table><thead><tr><Th>{L("סוג", "Kind")}</Th><Th>{L("נושא", "Subject")}</Th><Th className="text-end">{L("מחיר", "Price")}</Th><Th>{L("מקור", "Source")}</Th><Th>{L("נצפה", "Seen")}</Th><Th></Th></tr></thead><tbody>{rows.map((r) => (
            <tr key={r.id}><Td><Badge tone="neutral">{KIND[r.kind] ?? r.kind}</Badge></Td><Td><b>{r.subject}</b>{r.detail && <p className="text-xs text-muted">{r.detail}</p>}</Td><Td className="text-end tabular-nums">{r.price === null ? "—" : money(r.price)}</Td><Td className="max-w-[12rem] truncate text-xs">{/^https?:\/\//.test(r.source) ? <a href={r.source} target="_blank" rel="noopener noreferrer" className="text-gold underline">{r.source}</a> : r.source}</Td><Td className="text-xs">{formatDate(r.observedAt, locale)}</Td>
              <Td><ActionForm action={deleteMarketAction} showSuccess={false}><input type="hidden" name="id" value={r.id} /><button className="text-xs text-danger">{L("מחיקה", "Delete")}</button></ActionForm></Td></tr>
          ))}</tbody></Table>}
        </Card>
      </div>
    </div>
  );
}

async function Website({ businessId, L }: { businessId: string; L: Lf }) {
  const [f, vs] = await Promise.all([siteFunnel(businessId, 30), visitorStats(businessId, 30)]);
  const STEP: Record<string, string> = { page_view: L("צפיות בעמודים", "Page views"), book_open: L("נכנסו לקביעת תור", "Opened booking"), book_service: L("בחרו שירות", "Chose a service"), book_time: L("בחרו שעה", "Chose a time"), book_details: L("הגיעו לפרטים", "Reached details"), book_done: L("קבעו תור", "Booked") };
  const OTHER: Record<string, string> = { my_open: L("כניסות ל־MY", "MY opens"), help_ask: L("שאלות לעוזר", "Assistant questions"), poll_vote: L("הצבעות בסקר", "Poll votes"), story_open: L("צפיות בסטוריז", "Story views"), wa_click: L("לחיצות WhatsApp", "WhatsApp clicks"), call_click: L("לחיצות חיוג", "Call clicks") };
  const top = f.funnel[1]?.count || 0;
  return (
    <div className="space-y-4">
      <Notice tone="neutral">{L(`ספירה מהאתר מאז ${f.since}. הספירה הכללית אנונימית לגמרי. "מבקרים" נספרים רק אצל מי שאישר עוגיות באתר — נשמר רק מזהה מוצפן, בלי IP, שם או טלפון.`, `Site counts since ${f.since}. General counts are fully anonymous. "Visitors" counts only people who accepted cookies — only a hashed id is stored, no IP, name or phone.`)}</Notice>
      <Card className="p-4"><CardTitle>{L("מבקרים שאישרו עוגיות (30 יום)", "Visitors who accepted cookies (30d)")}</CardTitle>
        {!vs.unique ? <p className="text-sm text-muted">{L("עוד אין מבקרים שאישרו עוגיות.", "No consenting visitors yet.")}</p> : (<>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label={L("מבקרים שונים", "Unique visitors")} value={vs.unique} />
            <Stat label={L("ב־7 ימים", "Last 7 days")} value={vs.week} />
            <Stat label={L("חזרו שוב", "Came back")} value={vs.returning} hint={`${Math.round((vs.returning / vs.unique) * 100)}%`} />
            <Stat label={L("התחילו להזמין", "Started booking")} value={vs.startedBooking} />
            <Stat label={L("קבעו תור", "Booked")} value={vs.booked} hint={vs.startedBooking ? `${Math.round((vs.booked / vs.startedBooking) * 100)}% ${L("מהמתחילים", "of starters")}` : undefined} />
          </div>
          <p className="mt-4 mb-2 text-xs text-muted">{L("איפה כל מבקר עצר (השלב הכי רחוק שהגיע אליו)", "Where each visitor stopped (furthest step)")}</p>
          <div className="space-y-2 text-sm">{vs.stoppedAt.map((s) => { const LBL = [L("רק גלש", "Only browsed"), L("פתח קביעת תור", "Opened booking"), L("בחר שירות", "Chose service"), L("בחר שעה", "Chose time"), L("מילא פרטים", "Entered details"), L("קבע תור", "Booked")]; return (
            <div key={s.step} className="grid grid-cols-[9rem_1fr_4rem] items-center gap-2"><span>{LBL[s.step]}</span><div className="h-2 rounded bg-surface-2"><div className={`h-2 rounded ${s.step === 5 ? "bg-gold" : "bg-[#b5655f]"}`} style={{ width: `${(s.count / vs.unique) * 100}%` }} /></div><span className="text-end tabular-nums">{s.count}</span></div>
          ); })}</div>
        </>)}
      </Card>
      {!f.total ? <EmptyState title={L("עוד אין נתונים מהאתר", "No website data yet")} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4"><CardTitle>{L("משפך קביעת תור (30 יום)", "Booking funnel (30d)")}</CardTitle><div className="space-y-2 text-sm">{f.funnel.map((s, i) => (
            <div key={s.step} className="grid grid-cols-[9rem_1fr_5rem] items-center gap-2"><span>{STEP[s.step]}</span><div className="h-2 rounded bg-surface-2"><div className="h-2 rounded bg-gold" style={{ width: `${i === 0 ? 100 : top ? Math.min(100, (s.count / top) * 100) : 0}%` }} /></div><span className="text-end tabular-nums">{s.count}{i > 1 && top ? <small className="text-muted"> · {Math.round((s.count / top) * 100)}%</small> : null}</span></div>
          ))}</div></Card>
          <Card className="p-4"><CardTitle>{L("עמודים", "Pages")}</CardTitle><Table><tbody>{f.pages.map((p) => <tr key={p.path}><Td dir="ltr">{p.path}</Td><Td className="text-end tabular-nums">{p.count}</Td></tr>)}</tbody></Table></Card>
          <Card className="p-4 lg:col-span-2"><CardTitle>{L("פעולות נוספות", "Other actions")}</CardTitle><div className="grid grid-cols-2 gap-3 md:grid-cols-6">{f.other.map((o) => <Stat key={o.name} label={OTHER[o.name]} value={o.count} />)}</div></Card>
        </div>
      )}
    </div>
  );
}

async function AiHistory({ businessId, L, locale }: { businessId: string; L: Lf; locale: string }) {
  const convos = await db.aiConversation.findMany({ where: { businessId, title: { startsWith: "boardroom:" } }, orderBy: { createdAt: "desc" }, take: 8, include: { messages: { where: { role: { in: ["user", "assistant"] } }, orderBy: { createdAt: "asc" } } } });
  if (!convos.length) return null;
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <p className="text-xs text-muted">{L("שאלות קודמות", "Previous questions")}</p>
      {convos.map((c) => { const a = c.messages.find((m) => m.role === "assistant"); return (
        <details key={c.id} className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer">{(c.title ?? "").replace("boardroom: ", "")} <small className="text-muted">· {formatDateTime(c.createdAt, locale)}</small></summary><p className="mt-2 whitespace-pre-wrap">{a?.content ?? "—"}</p></details>
      ); })}
    </div>
  );
}

async function Health({ businessId, L, locale, owner }: { businessId: string; L: Lf; locale: string; owner: boolean }) {
  const hc = await healthChecks(businessId);
  const row = (ok: boolean, label: string, detail: React.ReactNode) => <li className="flex items-center justify-between gap-2 border-t border-border py-2 first:border-0"><span>{ok ? "🟢" : "🔴"} {label}</span><span className="text-xs text-muted">{detail}</span></li>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4">
        <CardTitle>{L("בדיקות חיות", "Live checks")}</CardTitle>
        <ul className="text-sm">
          {row(hc.db.ok, L("מסד הנתונים", "Database"), `${hc.db.ms}ms`)}
          {row(hc.site.ok, L("אתר הלקוחות", "Customer website"), hc.site.ok ? `${hc.site.ms}ms · v${hc.siteVersion ?? "?"}` : (hc.site as { err?: string }).err)}
          {row(hc.bookingOpen, L("קביעת תורים אונליין", "Online booking"), hc.bookingOpen ? L("פתוחה", "Open") : L("סגורה", "Closed"))}
          {row(hc.pushDevices > 0, L("מכשירים עם התראות פוש", "Devices with push"), hc.pushDevices)}
          {row(!!hc.lastOnlineBooking, L("הזמנה אונליין אחרונה", "Last online booking"), hc.lastOnlineBooking ? formatDateTime(hc.lastOnlineBooking, locale) : "—")}
          {row(!!hc.lastNotification, L("התראה אחרונה במערכת", "Last notification"), hc.lastNotification ? formatDateTime(hc.lastNotification, locale) : "—")}
        </ul>
        <p className="mt-3 text-xs"><Link href="/integrations" className="text-gold underline">{L("מצב כל החיבורים (WhatsApp, מייל, AI, Cali…)", "All integrations status")}</Link></p>
      </Card>
      <Card className="space-y-3 p-4">
        <CardTitle>{L("כספת — גיבוי נתונים", "Safe — data backup")}</CardTitle>
        <p className="text-sm text-muted">{L("הורדת קובץ JSON עם השירותים, הלקוחות, התורים, הביקורות, ההטבות וכרטיסי המתנה. קריאה בלבד — שום דבר לא משתנה. מומלץ לשמור פעם בחודש.", "Download a JSON file with services, customers, appointments, reviews, rewards and gift cards. Read-only. Recommended monthly.")}</p>
        {owner ? <a href="/api/admin/export" className="inline-flex h-9 items-center rounded-lg bg-gold px-4 text-sm font-semibold text-black">{L("הורדת גיבוי", "Download backup")}</a> : <p className="text-xs text-muted">{L("רק לבעלים.", "Owner only.")}</p>}
      </Card>
    </div>
  );
}
