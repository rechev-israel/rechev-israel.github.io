import { publicBusiness } from "@/server/services/online-booking";
import { publicSiteMedia } from "@/server/services/site";

export const dynamic = "force-dynamic";

/** Only images the owner currently shows on the website; anything else is 404. */
export async function GET(req: Request) {
  const b = await publicBusiness();
  const m = b ? await publicSiteMedia(b.id, new URL(req.url).searchParams.get("id")) : null;
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Cache-Control": "public, max-age=600", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin" } });
}
