import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { db } from "@/lib/db";
import { formatDateTime, fullName } from "@/lib/utils";
import { reviewSubmissionAction, testimonialAction } from "@/server/actions/learning";
import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Select, Textarea } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "שיעורי בית" };
export const dynamic = "force-dynamic";

/** Homework review, portfolio approval and testimonials. */
export default async function HomeworkPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { user, t, locale, allowed } = await pageGuard("academy.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const L = (h: string, e: string) => (locale === "he" ? h : e), all = (await searchParams).all === "1", edit = can(user.role, "academy.edit");
  const [rows, testimonials] = await Promise.all([
    db.homeworkSubmission.findMany({ where: { businessId: user.businessId, ...(all ? {} : { status: "SUBMITTED" }) }, orderBy: { createdAt: all ? "desc" : "asc" }, take: 60 }),
    db.studentTestimonial.findMany({ where: { businessId: user.businessId }, orderBy: { updatedAt: "desc" } }),
  ]);
  const [students, modules, media] = await Promise.all([
    db.student.findMany({ where: { businessId: user.businessId, id: { in: [...rows, ...testimonials].map((r) => r.studentId) } }, select: { id: true, firstName: true, lastName: true } }),
    db.courseModule.findMany({ where: { id: { in: rows.flatMap((r) => (r.moduleId ? [r.moduleId] : [])) } }, select: { id: true, number: true, titleHe: true } }),
    db.studentMedia.findMany({ where: { businessId: user.businessId, id: { in: rows.flatMap((r) => r.mediaIds) } }, select: { id: true, mime: true } }),
  ]);
  const name = (id: string) => { const s = students.find((x) => x.id === id); return s ? fullName(s) : "—"; };
  return (
    <>
      <Link href="/academy" className="mb-2 inline-flex min-h-9 items-center text-xs text-muted hover:text-gold">← {t.academy.title}</Link>
      <PageHeader title={L("שיעורי בית והמלצות", "Homework & testimonials")} actions={<Link href={all ? "/academy/homework" : "/academy/homework?all=1"} className="text-sm text-gold underline">{all ? L("רק ממתינים", "Only waiting") : L("כל ההגשות", "All submissions")}</Link>} />
      <div className="space-y-4">
        {rows.length ? rows.map((w) => { const m = modules.find((x) => x.id === w.moduleId); return (
          <Card key={w.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><b>{name(w.studentId)}</b><span className="text-xs text-muted">{m ? `${m.number}. ${m.titleHe} · ` : ""}{formatDateTime(w.createdAt, locale)}</span></div>
            {w.text && <p className="whitespace-pre-wrap text-sm">{w.text}</p>}
            {w.linkUrl && <a href={w.linkUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-sm text-gold underline" dir="ltr">{w.linkUrl}</a>}
            {w.mediaIds.length > 0 && <div className="flex flex-wrap gap-2">{w.mediaIds.map((id) => media.find((x) => x.id === id)?.mime.startsWith("video/")
              ? <video key={id} src={`/api/student/media/${id}`} controls playsInline preload="metadata" className="h-56 rounded-lg" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img key={id} src={`/api/student/media/${id}`} alt="" loading="lazy" className="h-56 rounded-lg object-cover" />)}</div>}
            {edit && (
              <ActionForm action={reviewSubmissionAction.bind(null, w.id)} className="space-y-3">
                <Textarea name="feedback" rows={2} maxLength={2000} defaultValue={w.feedback ?? ""} placeholder={L("משוב לתלמיד", "Feedback for the student")} />
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <Select name="status" defaultValue={w.status === "SUBMITTED" ? "APPROVED" : w.status} className="w-auto"><option value="APPROVED">{L("אושר", "Approved")}</option><option value="REDO">{L("לתקן ולשלוח שוב", "Please redo")}</option><option value="SUBMITTED">{L("עוד לא נבדק", "Not reviewed")}</option></Select>
                  {w.mediaIds.length > 0 && <label className="flex items-center gap-2"><input type="checkbox" name="portfolio" defaultChecked={w.portfolio} />{L("לתיק העבודות", "Add to portfolio")}</label>}
                  {w.publicConsentAt ? <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={w.published} />{L("להציג בעמוד האקדמיה (התלמיד אישר)", "Show on the academy page (student agreed)")}</label> : w.mediaIds.length > 0 && <span className="text-xs text-muted">{L("התלמיד לא אישר פרסום", "No publishing consent")}</span>}
                  <SubmitButton size="sm">{t.common.save}</SubmitButton>
                </div>
              </ActionForm>
            )}
          </Card>); }) : <EmptyState title={all ? t.common.empty : L("אין הגשות שממתינות לבדיקה", "Nothing waiting for review")} />}
        <Card>
          <CardTitle>{L("המלצות מתלמידים", "Student testimonials")}</CardTitle>
          <p className="mb-3 text-xs text-muted">{L("נכתבו על ידי התלמידים באזור האישי, עם אישור פרסום. אפשר לפרסם או להסתיר, לא לשנות את המילים.", "Written by students with consent. You can publish or hide, not edit.")}</p>
          {testimonials.length ? <ul className="space-y-3">{testimonials.map((x) => (
            <li key={x.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-2 p-3 text-sm"><div className="min-w-0 flex-1"><p className="whitespace-pre-wrap">{x.text}</p><p className="mt-1 text-xs text-muted">{x.displayName} ({name(x.studentId)})</p></div>
              <div className="flex items-center gap-2">{x.published && <Badge tone="success">{L("באתר", "Live")}</Badge>}{edit && <InlineAction action={testimonialAction} fields={{ id: x.id, publish: x.published ? "0" : "1" }} variant="secondary">{x.published ? L("הסתרה", "Hide") : L("פרסום", "Publish")}</InlineAction>}</div></li>))}</ul> : <EmptyState title={t.common.empty} />}
        </Card>
      </div>
    </>
  );
}
