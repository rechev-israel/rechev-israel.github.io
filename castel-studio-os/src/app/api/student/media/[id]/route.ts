import { currentStudent } from "@/server/academy/student-auth";
import { getSessionUser } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { studentMedia } from "@/server/services/learning";

export const dynamic = "force-dynamic";

/** Homework photos and videos are private: the student who sent them, or academy staff. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, pt = new URL(req.url).searchParams.get("pt");
  const user = pt ? null : await getSessionUser();
  const st = user && can(user.role, "academy.view") ? null : await currentStudent(pt ?? undefined);
  const m = await studentMedia(id, user && can(user.role, "academy.view") ? { businessId: user.businessId } : { studentId: st?.id });
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
