import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { formatILS } from "@/lib/utils";
import { getSiteContent } from "@/server/services/site";
import { mirrorProvider, mirrorUsage } from "@/server/services/mirror";
import { saveSiteSectionAction } from "@/server/actions/site";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, CardTitle, Input, Label, Notice, PageHeader, Stat, Textarea } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "תוכן האתר" };
export const dynamic = "force-dynamic";

export default async function WebsitePage() {
  const { user, t, locale, allowed } = await pageGuard("site.edit");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const L = (h: string, e: string) => (locale === "he" ? h : e);
  const [c, usage] = await Promise.all([getSiteContent(user.businessId), mirrorUsage(user.businessId)]);
  const provider = mirrorProvider();
  const F = ({ n, l, v, ltr, type, max }: { n: string; l: string; v?: string | number; ltr?: boolean; type?: string; max?: number }) => <div><Label>{l}</Label><Input name={n} defaultValue={v} dir={ltr ? "ltr" : undefined} type={type} maxLength={max} step={type === "number" ? "any" : undefined} /></div>;
  const Check = ({ n, l, v }: { n: string; l: string; v: boolean }) => <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name={n} defaultChecked={v} />{l}</label>;
  const offers = Array.from({ length: 3 }, (_, i) => c.offers[i] ?? { on: false, titleHe: "", titleEn: "", textHe: "", textEn: "", until: "" });
  return (
    <div className="space-y-4">
      <PageHeader title={L("תוכן האתר", "Website content")} subtitle={L("מה שכאן מופיע ב-ilcutzz.com תוך דקה. שדה ריק לא מוצג.", "Appears on ilcutzz.com within a minute. Empty fields are not shown.")} />
      <p className="text-sm text-muted">{L("מחירים ושירותים", "Prices & services")}: <Link className="text-gold underline" href="/bookings/services">{L("שירותים", "Services")}</Link> · {L("שעות", "Hours")}: <Link className="text-gold underline" href="/hours">{L("שעות פתיחה", "Hours")}</Link> · {L("תמונות", "Photos")}: <Link className="text-gold underline" href="/gallery">{L("גלריה", "Gallery")}</Link></p>

      <Card><CardTitle>{L("פס הודעה בראש האתר", "Top banner")}</CardTitle>
        <ActionForm action={saveSiteSectionAction.bind(null, "banner")} className="grid gap-3 sm:grid-cols-2">
          <F n="he" l={L("ההודעה", "Text (Hebrew)")} v={c.banner.he} max={160} /><F n="en" l={L("באנגלית", "Text (English)")} v={c.banner.en} ltr max={160} />
          <F n="href" l={L("קישור (לא חובה)", "Link (optional)")} v={c.banner.href} ltr /><div className="grid grid-cols-2 gap-2"><F n="from" l={L("מתאריך", "From")} v={c.banner.from} type="date" /><F n="until" l={L("עד", "Until")} v={c.banner.until} type="date" /></div>
          <Check n="on" l={L("להציג באתר", "Show")} v={c.banner.on} /><SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm></Card>

      <Card><CardTitle>{L("שתי הכניסות בעמוד הבית", "Home page entrances")}</CardTitle>
        <ActionForm action={saveSiteSectionAction.bind(null, "hero")} className="grid gap-3 sm:grid-cols-2">
          <F n="shopHe" l={L("משפט למספרה", "Barbershop line (Hebrew)")} v={c.hero.shopHe} max={120} /><F n="shopEn" l={L("למספרה, באנגלית", "Barbershop line (English)")} v={c.hero.shopEn} ltr max={120} />
          <F n="academyHe" l={L("משפט לאקדמיה", "Academy line (Hebrew)")} v={c.hero.academyHe} max={120} /><F n="academyEn" l={L("לאקדמיה, באנגלית", "Academy line (English)")} v={c.hero.academyEn} ltr max={120} />
          <SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm></Card>

      <Card><CardTitle>{L("הצעות מיוחדות", "Special offers")}</CardTitle>
        <p className="mb-3 text-xs text-muted">{L("זו הודעה בלבד. היא לא משנה מחיר במערכת התורים.", "Text only: it never changes a price in the booking system.")}</p>
        <ActionForm action={saveSiteSectionAction.bind(null, "offers")} className="space-y-4">
          {offers.map((o, i) => (
            <div key={i} className="grid gap-3 border-b border-border pb-4 sm:grid-cols-2">
              <F n={`titleHe${i}`} l={L("כותרת", "Title (Hebrew)")} v={o.titleHe} max={80} /><F n={`titleEn${i}`} l={L("כותרת באנגלית", "Title (English)")} v={o.titleEn} ltr max={80} />
              <F n={`textHe${i}`} l={L("פירוט", "Text (Hebrew)")} v={o.textHe} max={300} /><F n={`textEn${i}`} l={L("פירוט באנגלית", "Text (English)")} v={o.textEn} ltr max={300} />
              <F n={`until${i}`} l={L("בתוקף עד", "Until")} v={o.until} type="date" /><Check n={`on${i}`} l={L("להציג באתר", "Show")} v={o.on} />
            </div>))}
          <SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm></Card>

      <Card><CardTitle>{L("עמוד האקדמיה", "Academy page")}</CardTitle>
        <ActionForm action={saveSiteSectionAction.bind(null, "academy")} className="grid gap-3 sm:grid-cols-2">
          <Check n="showNext" l={L("להציג את תאריך המחזור הקרוב (מתוך המחזורים במערכת)", "Show the next cohort date (from real cohorts)")} v={c.academy.showNext} />
          <Check n="showSeats" l={L("להציג כמה מקומות נשארו באמת", "Show real remaining seats")} v={c.academy.showSeats} />
          <div className="sm:col-span-2"><F n="videoUrl" l={L("סרטון היכרות עם המדריך (קישור)", "Instructor intro video (link)")} v={c.academy.videoUrl} ltr /></div>
          <div><Label>{L("ציוד בקורס", "Equipment (Hebrew)")}</Label><Textarea name="equipmentHe" rows={3} maxLength={1500} defaultValue={c.academy.equipmentHe} /></div><div><Label>{L("ציוד, באנגלית", "Equipment (English)")}</Label><Textarea name="equipmentEn" dir="ltr" rows={3} maxLength={1500} defaultValue={c.academy.equipmentEn} /></div>
          <div><Label>{L("אפשרויות תשלום", "Payment options (Hebrew)")}</Label><Textarea name="paymentHe" rows={3} maxLength={800} defaultValue={c.academy.paymentHe} /></div><div><Label>{L("תשלום, באנגלית", "Payment options (English)")}</Label><Textarea name="paymentEn" dir="ltr" rows={3} maxLength={800} defaultValue={c.academy.paymentEn} /></div>
          <SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm></Card>

      <Card><CardTitle>{L("מראת AI: מגבלות ועלות", "AI Mirror: limits & cost")}</CardTitle>
        {provider ? <Notice tone="success" className="mb-3">{L("מחובר לשירות תמונות.", "Connected to an image provider.")}</Notice>
          : <Notice tone="warning" className="mb-3">{L("עוד לא מחובר. צריך מפתח של OpenAI, או של Replicate עם מודל לעריכת תמונה, במרכז החיבורים. עד אז המראה לא מופיעה באתר, גם אם מפעילים אותה כאן.", "Not connected. Add an OpenAI key, or Replicate with an image-edit model, in the Integration Center. Until then the mirror is not shown, even if enabled here.")} <Link href="/integrations" className="underline">{t.nav.integrations}</Link></Notice>}
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label={L("היום", "Today")} value={usage.today} /><Stat label={L("החודש", "This month")} value={usage.month} /><Stat label={L("הערכת עלות החודש", "Estimated cost")} value={formatILS(usage.costIls, locale)} hint={L("לפי העלות שהגדרת", "By your setting")} /><Stat label={L("נכשלו החודש", "Failed")} value={usage.failed} /></div>
        <ActionForm action={saveSiteSectionAction.bind(null, "mirror")} className="grid gap-3 sm:grid-cols-3">
          <F n="perVisitor" l={L("הדמיות ביום למבקר", "Per visitor, daily")} v={c.mirror.perVisitor} type="number" /><F n="daily" l={L("סך הכול ביום", "Total per day")} v={c.mirror.daily} type="number" /><F n="monthly" l={L("סך הכול בחודש", "Total per month")} v={c.mirror.monthly} type="number" />
          <F n="costIls" l={L("עלות משוערת להדמיה ₪", "Estimated ₪ per image")} v={c.mirror.costAgorot / 100} type="number" /><F n="keepHours" l={L("מחיקה אוטומטית אחרי (שעות)", "Auto-delete after (hours)")} v={c.mirror.keepHours} type="number" />
          <Check n="enabled" l={L("להפעיל באתר", "Enable on the website")} v={c.mirror.enabled} />
          <SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm></Card>
    </div>
  );
}
