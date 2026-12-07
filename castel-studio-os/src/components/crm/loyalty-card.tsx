import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { getExperience } from "@/server/services/experience";
import { membershipFor, pointsBalance } from "@/server/services/loyalty";
import { parseHair } from "@/server/services/personal";
import { adjustPointsAction, membershipAction } from "@/server/actions/loyalty";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, CardTitle, Input, Label, Select } from "@/components/ui";

/** CRM: loyalty (points, membership) + what the customer shared from MY il.cutzz (hair profile, private ratings). */
export async function LoyaltyCard({ businessId, customerId, locale, canEdit, isOwner }: { businessId: string; customerId: string; locale: string; canEdit: boolean; isOwner: boolean }) {
  const he = locale === "he", L = (h: string, e: string) => (he ? h : e);
  const [exp, balance, membership, plans, prof, rated] = await Promise.all([
    getExperience(businessId), pointsBalance(customerId), membershipFor({ id: customerId, businessId }),
    db.membershipPlan.findMany({ where: { businessId, active: true }, select: { id: true, name: true } }),
    db.haircutProfile.findUnique({ where: { customerId }, select: { hair: true } }),
    db.appointment.findMany({ where: { customerId, ratingOverall: { not: null } }, orderBy: { startsAt: "desc" }, take: 5, select: { id: true, startsAt: true, ratingOverall: true, ratingStyle: true, ratingNote: true, ratingNext: true } }),
  ]);
  const hair = parseHair(prof?.hair);
  const T: Record<string, string> = { straight: L("חלק", "straight"), wavy: L("גלי", "wavy"), curly: L("מתולתל", "curly"), coily: L("תלתלים צפופים", "coily"), fine: L("דק", "fine"), medium: L("בינוני", "medium"), thick: L("עבה", "thick"), short: L("קצר", "short"), long: L("ארוך", "long") };
  const hairLine = [hair.type, hair.texture, hair.length].filter(Boolean).map((x) => T[x!] ?? x).join(" · ");
  if (!exp.loyalty.pointsEnabled && !plans.length && !membership && !hairLine && !hair.styles.length && !rated.length) return null;
  return (
    <Card className="space-y-3 p-5">
      <CardTitle>{L("נאמנות ופרופיל אישי", "Loyalty & personal profile")}</CardTitle>
      {exp.loyalty.pointsEnabled && (
        <div className="flex flex-wrap items-end gap-3">
          <p className="text-sm">{L("יתרת נקודות", "Points balance")}: <b className="text-gold">{balance}</b></p>
          {isOwner && <ActionForm action={adjustPointsAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="customerId" value={customerId} /><div><Label>{L("תיקון (+/−)", "Adjust (+/−)")}</Label><Input type="number" name="delta" className="w-24" required /></div><div><Label>{L("סיבה", "Reason")}</Label><Input name="label" maxLength={80} className="w-40" /></div><SubmitButton size="sm" variant="secondary">{L("עדכון", "Update")}</SubmitButton></ActionForm>}
        </div>
      )}
      {(membership || plans.length > 0) && (
        <div className="border-t border-border pt-3 text-sm">
          {membership ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span><Badge tone="gold">{membership.plan.name}</Badge> · {L("נוצלו החודש", "used this month")} {membership.used}/{membership.plan.haircutsPerMonth} · {L("מאז", "since")} {membership.since}{membership.until ? ` · ${L("עד", "until")} ${membership.until}` : ""}</span>
              {canEdit && <ActionForm action={membershipAction}><input type="hidden" name="customerId" value={customerId} /><input type="hidden" name="op" value="end" /><SubmitButton size="sm" variant="ghost">{L("סיום מנוי", "End membership")}</SubmitButton></ActionForm>}
            </div>
          ) : canEdit && (
            <ActionForm action={membershipAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="customerId" value={customerId} /><div><Label>{L("הפעלת מנוי (אחרי תשלום במספרה)", "Activate membership (after payment at the shop)")}</Label><Select name="planId">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div><SubmitButton size="sm" variant="secondary">{L("הפעלה", "Activate")}</SubmitButton></ActionForm>
          )}
        </div>
      )}
      {(hairLine || hair.styles.length > 0 || hair.products || hair.styling) && (
        <div className="border-t border-border pt-3 text-sm">
          <p className="text-xs text-muted">{L("פרופיל שיער (מהלקוח)", "Hair profile (from the customer)")}</p>
          {hairLine && <p>{hairLine}</p>}
          {hair.styles.length > 0 && <p>{L("סגנונות אהובים", "Liked styles")}: {hair.styles.join(", ")}</p>}
          {hair.products && <p>{L("מוצרים", "Products")}: {hair.products}</p>}
          {hair.styling && <p>{L("העדפות עיצוב", "Styling")}: {hair.styling}</p>}
        </div>
      )}
      {rated.length > 0 && (
        <div className="border-t border-border pt-3 text-sm">
          <p className="text-xs text-muted">{L("דירוגים פרטיים של הלקוח (לא מתפרסמים)", "Customer's private ratings (never published)")}</p>
          <ul className="space-y-1">{rated.map((r) => <li key={r.id}>{formatDate(r.startsAt, locale)} · <span className="text-gold">{"★".repeat(r.ratingOverall ?? 0)}</span>{r.ratingNote ? ` · ${r.ratingNote}` : ""}{r.ratingNext ? <span className="text-muted"> · {L("בפעם הבאה", "next time")}: {r.ratingNext}</span> : null}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
