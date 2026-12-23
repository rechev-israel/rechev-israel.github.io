import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { formatILS, toNumber } from "@/lib/utils";
import { lookCommandAction, saveLookAction } from "@/server/actions/site";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, CardTitle, EmptyState, Input, Label, PageHeader, Select, Textarea } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";
import { MediaInput } from "@/components/community/media-input";
import type { GalleryLook } from "@prisma/client";

export const metadata = { title: "גלריית תספורות" };
export const dynamic = "force-dynamic";
const SITE = process.env.PUBLIC_SITE_URL ?? "https://ilcutzz.com";

export default async function GalleryAdmin() {
  const { user, t, locale, allowed } = await pageGuard("site.edit");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const L = (h: string, e: string) => (locale === "he" ? h : e);
  const [looks, services, favs, wanted] = await Promise.all([
    db.galleryLook.findMany({ where: { businessId: user.businessId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.service.findMany({ where: { businessId: user.businessId, isActive: true, bookableOnline: true }, orderBy: { sortOrder: "asc" } }),
    db.lookFavorite.groupBy({ by: ["lookId"], where: { businessId: user.businessId }, _count: true }),
    db.appointment.groupBy({ by: ["lookId"], where: { businessId: user.businessId, lookId: { not: null } }, _count: true }),
  ]);
  const media = await db.publicMedia.findMany({ where: { businessId: user.businessId, id: { in: looks.flatMap((l) => l.images.filter((x) => x.startsWith("media:")).map((x) => x.slice(6))) } }, select: { id: true, mime: true, data: true } });
  const src = (ref: string) => { if (!ref.startsWith("media:")) return SITE + ref; const m = media.find((x) => x.id === ref.slice(6)); return m ? `data:${m.mime};base64,${Buffer.from(m.data).toString("base64")}` : ""; };
  const form = (l?: GalleryLook) => (
    <ActionForm action={saveLookAction.bind(null, l?.id ?? null)} resetOnSuccess={!l} className="grid gap-3 sm:grid-cols-2">
      <div><Label>{L("שם התספורת", "Name (Hebrew)")}</Label><Input name="nameHe" required maxLength={80} defaultValue={l?.nameHe} /></div>
      <div><Label>{L("שם באנגלית", "Name (English)")}</Label><Input name="nameEn" dir="ltr" maxLength={80} defaultValue={l?.nameEn} /></div>
      <div><Label>{L("איזה שירות מזמינים?", "Which service is booked?")}</Label><Select name="serviceId" defaultValue={l?.serviceId ?? ""}><option value="">{L("לא נבחר: בלי מחיר, הלקוח בוחר", "None: no price shown")}</option>{services.map((s) => <option key={s.id} value={s.id}>{s.nameHe} · {formatILS(toNumber(s.price), locale)} · {s.durationMin}′</option>)}</Select></div>
      <div className="grid grid-cols-2 gap-2"><div><Label>{L("קטגוריה", "Category")}</Label><Input name="category" maxLength={40} defaultValue={l?.category} placeholder="fade" /></div><div><Label>{L("סדר", "Order")}</Label><Input name="sortOrder" type="number" defaultValue={l?.sortOrder ?? looks.length} /></div></div>
      <div><Label>{L("תיאור", "Description (Hebrew)")}</Label><Textarea name="descriptionHe" rows={2} maxLength={400} defaultValue={l?.descriptionHe} /></div>
      <div><Label>{L("תיאור באנגלית", "Description (English)")}</Label><Textarea name="descriptionEn" dir="ltr" rows={2} maxLength={400} defaultValue={l?.descriptionEn} /></div>
      <div><Label>{L("קישור לסרטון קצר (לא חובה)", "Short video link (optional)")}</Label><Input name="videoUrl" type="url" dir="ltr" placeholder="https://" defaultValue={l?.videoUrl ?? ""} /></div>
      <MediaInput imagesOnly label={l ? L("הוספת תמונה או זווית נוספת", "Add a photo / angle") : L("תמונה", "Photo")} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={l?.active} />{L("מוצג באתר. יש לי אישור מהמצולם.", "Shown on the website. The person agreed.")}</label>
      <SubmitButton>{l ? t.common.save : t.common.add}</SubmitButton>
    </ActionForm>
  );
  const unlinked = looks.filter((l) => l.active && !services.some((s) => s.id === l.serviceId)).length;
  return (
    <>
      <PageHeader title={L("גלריית תספורות", "Haircut gallery")} subtitle={L("הלקוח לוחץ ״אני רוצה בדיוק כזה״ והתור נפתח עם השירות והתספורת שבחר. המחיר ומשך הזמן תמיד מהשירות.", "Customers tap a look and booking opens with the right service. Price and duration always come from the service.")}
        actions={<ActionForm action={lookCommandAction}><input type="hidden" name="op" value="import" /><SubmitButton variant="secondary">{L("ייבוא העבודות שכבר באתר", "Import current website works")}</SubmitButton></ActionForm>} />
      <Card className="mb-4"><details><summary className="min-h-9 cursor-pointer font-semibold">{L("תספורת חדשה", "New look")}</summary><div className="mt-3">{form()}</div></details></Card>
      {unlinked > 0 && <p className="mb-4 rounded-lg border border-gold/30 bg-gold-soft p-3 text-sm">{L(`ל-${unlinked} תספורות עוד לא נבחר שירות, ולכן המחיר והזמן לא מוצגים בהן.`, `${unlinked} looks have no service yet, so no price or duration is shown.`)}</p>}
      <div className="space-y-4">
        {looks.length ? looks.map((l) => (
          <Card key={l.id}>
            <CardTitle action={<Badge tone={l.active ? "success" : "neutral"}>{l.active ? L("באתר", "Live") : L("מוסתר", "Hidden")}</Badge>}>{l.nameHe}</CardTitle>
            <p className="mb-3 text-xs text-muted">{L(`${favs.find((f) => f.lookId === l.id)?._count ?? 0} שמרו במועדפים · ${wanted.find((f) => f.lookId === l.id)?._count ?? 0} תורים`, `${favs.find((f) => f.lookId === l.id)?._count ?? 0} favourites · ${wanted.find((f) => f.lookId === l.id)?._count ?? 0} bookings`)}</p>
            <div className="mb-3 flex flex-wrap gap-3">{l.images.map((ref) => (
              <div key={ref} className="w-24 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src(ref)} alt="" className="h-32 w-24 rounded-lg object-cover" />
                <ActionForm action={lookCommandAction} showSuccess={false}><input type="hidden" name="op" value={`rmimg|${l.id}|${ref}`} /><SubmitButton size="sm" variant="ghost">{L("הסרה", "Remove")}</SubmitButton></ActionForm>
              </div>))}</div>
            <details><summary className="min-h-9 cursor-pointer text-sm text-gold">{t.common.edit}</summary><div className="mt-3">{form(l)}</div>
              <ActionForm action={lookCommandAction} className="mt-3" showSuccess={false}><input type="hidden" name="op" value={`delete|${l.id}`} /><SubmitButton size="sm" variant="danger">{L("מחיקת התספורת", "Delete look")}</SubmitButton></ActionForm></details>
          </Card>
        )) : <EmptyState title={L("עוד אין תספורות. אפשר לייבא את העבודות שכבר באתר.", "No looks yet. Import the works already on the website.")} />}
      </div>
    </>
  );
}
