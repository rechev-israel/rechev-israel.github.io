import { db } from "@/lib/db";
import { publicBusiness } from "@/server/services/online-booking";

export const dynamic = "force-dynamic";

/** A bookable barber's public profile photo (he chose to show it to customers). Nothing else about him is exposed. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{8,40}$/i.test(id)) return new Response(null, { status: 404 });
  const b = await publicBusiness();
  const u = b && await db.user.findFirst({ where: { id, businessId: b.id, isActive: true, acceptsBookings: true }, select: { photoMime: true, photoData: true } });
  if (!u?.photoData || !u.photoMime) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(u.photoData), { headers: {
    "Content-Type": u.photoMime, "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable",
    "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin",
  } });
}
