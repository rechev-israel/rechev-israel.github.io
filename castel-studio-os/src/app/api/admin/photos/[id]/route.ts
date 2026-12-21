import { db } from "@/lib/db";
import { requireApiUser } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";

export const dynamic = "force-dynamic";

/** Staff see a customer's photo only when the customer chose to share it (or set it as their haircut reference). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(req, "bookings.edit");
  if ("error" in auth) return auth.error;
  const barber = auth.user.role === "BARBER";
  if (!barber && !can(auth.user.role, "crm.edit")) return new Response(null, { status: 403 });
  const { id } = await params;
  const p = await db.customerPhoto.findFirst({ where: { id, businessId: auth.user.businessId }, select: { mime: true, data: true, sharedWithBarber: true, customerId: true, publicConsent: true } });
  // A barber sees a shared photo only of a customer who books with them.
  if (p && barber && !(await db.appointment.findFirst({ where: { businessId: auth.user.businessId, customerId: p.customerId, staffId: auth.user.id }, select: { id: true } }))) return new Response(null, { status: 404 });
  const reference = p && !p.sharedWithBarber ? await db.haircutProfile.findFirst({ where: { customerId: p.customerId, photoId: id } }) : null;
  // Hair-model application photos: reviewed by the owner / manager only.
  const modelPhoto = p && !p.sharedWithBarber && !reference && (auth.user.role === "OWNER" || auth.user.role === "MANAGER")
    ? await db.modelApplication.findFirst({ where: { businessId: auth.user.businessId, OR: [{ photoFrontId: id }, { photoSideId: id }, { photoBackId: id }] }, select: { id: true } }) : null;
  // Owner/manager: photos the customer allowed for public use, or attached to their private support request.
  const isOwner = auth.user.role === "OWNER" || auth.user.role === "MANAGER";
  const ownerPhoto = p && !p.sharedWithBarber && !reference && !modelPhoto && isOwner
    ? (p.publicConsent || !!(await db.supportRequest.findFirst({ where: { businessId: auth.user.businessId, photoId: id }, select: { id: true } }))) : false;
  if (!p || (!p.sharedWithBarber && !reference && !modelPhoto && !ownerPhoto)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.data), { headers: { "Content-Type": p.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
