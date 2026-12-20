/** Cross-origin access for the business's own website(s) to the public booking API. Anything else gets no CORS headers. */
const ORIGINS = new Set(["https://ilcutzz.com", "https://www.ilcutzz.com", "https://remarkable-sfogliatella-b3c7b4.netlify.app", ...(process.env.EMBED_ALLOWED_ORIGINS ?? "").split(/[\s,]+/).filter((o) => /^https:\/\/[a-z0-9.-]+$/i.test(o) || (!process.env.VERCEL && /^http:\/\/localhost:\d+$/.test(o)))]);

/** Netlify deploy previews of the same site (unpublished drafts the owner reviews before going live). */
const PREVIEW = /^https:\/\/[a-f0-9]{24}--remarkable-sfogliatella-b3c7b4\.netlify\.app$/;

export function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin");
  if (!o || !(ORIGINS.has(o) || PREVIEW.test(o))) return {};
  return { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Device", "Access-Control-Max-Age": "600", Vary: "Origin" };
}

export const preflight = (req: Request) => new Response(null, { status: 204, headers: cors(req) });

/** Re-wrap a Response with CORS headers. */
export function withCors(req: Request, res: Response) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(cors(req))) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

/**
 * Public, identical-for-everyone GET data (no cookies, no personal fields): let Vercel's edge cache serve it close to the
 * visitor and refresh it in the background. Browsers keep their own Cache-Control. Only successful responses are cached.
 * `Access-Control-Allow-Origin: *` is safe here (no credentials) and keeps one cached copy valid for every allowed site.
 */
export function edgeCached(res: Response, maxAge: number, stale: number) {
  if (res.status !== 200) return res;
  const h = new Headers(res.headers);
  h.set("Access-Control-Allow-Origin", "*");
  h.delete("Vary");
  h.set("Vercel-CDN-Cache-Control", `max-age=${maxAge}, stale-while-revalidate=${stale}`);
  return new Response(res.body, { status: res.status, headers: h });
}
