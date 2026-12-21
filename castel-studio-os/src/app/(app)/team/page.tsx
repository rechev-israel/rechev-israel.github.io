import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatILS } from "@/lib/utils";
import { barberCustomers, barberStats } from "@/server/services/team";
import { removeStaffPhotoAction, setStaffPhotoAction } from "@/server/actions/team";
import { ActionForm, SubmitButton } from "@/components/forms";
import { StaffPhotoInput } from "@/components/team/photo-input";
import { BookableSwitch } from "@/components/team/bookable-switch";
import { setStaffBookableAction } from "@/server/actions/online-booking";
import { can } from "@/server/auth/rbac";
import { Badge, Card, CardTitle, EmptyState, Notice, PageHeader, Stat, Table, Td, Th, buttonClass } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const dynamic = "force-dynamic";

const photoUrl = (id: string, v: Date | null) => `/api/public/booking/staff/${id}/photo?v=${v?.getTime() ?? 0}`;

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ staff?: string }> }) {
  const { user, t, locale, allowed } = await pageGuard("team.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const L = (he: string, en: string) => (locale === "he" ? he : en);
  const sp = await searchParams;
  const barber = user.role === "BARBER";
  const canToggle = can(user.role, "services.edit");
  const sw = (m: { id: string; acceptsBookings: boolean }) => canToggle ? <BookableSwitch id={m.id} on={m.acceptsBookings} action={setStaffBookableAction} labelOn={L("מקבל תורים באתר", "Takes online bookings")} labelOff={L("לא מקבל תורים באתר", "Not taking online bookings")} /> : null;

  const team = await db.user.findMany({
    where: { businessId: user.businessId, isActive: true, ...(barber ? { id: user.id } : { OR: [{ role: "BARBER" }, { acceptsBookings: true }] }) },
    select: { id: true, name: true, role: true, acceptsBookings: true, photoUpdatedAt: true, photoMime: true },
    orderBy: { createdAt: "asc" },
  });
  // A barber always sees only himself; the owner picks a barber (or sees the overview).
  const selectedId = barber ? user.id : team.some((m) => m.id === sp.staff) ? sp.staff! : null;

  if (!selectedId) {
    const stats = await Promise.all(team.map((m) => barberStats(user.businessId, m.id)));
    return (
      <>
        <PageHeader title={L("ספרים ונתונים", "Barbers & numbers")} subtitle={L("כל ספר רואה רק את היומן, הלקוחות והנתונים שלו. כאן אתה רואה את כולם.", "Each barber sees only his own calendar, customers and numbers. Here you see everyone.")} />
        {!team.length ? (
          <EmptyState title={L("עדיין אין ספרים", "No barbers yet")}>{L("מוסיפים ספר בהגדרות ← משתמשים (תפקיד: ספר).", "Add a barber in Settings → Users (role: barber).")}</EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {team.map((m, i) => (
              <Card key={m.id} className="transition hover:border-gold/50">
                <Link href={`/team?staff=${m.id}`} className="block">
                  <div className="mb-3 flex items-center gap-3">
                    {m.photoMime ? <img src={photoUrl(m.id, m.photoUpdatedAt)} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-lg text-gold">{m.name.slice(0, 1)}</div>}
                    <div className="min-w-0">
                      <div className="truncate font-bold">{m.name}</div>
                      <Badge tone={m.acceptsBookings ? "success" : "neutral"}>{m.acceptsBookings ? L("מקבל תורים באתר", "Bookable online") : L("לא מופיע באתר", "Not on the website")}</Badge>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div><div className="text-lg font-bold text-text">{stats[i].completed}</div><div className="text-muted">{L("הושלמו (30 יום)", "Done (30d)")}</div></div>
                    <div><div className="text-lg font-bold text-text">{formatILS(stats[i].completedRevenue, locale)}</div><div className="text-muted">{L("הכנסות", "Revenue")}</div></div>
                    <div><div className="text-lg font-bold text-text">{stats[i].upcoming}</div><div className="text-muted">{L("תורים קרובים", "Upcoming")}</div></div>
                  </div>
                </Link>
                {canToggle && <div className="mt-3">{sw(m)}</div>}
              </Card>
            ))}
          </div>
        )}
        <Notice tone="neutral" className="mt-4">{L("ספר חדש: הגדרות ← משתמשים ← תפקיד \"ספר\". המתג בכל כרטיס קובע אם הספר מופיע ללקוחות בקביעת תור באתר.", "New barber: Settings → Users → role \"Barber\". Use the switch on each card to show or hide him for customers.")}</Notice>
      </>
    );
  }

  const me = team.find((m) => m.id === selectedId)!;
  const [s, customers] = await Promise.all([barberStats(user.businessId, me.id), barberCustomers(user.businessId, me.id)]);
  const own = me.id === user.id;
  return (
    <>
      <PageHeader
        title={own ? L("הנתונים שלי", "My numbers") : me.name}
        subtitle={L("30 הימים האחרונים · רק התורים והלקוחות של ", "Last 30 days · only the appointments and customers of ") + me.name}
        actions={<div className="flex gap-2">
          <Link href={barber ? "/bookings" : `/bookings?staff=${me.id}`} className={buttonClass("primary", "sm")}>{own ? L("היומן שלי", "My calendar") : L("היומן של ", "Calendar of ") + me.name}</Link>
          {!barber && <Link href="/team" className={buttonClass("ghost", "sm")}>{L("כל הספרים", "All barbers")}</Link>}
        </div>}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={L("תורים שהושלמו", "Completed")} value={s.completed} hint={L(`מתוך ${s.total} תורים`, `of ${s.total} appointments`)} />
        <Stat label={L("הכנסות", "Revenue")} value={formatILS(s.completedRevenue, locale)} hint={s.avgTicket != null ? L(`ממוצע ${formatILS(s.avgTicket, locale)} לתור`, `avg ${formatILS(s.avgTicket, locale)}`) : undefined} />
        <Stat label={L("לקוחות", "Customers")} value={s.unique} hint={L(`${s.returning} חוזרים`, `${s.returning} returning`)} />
        <Stat label={L("תורים קרובים", "Upcoming")} value={s.upcoming} />
        <Stat label={L("ביטולים", "Cancelled")} value={s.cancelled} hint={s.cancellationRate != null ? `${s.cancellationRate}%` : undefined} />
        <Stat label={L("לא הגיעו", "No-shows")} value={s.noShow} hint={s.noShowRate != null ? `${s.noShowRate}%` : undefined} />
        <Stat label={L("לקוחות מאז ומעולם", "All-time customers")} value={s.allTimeCustomers} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>{own ? L("הלקוחות שלי", "My customers") : L("הלקוחות של ", "Customers of ") + me.name}</CardTitle>
          {!customers.length ? <EmptyState title={L("עדיין אין לקוחות", "No customers yet")} /> : (
            <Table>
              <thead><tr><Th>{L("שם", "Name")}</Th><Th>{L("טלפון", "Phone")}</Th><Th>{L("ביקורים", "Visits")}</Th><Th>{L("ביקור אחרון", "Last visit")}</Th><Th>{L("תור הבא", "Next")}</Th></tr></thead>
              <tbody>{customers.map((c) => (
                <tr key={c.id}>
                  <Td className="font-medium">{c.name}</Td>
                  <Td><a href={`tel:${c.phone}`} dir="ltr" className="text-gold">{c.phone}</a></Td>
                  <Td>{c.visits}</Td>
                  <Td className="whitespace-nowrap">{c.last ? formatDate(c.last, locale) : "—"}</Td>
                  <Td className="whitespace-nowrap">{c.next ? formatDateTime(c.next, locale) : "—"}</Td>
                </tr>
              ))}</tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardTitle>{L("תמונה ללקוחות", "Photo for customers")}</CardTitle>
          <div className="mb-3 flex items-center gap-3">
            {me.photoMime ? <img src={photoUrl(me.id, me.photoUpdatedAt)} alt="" className="h-20 w-20 rounded-full object-cover" /> : <div className="grid h-20 w-20 place-items-center rounded-full bg-surface-2 text-2xl text-gold">{me.name.slice(0, 1)}</div>}
            <p className="text-xs text-muted">{L("הלקוחות רואים את התמונה והשם כשהם בוחרים ספר בקביעת תור באתר.", "Customers see this photo and name when choosing a barber on the website.")}</p>
          </div>
          <ActionForm action={setStaffPhotoAction} className="space-y-3" resetOnSuccess>
            <input type="hidden" name="staffId" value={me.id} />
            <StaffPhotoInput label={L("בחירת תמונה", "Choose a photo")} />
            <SubmitButton>{L("שמירת תמונה", "Save photo")}</SubmitButton>
          </ActionForm>
          {me.photoMime && (
            <ActionForm action={removeStaffPhotoAction} className="mt-2">
              <input type="hidden" name="staffId" value={me.id} />
              <SubmitButton variant="ghost" size="sm">{L("הסרת תמונה", "Remove photo")}</SubmitButton>
            </ActionForm>
          )}
          {canToggle && <div className="mt-3">{sw(me)}</div>}
          {!me.acceptsBookings && !canToggle && <Notice tone="warning" className="mt-3">{L("הספר עדיין לא מופיע באתר. מפעילים ב: תורים ← הזמנה אונליין ← \"מקבל תורים\".", "Not shown on the website yet. Turn on in Bookings → Online booking → \"Bookable\".")}</Notice>}
        </Card>
      </div>
    </>
  );
}
