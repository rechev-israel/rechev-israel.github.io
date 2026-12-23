import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { db } from "@/lib/db";
import { addDays, toLocalInput } from "@/lib/dates";
import { getSlots } from "@/server/services/online-booking";
import { Card, CardTitle, Notice, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";
import { StoryMaker } from "@/components/marketing/story-maker";

export const metadata = { title: "Free-slots story" };
export const dynamic = "force-dynamic";

/** One tap → an Instagram/TikTok story image with TODAY's real free times (read from the live calendar, never invented). */
export default async function StoryPage({ searchParams }: { searchParams: Promise<{ day?: string; service?: string }> }) {
  const { user, locale, allowed, t } = await pageGuard("marketing.view");
  if (!allowed || user.role === "BARBER") return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he";
  const sp = await searchParams;
  const tomorrow = sp.day === "tomorrow";
  const date = toLocalInput(tomorrow ? addDays(new Date(), 1) : new Date(), false);
  const services = await db.service.findMany({ where: { businessId: user.businessId, isActive: true, bookableOnline: true, premiumOnly: false }, orderBy: [{ sortOrder: "asc" }, { price: "asc" }], select: { id: true, nameHe: true, price: true, durationMin: true } });
  const service = services.find((s) => s.id === sp.service) ?? services.find((s) => /ספורת/.test(s.nameHe)) ?? services[0];
  let times: string[] = [];
  let closed = false;
  if (service) {
    try {
      const { slots } = await getSlots(user.businessId, { serviceId: service.id, staffId: "any", date });
      times = slots.filter((s) => !s.premium).map((s) => { const d = new Date(s.start); return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(d); });
    } catch { closed = true; }
  }
  const dateLabel = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "numeric" }).format(tomorrow ? addDays(new Date(), 1) : new Date());
  const q = (o: Record<string, string>) => "/marketing/story?" + new URLSearchParams({ ...(tomorrow ? { day: "tomorrow" } : {}), ...(service ? { service: service.id } : {}), ...o }).toString();
  return (
    <>
      <PageHeader title={he ? "סטורי תורים פנויים" : "Free-slots story"} subtitle={he ? "תמונה מוכנה לסטורי עם השעות הפנויות האמיתיות מהיומן. מעלים, מוסיפים מדבקת קישור, ושעות ריקות הופכות לתורים." : "A ready story image with the real free times from your calendar."} actions={<Link href="/marketing" className="inline-flex h-8 items-center rounded-full bg-surface-2 px-3 text-xs hover:text-gold">{he ? "← מחלקת שיווק" : "← Marketing"}</Link>} />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href={"/marketing/story?" + new URLSearchParams(service ? { service: service.id } : {}).toString()} className={`rounded-full px-4 py-1.5 ${!tomorrow ? "bg-gold text-black" : "bg-surface-2 hover:text-gold"}`}>{he ? "היום" : "Today"}</Link>
        <Link href={q({ day: "tomorrow" })} className={`rounded-full px-4 py-1.5 ${tomorrow ? "bg-gold text-black" : "bg-surface-2 hover:text-gold"}`}>{he ? "מחר" : "Tomorrow"}</Link>
        <span className="mx-2 self-center text-muted">·</span>
        {services.map((s) => <Link key={s.id} href={q({ service: s.id })} className={`rounded-full px-4 py-1.5 ${s.id === service?.id ? "bg-gold text-black" : "bg-surface-2 hover:text-gold"}`}>{s.nameHe}</Link>)}
      </div>
      {!service ? <Notice tone="warning">{he ? "אין שירות שפתוח לקביעה אונליין." : "No online-bookable service."}</Notice> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
          <StoryMaker times={times} closed={closed} dateLabel={dateLabel} tomorrow={tomorrow} service={{ name: service.nameHe, price: Number(service.price), durationMin: service.durationMin }} fileDate={date} />
          <Card>
            <CardTitle>{he ? "איך מעלים (30 שניות)" : "How to post"}</CardTitle>
            <ol className="list-decimal space-y-2 ps-5 text-sm leading-relaxed">
              <li>{he ? "לוחצים \"שיתוף\" (בטלפון) או \"הורדה\" (במחשב)." : "Tap Share (phone) or Download."}</li>
              <li>{he ? "באינסטגרם: סטורי חדש ← בוחרים את התמונה." : "Instagram: new story → pick the image."}</li>
              <li>{he ? "מוסיפים מדבקת \"קישור\" עם הכתובת:" : "Add a Link sticker with:"} <b dir="ltr" className="select-all">ilcutzz.com/story</b></li>
              <li>{he ? "מפרסמים. כל תור שייקבע מהסטורי יופיע ב\"אנליטיקה ← מאיפה מגיעים הלקוחות\" כ\"סטורי תורים פנויים\"." : "Post. Bookings from it show in Analytics as \"Free-slots story\"."}</li>
            </ol>
            <Notice tone="neutral" className="mt-4">{he ? "השעות נלקחות מהיומן ברגע פתיחת העמוד. אם נקבעו תורים מאז, רעננו לפני ההעלאה." : "Times are read live when this page opens; refresh before posting."}</Notice>
          </Card>
        </div>
      )}
    </>
  );
}
