import { publicBusiness } from "@/server/services/online-booking";
import { publicMedia } from "@/server/services/community";

export const dynamic = "force-dynamic";

/** Media of a published community post (?id=). Unpublished, hidden or expired posts return 404. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const b = await publicBusiness();
  const m = b ? await publicMedia(b.id, id) : null;
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin" } });
}
