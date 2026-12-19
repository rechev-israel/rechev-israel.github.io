import { db } from "@/lib/db";
import { requireApiUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/** Owner/manager preview of any community post (drafts and hidden ones included). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(req, "crm.edit");
  if ("error" in auth) return auth.error;
  if (auth.user.role !== "OWNER" && auth.user.role !== "MANAGER") return new Response(null, { status: 404 });
  const { id } = await params;
  const p = await db.communityPost.findFirst({ where: { id, businessId: auth.user.businessId }, select: { mime: true, data: true } });
  if (!p) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.data), { headers: { "Content-Type": p.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
