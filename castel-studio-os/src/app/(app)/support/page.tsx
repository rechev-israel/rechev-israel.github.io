import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { formatDateTime } from "@/lib/utils";
import { supportAdmin } from "@/server/services/support";
import { answerSupportAction, supportStatusAction } from "@/server/actions/community";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "פניות ותמיכה" };
export const dynamic = "force-dynamic";

/** Private questions, problems and feedback sent from MY il.cutzz. Only owners/managers see them. */
export default async function SupportPage() {
  const { user, t, locale, allowed } = await pageGuard("crm.view");
  if (!allowed || (user.role !== "OWNER" && user.role !== "MANAGER")) return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const rows = await supportAdmin(user.businessId);
  const TOPIC: Record<string, string> = { question: L("שאלה", "Question"), problem: L("בעיה", "Problem"), feedback: L("משוב פרטי", "Private feedback"), other: L("אחר", "Other") };
  const ST: Record<string, [string, "warning" | "success" | "neutral"]> = { OPEN: [L("ממתין", "Open"), "warning"], ANSWERED: [L("נענה", "Answered"), "success"], CLOSED: [L("סגור", "Closed"), "neutral"] };
  return (
    <div className="space-y-5">
      <PageHeader title={L("פניות ותמיכה", "Support")} subtitle={L("פניות פרטיות מלקוחות דרך MY il.cutzz. התשובה שלך מופיעה אצלם במרכז ההתראות. לא מתפרסם בשום מקום.", "Private requests from customers via MY il.cutzz. Your answer appears in their notification center. Never public.")} />
      {!rows.length ? <EmptyState title={L("אין פניות", "No requests")} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((r) => (
            <Card key={r.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{r.customer ? <Link href={`/crm/${r.customer.id}`} className="hover:text-gold">{[r.customer.firstName, r.customer.lastName].filter(Boolean).join(" ")}</Link> : "—"} · <span className="text-sm text-muted">{TOPIC[r.topic] ?? r.topic}</span></p>
                  <p className="text-xs text-muted">{formatDateTime(r.createdAt, locale)}{r.customer?.phone ? ` · ${r.customer.phone}` : ""}</p>
                </div>
                <Badge tone={ST[r.status]?.[1] ?? "neutral"}>{ST[r.status]?.[0] ?? r.status}</Badge>
              </div>
              <p className="whitespace-pre-wrap text-sm">{r.message}</p>
              {r.appointmentId && <p className="text-xs"><Link href={`/bookings?appointment=${r.appointmentId}`} className="text-gold">{L("לתור המקושר", "Linked appointment")}</Link></p>}
              {r.photoId && <a href={`/api/admin/photos/${r.photoId}`} target="_blank" rel="noopener"><img src={`/api/admin/photos/${r.photoId}`} alt="" className="h-24 w-24 rounded-lg object-cover" /></a>}
              {r.status !== "CLOSED" && (
                <ActionForm action={answerSupportAction} className="space-y-2 border-t border-border pt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <textarea name="answer" rows={3} maxLength={1500} defaultValue={r.answer ?? ""} required className="w-full rounded-lg border border-border bg-transparent p-2 text-sm" placeholder={L("התשובה שלך…", "Your answer…")} />
                  <SubmitButton size="sm">{r.answer ? L("עדכון תשובה", "Update answer") : L("שליחת תשובה", "Send answer")}</SubmitButton>
                </ActionForm>
              )}
              {r.status === "CLOSED" && r.answer && <p className="rounded-lg border border-border bg-surface-2 p-3 text-sm">{r.answer}</p>}
              <ActionForm action={supportStatusAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value={r.status === "CLOSED" ? "OPEN" : "CLOSED"} /><SubmitButton size="sm" variant="ghost">{r.status === "CLOSED" ? L("פתיחה מחדש", "Reopen") : L("סגירה", "Close")}</SubmitButton></ActionForm>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
