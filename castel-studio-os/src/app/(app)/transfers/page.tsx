import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { zonedParts } from "@/lib/dates";
import { formatDateTime } from "@/lib/utils";
import { decideTransferAction } from "@/server/actions/models";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "העברת תורים" };
export const dynamic = "force-dynamic";
const pad = (n: number) => String(n).padStart(2, "0");

/** Customers asking to hand their appointment to someone else. The appointment stays as it is until you decide. */
export default async function TransfersPage() {
  const { user, t, locale, allowed } = await pageGuard("bookings.view");
  if (!allowed || user.role === "BARBER") return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const canDecide = user.role === "OWNER" || user.role === "MANAGER";
  const rows = await db.appointmentTransfer.findMany({ where: { businessId: user.businessId }, orderBy: [{ status: "desc" }, { createdAt: "desc" }], take: 60 });
  const appts = await db.appointment.findMany({ where: { id: { in: rows.map((r) => r.appointmentId) } }, select: { id: true, startsAt: true, status: true, service: { select: { nameHe: true } } } });
  const people = await db.customer.findMany({ where: { id: { in: rows.map((r) => r.fromCustomerId) } }, select: { id: true, firstName: true, lastName: true, phone: true } });
  const ST: Record<string, [string, "warning" | "success" | "danger" | "neutral"]> = { PENDING: [L("ממתין להחלטה שלך", "Awaiting you"), "warning"], APPROVED: [L("הועבר", "Transferred"), "success"], REJECTED: [L("נדחה", "Rejected"), "danger"], CANCELLED: [L("בוטל ע״י הלקוח", "Cancelled"), "neutral"] };
  return (
    <div className="space-y-5">
      <PageHeader title={L("העברת תורים", "Appointment transfers")} subtitle={L("לקוח ביקש להעביר את התור שלו לאדם אחר. עד שתאשר, התור נשאר בדיוק כמו שהוא.", "A customer asked to hand their appointment to someone else. Nothing changes until you approve.")} />
      {!rows.length ? <EmptyState title={L("אין בקשות העברה", "No transfer requests")} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((r) => {
            const a = appts.find((x) => x.id === r.appointmentId), f = people.find((x) => x.id === r.fromCustomerId);
            const p = a ? zonedParts(a.startsAt) : null;
            return (
              <Card key={r.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{f ? <Link href={`/crm/${f.id}`} className="hover:text-gold">{[f.firstName, f.lastName].filter(Boolean).join(" ")}</Link> : "—"} → {r.toName}</p>
                    <p className="text-sm text-muted" dir="ltr">{r.toPhone}</p>
                    {a && p && <p className="text-sm"><b className="text-gold">{pad(p.day)}.{pad(p.month)} · {pad(p.hour)}:{pad(p.minute)}</b> · {a.service?.nameHe ?? ""}</p>}
                    <p className="text-xs text-muted">{L("נשלחה", "Sent")} {formatDateTime(r.createdAt, locale)}</p>
                  </div>
                  <Badge tone={ST[r.status][1]}>{ST[r.status][0]}</Badge>
                </div>
                {r.status === "PENDING" && canDecide && (
                  <div className="flex gap-2 border-t border-border pt-3">
                    <ActionForm action={decideTransferAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="1" /><SubmitButton size="sm">{L("אישור העברה", "Approve")}</SubmitButton></ActionForm>
                    <ActionForm action={decideTransferAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="0" /><SubmitButton size="sm" variant="danger">{L("דחייה", "Reject")}</SubmitButton></ActionForm>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
