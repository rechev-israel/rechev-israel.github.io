import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { answerConsultationAction, consultationStatusAction } from "@/server/actions/consultations";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "ייעוץ אישי" };
export const dynamic = "force-dynamic";

/** Personal hairstyle consultations sent from MY il.cutzz. Only your answer reaches the customer. */
export default async function ConsultationsPage() {
  const { user, t, locale, allowed } = await pageGuard("crm.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const rows = await db.consultationRequest.findMany({ where: { businessId: user.businessId }, orderBy: [{ status: "desc" }, { createdAt: "desc" }], take: 60 });
  const people = await db.customer.findMany({ where: { id: { in: rows.map((r) => r.customerId) } }, select: { id: true, firstName: true, lastName: true } });
  const ST: Record<string, [string, "warning" | "success" | "neutral"]> = { OPEN: [L("ממתין לתשובה", "Awaiting answer"), "warning"], ANSWERED: [L("נענה", "Answered"), "success"], CLOSED: [L("סגור", "Closed"), "neutral"] };
  return (
    <div className="space-y-5">
      <PageHeader title={L("ייעוץ אישי", "Personal consultations")} subtitle={L("לקוחות שואלים על תספורת לפני התור. התשובה שלך מופיעה אצלם ב־MY il.cutzz.", "Customers ask for hairstyle advice before their visit. Your answer appears in their MY il.cutzz.")} />
      {!rows.length ? <EmptyState title={L("אין בקשות ייעוץ", "No consultation requests")} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((r) => {
            const c = people.find((x) => x.id === r.customerId);
            return (
              <Card key={r.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c ? <Link href={`/crm/${c.id}`} className="hover:text-gold">{[c.firstName, c.lastName].filter(Boolean).join(" ")}</Link> : "—"}</p>
                    <p className="text-xs text-muted">{formatDateTime(r.createdAt, locale)}</p>
                  </div>
                  <Badge tone={ST[r.status]?.[1] ?? "neutral"}>{ST[r.status]?.[0] ?? r.status}</Badge>
                </div>
                <p className="whitespace-pre-wrap text-sm">{r.question}</p>
                {(r.preferredStyle || r.goals) && <p className="text-sm text-muted">{r.preferredStyle && <>{L("סגנון מועדף", "Preferred style")}: <b>{r.preferredStyle}</b> </>}{r.goals && <>· {L("מטרות", "Goals")}: {r.goals}</>}</p>}
                {(r.inspoPhotoId || r.currentPhotoId) && (
                  <div className="flex gap-2">
                    {r.inspoPhotoId && <a href={`/api/admin/photos/${r.inspoPhotoId}`} target="_blank" rel="noopener"><img src={`/api/admin/photos/${r.inspoPhotoId}`} alt={L("השראה", "Inspiration")} className="h-24 w-24 rounded-lg object-cover" /></a>}
                    {r.currentPhotoId && <a href={`/api/admin/photos/${r.currentPhotoId}`} target="_blank" rel="noopener"><img src={`/api/admin/photos/${r.currentPhotoId}`} alt={L("השיער היום", "Current hair")} className="h-24 w-24 rounded-lg object-cover" /></a>}
                  </div>
                )}
                {r.answer && <div className="rounded-lg border border-border bg-surface-2 p-3 text-sm"><p className="text-xs text-muted">{L("התשובה שלך", "Your answer")}</p><p className="whitespace-pre-wrap">{r.answer}</p></div>}
                {r.status !== "CLOSED" && (
                  <ActionForm action={answerConsultationAction} className="space-y-2 border-t border-border pt-3">
                    <input type="hidden" name="id" value={r.id} />
                    <textarea name="answer" rows={3} maxLength={2000} defaultValue={r.answer ?? ""} required className="w-full rounded-lg border border-border bg-transparent p-2 text-sm" placeholder={L("התשובה שלך ללקוח…", "Your answer…")} />
                    <SubmitButton size="sm">{r.answer ? L("עדכון תשובה", "Update answer") : L("שליחת תשובה", "Send answer")}</SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={consultationStatusAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value={r.status === "CLOSED" ? "OPEN" : "CLOSED"} /><SubmitButton size="sm" variant="ghost">{r.status === "CLOSED" ? L("פתיחה מחדש", "Reopen") : L("סגירת הבקשה", "Close")}</SubmitButton></ActionForm>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
