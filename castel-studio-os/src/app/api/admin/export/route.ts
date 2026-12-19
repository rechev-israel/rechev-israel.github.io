import { db } from "@/lib/db";
import { requireApiUser } from "@/server/auth/session";
import { audit } from "@/server/audit";

export const dynamic = "force-dynamic";

/**
 * "Safe": a full JSON backup of the business's core records for the owner (read-only; nothing is changed).
 * Owner only. Photos/media bytes are not included (size); secrets and password hashes never are.
 */
export async function GET(req: Request) {
  const auth = await requireApiUser(req, "settings.users");
  if ("error" in auth) return auth.error;
  if (auth.user.role !== "OWNER") return new Response(null, { status: 404 });
  const businessId = auth.user.businessId;
  const [business, services, customers, appointments, reviews, loyaltyRewards, waitlist, giftCards, goals, market] = await Promise.all([
    db.business.findUnique({ where: { id: businessId } }),
    db.service.findMany({ where: { businessId } }),
    db.customer.findMany({ where: { businessId } }),
    db.appointment.findMany({ where: { businessId }, omit: { manageTokenHash: true } }),
    db.review.findMany({ where: { businessId } }),
    db.loyaltyReward.findMany({ where: { businessId } }),
    db.waitlistEntry.findMany({ where: { businessId } }),
    db.giftCard.findMany({ where: { businessId }, omit: { viewTokenHash: true } }),
    db.businessGoal.findMany({ where: { businessId } }),
    db.marketEntry.findMany({ where: { businessId } }),
  ]);
  await audit({ businessId, userId: auth.user.id, action: "data.exported", entityType: "Business", entityId: businessId });
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), business, services, customers, appointments, reviews, loyaltyRewards, waitlist, giftCards, goals, market }, (_, v) => (typeof v === "bigint" ? v.toString() : v), 1);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="il-cutzz-backup-${day}.json"`, "Cache-Control": "no-store" } });
}
