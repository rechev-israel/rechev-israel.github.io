import Link from "next/link";
import { CalendarCheck, CalendarClock, CalendarX, Clock, Bell, Users, MessageCircle, Wallet, Megaphone, Settings2, Search, Archive, Check, RotateCcw, AlertTriangle } from "lucide-react";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { notificationWhere, canSeeBookingNotifications } from "@/server/notify/visibility";
import { vapidPublicKey } from "@/server/notify/push";
import { notifCommandAction, saveNotifPrefsAction } from "@/server/actions/notifications";
import { PushSettings } from "@/components/shell/push-settings";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { NOTIF_CATEGORIES, categoryOf, categoryKindFilter, priorityOf, PRIORITY_RANK, groupByDay, type NotifCategory, type NotifPriority } from "@/domain/notification-center";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

type SP = { cat?: string; unread?: string; view?: string; q?: string };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user, locale } = await pageGuard();
  const he = locale === "he";
  const L = (h: string, e: string) => (he ? h : e);
  const sp = await searchParams;
  const cat = (NOTIF_CATEGORIES as readonly string[]).includes(sp.cat ?? "") ? (sp.cat as NotifCategory) : null;
  const unreadOnly = sp.unread === "1";
  const archived = sp.view === "archived";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const base = notificationWhere(user);
  const where = {
    AND: [
      base,
      archived ? { archivedAt: { not: null } } : { archivedAt: null },
      cat ? { kind: categoryKindFilter(cat) } : {},
      unreadOnly ? { readAt: null } : {},
      q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { body: { contains: q, mode: "insensitive" as const } }] } : {},
    ],
  };
  const dayStart = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  dayStart.setHours(0, 0, 0, 0);
  const tzShift = Date.now() - new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" })).getTime();
  const todayFrom = new Date(dayStart.getTime() + tzShift);
  const [items, unreadKinds, todayKinds, archivedCount, devices, me] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
    db.notification.groupBy({ by: ["kind"], where: { AND: [base, { archivedAt: null, readAt: null }] }, _count: true }),
    db.notification.groupBy({ by: ["kind"], where: { AND: [base, { createdAt: { gte: todayFrom } }] }, _count: true }),
    db.notification.count({ where: { AND: [base, { archivedAt: { not: null } }] } }),
    db.pushSubscription.count({ where: { userId: user.id } }),
    db.user.findUnique({ where: { id: user.id }, select: { notifMuted: true } }),
  ]);
  const muted = new Set(me?.notifMuted ?? []);
  const sumBy = (rows: { kind: string; _count: number }[]) => {
    const m = Object.fromEntries(NOTIF_CATEGORIES.map((c) => [c, 0])) as Record<NotifCategory, number>;
    for (const r of rows) m[categoryOf(r.kind)] += r._count;
    return m;
  };
  const unreadBy = sumBy(unreadKinds);
  const todayBy = sumBy(todayKinds);
  const totalUnread = Object.values(unreadBy).reduce((a, b) => a + b, 0);
  const todayTotal = Object.values(todayBy).reduce((a, b) => a + b, 0);
  const urgentUnread = unreadKinds.filter((r) => priorityOf(r.kind) === "urgent").reduce((s, r) => s + r._count, 0);

  const catLabel: Record<NotifCategory, string> = {
    bookings: L("תורים", "Bookings"), customers: L("לקוחות", "Customers"), community: L("קהילה ופניות", "Community & support"),
    money: L("כסף", "Money"), marketing: L("שיווק ו-AI", "Marketing & AI"), system: L("מערכת", "System"),
  };
  const catIcon: Record<NotifCategory, React.ReactNode> = {
    bookings: <CalendarCheck size={14} />, customers: <Users size={14} />, community: <MessageCircle size={14} />,
    money: <Wallet size={14} />, marketing: <Megaphone size={14} />, system: <Settings2 size={14} />,
  };
  const prioLabel: Record<NotifPriority, string> = { urgent: L("דחוף", "Urgent"), high: L("חשוב", "High"), normal: "", low: L("נמוך", "Low") };
  const prioTone: Record<NotifPriority, string> = { urgent: "bg-danger/15 text-danger", high: "bg-warning/15 text-warning", normal: "", low: "bg-surface-2 text-muted" };
  const icon = (k: string) => k === "booking_created" ? <CalendarCheck size={16} /> : k === "booking_cancelled" ? <CalendarX size={16} /> : k === "booking_rescheduled" ? <CalendarClock size={16} /> : k === "booking_pending" ? <Clock size={16} /> : catIcon[categoryOf(k)] ?? <Bell size={16} />;
  const tone = (k: string) => k === "booking_cancelled" ? "text-danger bg-danger/10" : k === "booking_pending" ? "text-warning bg-warning/10" : k.startsWith("booking") ? "text-gold bg-gold/10" : "text-muted bg-surface-2";
  const href = (o: Partial<Record<keyof SP, string | undefined>>) => {
    const p = new URLSearchParams();
    const v: Record<string, string | undefined> = { cat: cat ?? undefined, unread: unreadOnly ? "1" : undefined, view: archived ? "archived" : undefined, q: q || undefined, ...o };
    for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
    const s = p.toString();
    return s ? `/notifications?${s}` : "/notifications";
  };
  const visibleCats = NOTIF_CATEGORIES.filter((c) => canSeeBookingNotifications(user.role) || c !== "bookings");

  // Needs-attention first (unread urgent), then everything grouped by day.
  const attention = archived ? [] : items.filter((n) => !n.readAt && priorityOf(n.kind, n.level) === "urgent");
  const attentionIds = new Set(attention.map((n) => n.id));
  const rest = items.filter((n) => !attentionIds.has(n.id));
  const groups = groupByDay(rest);
  const dayTitle = (k: string) => k === "today" ? L("היום", "Today") : k === "yesterday" ? L("אתמול", "Yesterday") : new Date(k + "T12:00:00").toLocaleDateString(he ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

  const Row = ({ n }: { n: (typeof items)[number] }) => {
    const pr = priorityOf(n.kind, n.level);
    const c = categoryOf(n.kind);
    return (
      <Card className={`p-0 ${n.readAt ? "opacity-70" : pr === "urgent" ? "border-danger/50" : "border-gold/40"}`}>
        <div className="flex items-start gap-3 p-3 sm:p-4">
          <input type="checkbox" name="id" value={n.id} aria-label={L("בחירה", "Select")} className="mt-2.5 h-4 w-4 shrink-0 accent-[var(--gold,#c8a46e)]" />
          <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${tone(n.kind)}`}>{icon(n.kind)}</span>
          <a href={`/api/notifications/${n.id}/open`} className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-semibold">{n.title}</p>
              {!n.readAt && <span className="h-2 w-2 rounded-full bg-gold" aria-label={L("לא נקרא", "Unread")} />}
              {pr !== "normal" && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${prioTone[pr]}`}>{prioLabel[pr]}</span>}
            </div>
            {n.body && <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-muted">{n.body}</p>}
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted"><span className="inline-flex items-center gap-1">{catIcon[c]}{catLabel[c]}</span><span>· {formatDateTime(n.createdAt, locale)}</span></p>
          </a>
          <div className="flex shrink-0 flex-col gap-1">
            {archived ? (
              <button name="op" value={`unarchive:${n.id}`} title={L("שחזור", "Restore")} className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted hover:text-text"><RotateCcw size={14} /></button>
            ) : (
              <>
                {!n.readAt && <button name="op" value={`read:${n.id}`} title={L("סימון כנקרא", "Mark read")} className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted hover:text-gold"><Check size={14} /></button>}
                <button name="op" value={`archive:${n.id}`} title={L("העברה לארכיון", "Archive")} className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted hover:text-text"><Archive size={14} /></button>
              </>
            )}
          </div>
        </div>
      </Card>
    );
  };

  return (
    <>
      <PageHeader title={L("מרכז התראות", "Notification center")} subtitle={L("כל אירוע במערכת נרשם כאן — מסודר לפי עדיפות, קטגוריה ויום.", "Every event in the system, sorted by priority, category and day.")} />

      {!archived && (
        <Card className="mb-4 p-4">
          <p className="text-sm font-semibold">{L("סיכום היום", "Today's digest")}</p>
          <p className="mt-1 text-xs text-muted">
            {todayTotal === 0 ? L("עוד לא היו התראות היום.", "No notifications yet today.") : `${todayTotal} ${L("התראות היום", "today")} · ${totalUnread} ${L("לא נקראו", "unread")}`}
            {urgentUnread > 0 && <span className="ms-1 font-semibold text-danger">· {urgentUnread} {L("דורשות טיפול", "need action")}</span>}
          </p>
          {todayTotal > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {visibleCats.filter((c) => todayBy[c] > 0).map((c) => (
                <span key={c} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs">{catIcon[c]}{catLabel[c]} · {todayBy[c]}</span>
              ))}
            </div>
          )}
        </Card>
      )}

      {canSeeBookingNotifications(user.role) && !archived && <div className="mb-4"><PushSettings vapidKey={vapidPublicKey()} devices={devices} he={he} /></div>}

      <form action="/notifications" className="mb-3 flex items-center gap-2">
        {cat && <input type="hidden" name="cat" value={cat} />}
        {archived && <input type="hidden" name="view" value="archived" />}
        {unreadOnly && <input type="hidden" name="unread" value="1" />}
        <label className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder={L("חיפוש בהתראות…", "Search notifications…")} className="h-10 w-full rounded-full border border-border bg-surface ps-9 pe-3 text-sm outline-none focus:border-gold" />
        </label>
        {q && <Link href={href({ q: undefined })} className="text-xs text-muted underline">{L("ניקוי", "Clear")}</Link>}
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={href({ cat: undefined })} className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${!cat ? "border-gold bg-gold/15 text-gold" : "border-border text-muted hover:text-text"}`}>{L("הכל", "All")}{totalUnread > 0 && <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold text-black">{totalUnread}</span>}</Link>
        {visibleCats.map((c) => (
          <Link key={c} href={href({ cat: c })} className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${cat === c ? "border-gold bg-gold/15 text-gold" : "border-border text-muted hover:text-text"} ${muted.has(c) ? "line-through decoration-muted/60" : ""}`}>
            {catIcon[c]}{catLabel[c]}{unreadBy[c] > 0 && <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold text-black">{unreadBy[c]}</span>}
          </Link>
        ))}
        <span className="ms-auto flex gap-2">
          <Link href={href({ unread: unreadOnly ? undefined : "1" })} className={`inline-flex h-9 items-center rounded-full border px-3 text-sm ${unreadOnly ? "border-gold text-gold" : "border-border text-muted"}`}>{L("רק שלא נקראו", "Unread only")}</Link>
          <Link href={href({ view: archived ? undefined : "archived" })} className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-sm ${archived ? "border-gold text-gold" : "border-border text-muted"}`}><Archive size={14} />{L("ארכיון", "Archive")}{archivedCount > 0 && ` (${archivedCount})`}</Link>
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState title={q ? L("לא נמצאו התראות לחיפוש", "No matches") : archived ? L("הארכיון ריק", "Archive is empty") : L("אין התראות", "No notifications")} />
      ) : (
        <ActionForm action={notifCommandAction} showSuccess={false}>
          {cat && <input type="hidden" name="cat" value={cat} />}
          {q && <input type="hidden" name="q" value={q} />}
          {archived && <input type="hidden" name="view" value="archived" />}
          <div className="sticky top-0 z-10 -mx-1 mb-3 flex flex-wrap items-center gap-2 bg-bg/90 px-1 py-2 backdrop-blur">
            <span className="text-xs text-muted">{L("לבחורים:", "Selected:")}</span>
            {archived ? (
              <button name="op" value="unarchive" className="h-8 rounded-full border border-border px-3 text-xs hover:border-gold">{L("שחזור", "Restore")}</button>
            ) : (
              <>
                <button name="op" value="read" className="h-8 rounded-full border border-border px-3 text-xs hover:border-gold">{L("סימון כנקרא", "Mark read")}</button>
                <button name="op" value="unread" className="h-8 rounded-full border border-border px-3 text-xs hover:border-gold">{L("כלא נקרא", "Mark unread")}</button>
                <button name="op" value="archive" className="h-8 rounded-full border border-border px-3 text-xs hover:border-gold">{L("לארכיון", "Archive")}</button>
              </>
            )}
            {!archived && (
              <span className="ms-auto flex gap-2">
                <button name="op" value="read:*" className="h-8 rounded-full bg-surface-2 px-3 text-xs hover:text-gold">{L("הכל כנקרא", "All read")}{cat || q ? L(" (בסינון)", " (filtered)") : ""}</button>
                <button name="op" value="archive_read:*" className="h-8 rounded-full bg-surface-2 px-3 text-xs hover:text-gold">{L("ארכוב כל שנקראו", "Archive all read")}</button>
              </span>
            )}
          </div>

          {attention.length > 0 && (
            <section className="mb-5">
              <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-danger"><AlertTriangle size={15} />{L("דורש טיפול", "Needs action")} ({attention.length})</h2>
              <div className="space-y-2">{attention.map((n) => <Row key={n.id} n={n} />)}</div>
            </section>
          )}
          {groups.map((g) => (
            <section key={g.key} className="mb-5">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{dayTitle(g.key)} · {g.items.length}</h2>
              <div className="space-y-2">{g.items.map((n) => <Row key={n.id} n={n} />)}</div>
            </section>
          ))}
          {items.length === 200 && <p className="text-center text-xs text-muted">{L("מוצגות 200 האחרונות — השתמשו בחיפוש או בסינון.", "Showing the latest 200 — use search or filters.")}</p>}
        </ActionForm>
      )}

      <details className="mt-6 rounded-2xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-semibold">{L("העדפות התראות", "Notification preferences")}</summary>
        <p className="mt-2 text-xs text-muted">{L("קטגוריה מושתקת לא נספרת בפעמון ובמרכז הפיקוד, אבל נשארת כאן לעיון. שום התראה לא נמחקת.", "A muted category is not counted in the bell or dashboard but stays here. Nothing is deleted.")}</p>
        <ActionForm action={saveNotifPrefsAction} className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            {visibleCats.map((c) => (
              <label key={c} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm">
                <input type="checkbox" name="muted" value={c} defaultChecked={muted.has(c)} />{L("השתקת", "Mute")} {catLabel[c]}
              </label>
            ))}
          </div>
          <SubmitButton size="sm">{L("שמירה", "Save")}</SubmitButton>
        </ActionForm>
      </details>
    </>
  );
}
