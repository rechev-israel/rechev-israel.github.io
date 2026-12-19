import { pageGuard } from "@/server/auth/guard";
import { formatDateTime } from "@/lib/utils";
import { communityAdmin } from "@/server/services/community";
import { communityCommandAction, publishCustomerPhotoAction, savePollAction, savePostAction } from "@/server/actions/community";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";
import { MediaInput } from "@/components/community/media-input";

export const metadata = { title: "קהילה" };
export const dynamic = "force-dynamic";

const input = "w-full rounded-lg border border-border bg-transparent p-2 text-sm";

/** Stories, community gallery, look of the week and style polls on the customer site. Nothing is public until you publish it. */
export default async function CommunityPage() {
  const { user, t, locale, allowed } = await pageGuard("crm.view");
  if (!allowed || (user.role !== "OWNER" && user.role !== "MANAGER")) return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const { posts, polls, consented } = await communityAdmin(user.businessId);
  const now = Date.now();
  const ST: Record<string, [string, "success" | "warning" | "neutral"]> = { PUBLISHED: [L("מפורסם", "Published"), "success"], DRAFT: [L("טיוטה", "Draft"), "neutral"], HIDDEN: [L("מוסתר", "Hidden"), "warning"] };
  const PST: Record<string, [string, "success" | "warning" | "neutral"]> = { OPEN: [L("פתוח", "Open"), "success"], DRAFT: [L("טיוטה", "Draft"), "neutral"], CLOSED: [L("סגור", "Closed"), "warning"] };
  return (
    <div className="space-y-6">
      <PageHeader title={L("קהילה", "Community")} subtitle={L("סטוריז, גלריית הקהילה, לוק השבוע וסקרי סגנון באתר הלקוחות. שום דבר לא מופיע באתר לפני שאתה מפרסם. תמונות של לקוחות — רק באישור שלהם.", "Stories, community gallery, look of the week and style polls on the customer site. Nothing goes public until you publish it. Customer photos only with their consent.")} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">{L("פוסט חדש", "New post")}</h2>
          <ActionForm action={savePostAction} className="space-y-3" resetOnSuccess>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-1"><input type="radio" name="kind" value="story" defaultChecked /> {L("סטורי (24 שעות)", "Story (24h)")}</label>
              <label className="flex items-center gap-1"><input type="radio" name="kind" value="community" /> {L("גלריית הקהילה", "Community gallery")}</label>
            </div>
            <MediaInput label={L("תמונה או סרטון קצר", "Photo or short video")} required />
            <input name="styleName" maxLength={60} className={input} placeholder={L("שם הסגנון (לא חובה)", "Style name (optional)")} />
            <textarea name="captionHe" rows={2} maxLength={300} className={input} placeholder={L("כיתוב בעברית", "Caption (Hebrew)")} />
            <textarea name="captionEn" rows={2} maxLength={300} className={input} placeholder={L("כיתוב באנגלית (לא חובה)", "Caption (English, optional)")} />
            <div className="flex gap-2">
              <SubmitButton size="sm">{L("פרסום עכשיו", "Publish now")}</SubmitButton>
              <input type="hidden" name="publish" value="1" />
            </div>
          </ActionForm>
        </Card>

        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">{L("סקר סגנון חדש", "New style poll")}</h2>
          <ActionForm action={savePollAction} className="space-y-3" resetOnSuccess>
            <input name="question" required maxLength={200} className={input} placeholder={L("השאלה, למשל: איזה סגנון לנסות החודש?", "Question")} />
            <input name="questionEn" maxLength={200} className={input} placeholder={L("השאלה באנגלית (לא חובה)", "Question in English (optional)")} />
            <textarea name="options" rows={4} required className={input} placeholder={L("אפשרות בכל שורה (2–6)", "One option per line (2–6)")} />
            <label className="block text-sm">{L("נסגר בתאריך (לא חובה)", "Closes on (optional)")}<input type="date" name="closesAt" className={input} /></label>
            <SubmitButton size="sm">{L("שמירה", "Save")}</SubmitButton>
          </ActionForm>
        </Card>
      </div>

      {consented.length > 0 && (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">{L("תמונות שלקוחות אישרו לפרסום", "Photos customers allowed for publishing")}</h2>
          <p className="text-xs text-muted">{L("הלקוח יכול לבטל את האישור בכל רגע — ואז הפוסט מוסתר אוטומטית. שם הלקוח לא מופיע באתר.", "The customer can withdraw consent at any time — the post is then hidden automatically. Names are never shown publicly.")}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {consented.map((p) => (
              <div key={p.id} className="space-y-2 rounded-lg border border-border p-2">
                <img src={`/api/admin/photos/${p.id}`} alt="" className="h-40 w-full rounded object-cover" />
                <p className="text-xs text-muted">{p.firstName} · {p.styleName || p.kind || ""} {p.published && <Badge tone="success">{L("מפורסם", "Published")}</Badge>}</p>
                {!p.published && (
                  <ActionForm action={publishCustomerPhotoAction} className="space-y-2">
                    <input type="hidden" name="photoId" value={p.id} />
                    <select name="kind" className={input}><option value="community">{L("גלריה", "Gallery")}</option><option value="story">{L("סטורי", "Story")}</option></select>
                    <input name="captionHe" maxLength={300} className={input} placeholder={L("כיתוב", "Caption")} />
                    <SubmitButton size="sm">{L("פרסום", "Publish")}</SubmitButton>
                  </ActionForm>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">{L("סקרים", "Polls")}</h2>
        {!polls.length ? <EmptyState title={L("אין סקרים עדיין", "No polls yet")} /> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {polls.map((p) => (
              <Card key={p.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold">{p.question}</p><Badge tone={PST[p.status]?.[1] ?? "neutral"}>{PST[p.status]?.[0] ?? p.status}</Badge></div>
                <ul className="space-y-1 text-sm">{p.options.map((o) => <li key={o.id} className="flex justify-between"><span>{o.he}</span><span className="text-muted">{o.votes} · {p.total ? Math.round((o.votes / p.total) * 100) : 0}%</span></li>)}</ul>
                <p className="text-xs text-muted">{L("סה״כ הצבעות", "Total votes")}: {p.total}{p.closesAt ? ` · ${L("נסגר", "Closes")} ${formatDateTime(p.closesAt, locale)}` : ""}</p>
                <ActionForm action={communityCommandAction} className="flex flex-wrap gap-2">
                  {p.status !== "OPEN" && <button name="op" value={`poll_open:${p.id}`} className="rounded-lg border border-border px-3 py-1 text-xs">{L("פתיחה", "Open")}</button>}
                  {p.status === "OPEN" && <button name="op" value={`poll_close:${p.id}`} className="rounded-lg border border-border px-3 py-1 text-xs">{L("סגירה", "Close")}</button>}
                  <button name="op" value={`poll_delete:${p.id}`} className="rounded-lg border border-danger/40 px-3 py-1 text-xs text-danger">{L("מחיקה", "Delete")}</button>
                </ActionForm>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">{L("פוסטים", "Posts")}</h2>
        {!posts.length ? <EmptyState title={L("עוד לא פורסם כלום", "Nothing posted yet")} /> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => {
              const expired = p.kind === "story" && p.expiresAt && p.expiresAt.getTime() <= now;
              return (
                <Card key={p.id} className="space-y-2 p-3">
                  {p.mime.startsWith("video/") ? <video src={`/api/admin/community/${p.id}?v=${p.updatedAt.getTime()}`} className="h-44 w-full rounded object-cover" muted playsInline controls /> : <img src={`/api/admin/community/${p.id}?v=${p.updatedAt.getTime()}`} alt="" className="h-44 w-full rounded object-cover" />}
                  <div className="flex flex-wrap items-center gap-1 text-xs">
                    <Badge tone="neutral">{p.kind === "story" ? L("סטורי", "Story") : L("גלריה", "Gallery")}</Badge>
                    <Badge tone={expired ? "neutral" : ST[p.status]?.[1] ?? "neutral"}>{expired ? L("פג תוקף", "Expired") : ST[p.status]?.[0] ?? p.status}</Badge>
                    {p.lookOfWeek && <Badge tone="success">{L("לוק השבוע", "Look of the week")}</Badge>}
                    {p.photoId && <Badge tone="neutral">{L("תמונת לקוח", "Customer photo")}</Badge>}
                    {p.reports > 0 && <Badge tone="warning">{p.reports} {L("דיווחים", "reports")}</Badge>}
                  </div>
                  {(p.styleName || p.captionHe) && <p className="text-sm">{p.styleName && <b>{p.styleName} </b>}{p.captionHe}</p>}
                  <p className="text-xs text-muted">{formatDateTime(p.createdAt, locale)}</p>
                  <ActionForm action={communityCommandAction} className="flex flex-wrap gap-2">
                    {(p.status !== "PUBLISHED" || expired) && <button name="op" value={`publish:${p.id}`} className="rounded-lg border border-border px-3 py-1 text-xs">{L("פרסום", "Publish")}</button>}
                    {p.status === "PUBLISHED" && !expired && <button name="op" value={`hide:${p.id}`} className="rounded-lg border border-border px-3 py-1 text-xs">{L("הסתרה", "Hide")}</button>}
                    {p.status === "PUBLISHED" && !expired && !p.lookOfWeek && <button name="op" value={`look:${p.id}`} className="rounded-lg border border-border px-3 py-1 text-xs">{L("לוק השבוע", "Look of the week")}</button>}
                    <button name="op" value={`delete:${p.id}`} className="rounded-lg border border-danger/40 px-3 py-1 text-xs text-danger">{L("מחיקה", "Delete")}</button>
                  </ActionForm>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
