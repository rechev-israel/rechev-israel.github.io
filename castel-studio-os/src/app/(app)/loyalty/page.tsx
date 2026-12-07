import Link from "next/link";
import { pageGuard } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { getExperience } from "@/server/services/experience";
import { deleteLoyaltyItemAction, saveLoyaltyItemAction } from "@/server/actions/loyalty";
import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Badge, Card, CardTitle, Input, Label, Notice, PageHeader, Select, Textarea } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "נאמנות" };
export const dynamic = "force-dynamic";
const iso = (d: Date | null) => (d ? new Date(d.getTime() + 2 * 3600_000).toISOString().slice(0, 10) : "");

/**
 * Loyalty programs the owner writes: personal offers, limited drops, challenges, rewards-shop items and membership
 * plans. Everything is saved inactive unless switched on; nothing here takes payments.
 */
export default async function LoyaltyPage() {
  const { user, t, locale, allowed } = await pageGuard("crm.view");
  if (!allowed) return <Forbidden message={t.errors.forbidden} />;
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const owner = can(user.role, "services.edit");
  const biz = user.businessId;
  const [exp, offers, challenges, items, plans, services, claims] = await Promise.all([
    getExperience(biz),
    db.loyaltyOffer.findMany({ where: { businessId: biz }, orderBy: { createdAt: "desc" } }),
    db.loyaltyChallenge.findMany({ where: { businessId: biz }, orderBy: { createdAt: "desc" } }),
    db.rewardShopItem.findMany({ where: { businessId: biz }, orderBy: { cost: "asc" } }),
    db.membershipPlan.findMany({ where: { businessId: biz }, orderBy: { createdAt: "asc" } }),
    db.service.findMany({ where: { businessId: biz, isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, nameHe: true } }),
    db.loyaltyOfferClaim.groupBy({ by: ["offerId"], where: { businessId: biz }, _count: { _all: true } }),
  ]);
  const claimed = new Map(claims.map((c) => [c.offerId, c._count._all]));
  const members = new Map((await db.customerMembership.groupBy({ by: ["planId"], where: { businessId: biz, status: "ACTIVE" }, _count: { _all: true } })).map((m) => [m.planId, m._count._all]));
  const ELIG: [string, string][] = [["all", L("כולם", "Everyone")], ["vip", "VIP"], ["level:silver", "SILVER+"], ["level:gold", "GOLD+"], ["level:black", "BLACK"], ["visits:5", L("5+ ביקורים", "5+ visits")], ["visits:10", L("10+ ביקורים", "10+ visits")]];
  const elig = (v: string) => <div><Label>{L("למי מוצג", "Eligibility")}</Label><Select name="eligibility" defaultValue={v} disabled={!owner}>{ELIG.map(([k, l]) => <option key={k} value={k}>{l}</option>)}{!ELIG.some(([k]) => k === v) && <option value={v}>{v}</option>}</Select></div>;
  const active = (v: boolean) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={v} disabled={!owner} />{L("פעיל ומוצג ללקוחות", "Active and shown to customers")}</label>;
  const dates = (s: Date | null, e: Date | null) => (<><div><Label>{L("מתאריך", "Starts")}</Label><Input type="date" name="startsAt" defaultValue={iso(s)} disabled={!owner} /></div><div><Label>{L("עד תאריך", "Ends")}</Label><Input type="date" name="endsAt" defaultValue={iso(e)} disabled={!owner} /></div></>);
  const del = (type: string, id: string) => owner && <InlineAction action={deleteLoyaltyItemAction} fields={{ type, id }} confirm={L("למחוק?", "Delete?")}>{type === "plan" ? L("השבתה", "Deactivate") : L("מחיקה", "Delete")}</InlineAction>;
  const st = (on: boolean) => <Badge tone={on ? "success" : "neutral"}>{on ? L("פעיל", "Active") : L("טיוטה", "Draft")}</Badge>;

  const offerForm = (o?: (typeof offers)[number]) => (
    <ActionForm action={saveLoyaltyItemAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="type" value="offer" />{o && <input type="hidden" name="id" value={o.id} />}
      <div><Label>{L("סוג", "Kind")}</Label><Select name="kind" defaultValue={o?.kind ?? "offer"} disabled={!owner}><option value="offer">{L("הצעה אישית", "Personal offer")}</option><option value="drop">{L("דרופ (כמות/זמן מוגבלים)", "Drop (limited)")}</option></Select></div>
      <div><Label>{L("שם", "Title")}</Label><Input name="title" maxLength={80} defaultValue={o?.title} required disabled={!owner} /></div>
      <div className="md:col-span-2"><Label>{L("תיאור", "Description")}</Label><Textarea name="description" rows={2} maxLength={400} defaultValue={o?.description ?? ""} disabled={!owner} /></div>
      {elig(o?.eligibility ?? "all")}
      <div><Label>{L("כמות אמיתית (ריק = ללא הגבלה)", "Real capacity (empty = unlimited)")}</Label><Input type="number" name="capacity" min={1} defaultValue={o?.capacity ?? ""} disabled={!owner} /></div>
      {dates(o?.startsAt ?? null, o?.endsAt ?? null)}
      <div><Label>{L("שירות לקביעת תור (לא חובה)", "Service to book (optional)")}</Label><Select name="serviceId" defaultValue={o?.serviceId ?? ""} disabled={!owner}><option value="">—</option>{services.map((s) => <option key={s.id} value={s.id}>{s.nameHe}</option>)}</Select></div>
      <div><Label>{L("תנאי מימוש", "Redemption conditions")}</Label><Input name="conditions" maxLength={300} defaultValue={o?.conditions ?? ""} disabled={!owner} /></div>
      <div className="flex items-center justify-between gap-2 md:col-span-2">{active(o?.active ?? false)}{owner && <SubmitButton size="sm">{o ? L("שמירה", "Save") : L("הוספה", "Add")}</SubmitButton>}</div>
    </ActionForm>
  );
  const challengeForm = (c?: (typeof challenges)[number]) => (
    <ActionForm action={saveLoyaltyItemAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="type" value="challenge" />{c && <input type="hidden" name="id" value={c.id} />}
      <div><Label>{L("שם האתגר", "Title")}</Label><Input name="title" maxLength={80} defaultValue={c?.title} required disabled={!owner} /></div>
      {elig(c?.eligibility ?? "all")}
      <div className="md:col-span-2"><Label>{L("תיאור", "Description")}</Label><Textarea name="description" rows={2} maxLength={400} defaultValue={c?.description ?? ""} disabled={!owner} /></div>
      <div><Label>{L("מה נספר (פעילות מאומתת)", "What counts (verified)")}</Label><Select name="metric" defaultValue={c?.metric ?? "visits"} disabled={!owner}><option value="visits">{L("ביקורים שהושלמו", "Completed visits")}</option><option value="reviews">{L("ביקורות", "Reviews")}</option><option value="referrals">{L("חברים שהגיעו", "Qualified referrals")}</option></Select></div>
      <div><Label>{L("יעד", "Target")}</Label><Input type="number" name="target" min={1} max={100} defaultValue={c?.target ?? 3} disabled={!owner} /></div>
      {dates(c?.startsAt ?? null, c?.endsAt ?? null)}
      <div className="md:col-span-2"><Label>{L("פרס (ריק = בלי פרס)", "Reward (empty = none)")}</Label><Input name="rewardLabel" maxLength={120} defaultValue={c?.rewardLabel ?? ""} disabled={!owner} /></div>
      <div className="flex items-center justify-between gap-2 md:col-span-2">{active(c?.active ?? false)}{owner && <SubmitButton size="sm">{c ? L("שמירה", "Save") : L("הוספה", "Add")}</SubmitButton>}</div>
    </ActionForm>
  );
  const shopForm = (i?: (typeof items)[number]) => (
    <ActionForm action={saveLoyaltyItemAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="type" value="shop" />{i && <input type="hidden" name="id" value={i.id} />}
      <div><Label>{L("שם ההטבה", "Reward")}</Label><Input name="title" maxLength={80} defaultValue={i?.title} required disabled={!owner} /></div>
      <div><Label>{L("מחיר בנקודות", "Cost in points")}</Label><Input type="number" name="cost" min={1} defaultValue={i?.cost ?? ""} required disabled={!owner} /></div>
      <div><Label>{L("מלאי (ריק = ללא הגבלה)", "Stock (empty = unlimited)")}</Label><Input type="number" name="stock" min={0} defaultValue={i?.stock ?? ""} disabled={!owner} /></div>
      <div><Label>{L("תיאור", "Description")}</Label><Input name="description" maxLength={300} defaultValue={i?.description ?? ""} disabled={!owner} /></div>
      <div className="flex items-center justify-between gap-2 md:col-span-2">{active(i?.active ?? false)}{owner && <SubmitButton size="sm">{i ? L("שמירה", "Save") : L("הוספה", "Add")}</SubmitButton>}</div>
    </ActionForm>
  );
  const planForm = (p?: (typeof plans)[number]) => (
    <ActionForm action={saveLoyaltyItemAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="type" value="plan" />{p && <input type="hidden" name="id" value={p.id} />}
      <div><Label>{L("שם המנוי", "Plan name")}</Label><Input name="name" maxLength={80} defaultValue={p?.name} required disabled={!owner} /></div>
      <div><Label>{L("מחיר חודשי ₪ (ריק = לא מוצג)", "Monthly price ₪ (empty = hidden)")}</Label><Input type="number" name="monthlyPrice" min={0} defaultValue={p?.monthlyPrice ?? ""} disabled={!owner} /></div>
      <div><Label>{L("תספורות בחודש", "Haircuts per month")}</Label><Input type="number" name="haircutsPerMonth" min={1} max={31} defaultValue={p?.haircutsPerMonth ?? 1} disabled={!owner} /></div>
      <div><Label>{L("משך בחודשים (ריק = ללא)", "Duration months (empty = open)")}</Label><Input type="number" name="durationMonths" min={1} defaultValue={p?.durationMonths ?? ""} disabled={!owner} /></div>
      <div className="md:col-span-2"><Label>{L("שירותים כלולים", "Included services")}</Label><div className="flex flex-wrap gap-3 text-sm">{services.map((s) => <label key={s.id} className="flex items-center gap-1.5"><input type="checkbox" name="serviceIds" value={s.id} defaultChecked={p?.serviceIds.includes(s.id)} disabled={!owner} />{s.nameHe}</label>)}</div></div>
      <div><Label>{L("כללי חידוש", "Renewal rules")}</Label><Input name="renewal" maxLength={300} defaultValue={p?.renewal ?? ""} disabled={!owner} /></div>
      <div><Label>{L("תנאי ביטול", "Cancellation")}</Label><Input name="cancellation" maxLength={300} defaultValue={p?.cancellation ?? ""} disabled={!owner} /></div>
      <div className="md:col-span-2"><Label>{L("הטבות נוספות (שורה לכל הטבה)", "Extra benefits (one per line)")}</Label><Textarea name="benefits" rows={2} defaultValue={p?.benefits.join("\n") ?? ""} disabled={!owner} /></div>
      <div className="flex items-center justify-between gap-2 md:col-span-2">{active(p?.active ?? false)}{owner && <SubmitButton size="sm">{p ? L("שמירה", "Save") : L("הוספה", "Add")}</SubmitButton>}</div>
    </ActionForm>
  );
  const section = (title: string, hint: string, list: React.ReactNode[], addForm: React.ReactNode) => (
    <Card className="space-y-4 p-5">
      <CardTitle>{title}</CardTitle>
      <p className="text-sm text-muted">{hint}</p>
      {list}
      {owner && <details className="rounded-lg border border-dashed border-border p-3"><summary className="cursor-pointer text-sm text-gold">+ {L("הוספה", "Add")}</summary><div className="mt-3">{addForm}</div></details>}
    </Card>
  );
  const row = (key: string, head: React.ReactNode, form: React.ReactNode) => (
    <details key={key} className="rounded-lg border border-border p-3"><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">{head}</summary><div className="mt-3">{form}</div></details>
  );
  return (
    <div className="space-y-5">
      <PageHeader title={L("נאמנות", "Loyalty")} subtitle={L("הצעות אישיות, דרופים, אתגרים, חנות הטבות ומנויים. הכל נשמר כטיוטה עד שתסמן \"פעיל\". אין כאן גבייה: מנוי מופעל ידנית בכרטיס הלקוח אחרי תשלום במספרה.", "Personal offers, drops, challenges, rewards shop and memberships. Saved as drafts until marked active. No payments here: memberships are activated manually on the customer card.")} />
      {!exp.loyalty.pointsEnabled && <Notice tone="info">{L("נקודות כבויות: חנות ההטבות לא תוצג ללקוחות עד שתפעיל נקודות בחוויית לקוח ← נאמנות ורמות.", "Points are off: the rewards shop is hidden until you enable points in Experience → Loyalty.")} <Link href="/experience?tab=loyalty" className="underline">{L("להגדרות", "Settings")}</Link></Notice>}
      {section(L("הצעות אישיות ודרופים", "Offers & drops"), L("רק הצעות פעילות, בתוקף, ומתאימות ללקוח מוצגות לו. בדרופ, הכמות שנשארה היא אמיתית (בלי ספירה לאחור מזויפת). לקוח שמממש מקבל הטבה ברשימת ההטבות שלך.", "Only active, in-date, eligible offers are shown. A drop's remaining count is real. Claims become rewards in your list."),
        offers.map((o) => row(o.id, <><span><b>{o.title}</b> · <span className="text-muted">{o.kind === "drop" ? "DROP" : L("הצעה", "Offer")}{o.endsAt ? ` · ${L("עד", "until")} ${formatDate(o.endsAt, locale)}` : ""} · {L("מומשו", "claimed")} {claimed.get(o.id) ?? 0}{o.capacity ? `/${o.capacity}` : ""}</span></span><span className="flex items-center gap-2">{st(o.active)}{del("offer", o.id)}</span></>, offerForm(o))), offerForm())}
      {section(L("אתגרים", "Challenges"), L("ההתקדמות נספרת רק מפעילות אמיתית בתקופת האתגר. הפרס ניתן רק אם כתבת אותו.", "Progress counts only verified activity in the period. A reward is given only if you wrote one."),
        challenges.map((c) => row(c.id, <><span><b>{c.title}</b> · <span className="text-muted">{c.target} {({ visits: L("ביקורים", "visits"), reviews: L("ביקורות", "reviews"), referrals: L("חברים", "referrals") } as Record<string, string>)[c.metric]}{c.rewardLabel ? ` → ${c.rewardLabel}` : ""}</span></span><span className="flex items-center gap-2">{st(c.active)}{del("challenge", c.id)}</span></>, challengeForm(c))), challengeForm())}
      {section(L("חנות ההטבות", "Rewards shop"), L("לקוחות ממירים נקודות להטבות שאישרת. הבדיקה והחיוב בנקודות נעשים בשרת, בפעולה אחת, בלי מימוש כפול.", "Customers redeem points for rewards you approved. Checked and deducted on the server atomically, no double redemption."),
        items.map((i) => row(i.id, <><span><b>{i.title}</b> · <span className="text-muted">{i.cost} {L("נק׳", "pts")}{i.stock != null ? ` · ${L("מלאי", "stock")} ${i.stock}` : ""}</span></span><span className="flex items-center gap-2">{st(i.active)}{del("shop", i.id)}</span></>, shopForm(i))), shopForm())}
      {section(L("מנויים חודשיים", "Monthly memberships"), L("הגדרה בלבד, בלי חיוב אוטומטי. מפעילים מנוי ללקוח בכרטיס הלקוח אחרי תשלום במספרה. הלקוח רואה את המנוי ואת התספורות שנשארו החודש.", "Configuration only, no automatic billing. Activate a membership on the customer card after payment at the shop."),
        plans.map((p) => row(p.id, <><span><b>{p.name}</b> · <span className="text-muted">{p.monthlyPrice != null ? `₪${p.monthlyPrice} · ` : ""}{p.haircutsPerMonth} {L("בחודש", "/month")} · {L("מנויים פעילים", "active members")} {members.get(p.id) ?? 0}</span></span><span className="flex items-center gap-2">{st(p.active)}{del("plan", p.id)}</span></>, planForm(p))), planForm())}
    </div>
  );
}
