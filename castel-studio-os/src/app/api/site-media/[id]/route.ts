import { requireApiUser } from "@/server/auth/session";
import { db } from "@/lib/db";

/** Gallery photos inside the management system (also hidden ones). Staff with website permission only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireApiUser(req, "site.edit");
  if ("error" in u) return u.error;
  const m = await db.publicMedia.findFirst({ where: { id: (await params).id, businessId: u.user.businessId }, select: { mime: true, data: true } });
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
