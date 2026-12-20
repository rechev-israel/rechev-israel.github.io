/**
 * Google reviews shown on the customer website (Places API, New).
 *
 * Off until the owner adds GOOGLE_PLACES_API_KEY to the server environment (never sent to the browser).
 * The business is found by the Google Maps "CID" inside the owner's own review link
 * (g.page/r/CbJNoslLk_MiEBM/review → CID 2518518570344926642); a search result is used only when its
 * Maps link carries exactly that CID, so another shop can never be shown by mistake. GOOGLE_PLACE_ID
 * overrides the lookup. Google returns at most 5 reviews; results are kept for 6 hours (≈ 4 calls/day,
 * well inside Google's free monthly allowance).
 */

export const BUSINESS_CID = "2518518570344926642";
const PLACES = "https://places.googleapis.com/v1";
const TTL_MS = 6 * 3600_000;

export type GoogleReview = { name: string; profile: string | null; photo: string | null; rating: number; text: string; when: string; time: string | null };
export type GoogleReviews = { enabled: boolean; rating: number | null; count: number; url: string | null; items: GoogleReview[] };

const OFF: GoogleReviews = { enabled: false, rating: null, count: 0, url: null, items: [] };
let cache: { at: number; data: GoogleReviews } | null = null;
let placeId: string | null = null;

type FetchLike = typeof fetch;

export function cidMatches(mapsUri: unknown, cid = BUSINESS_CID): boolean {
  if (typeof mapsUri !== "string") return false;
  const m = /[?&]cid=(\d+)/.exec(mapsUri);
  return !!m && m[1] === cid;
}

async function resolvePlace(key: string, f: FetchLike): Promise<string | null> {
  if (process.env.GOOGLE_PLACE_ID) return process.env.GOOGLE_PLACE_ID;
  if (placeId) return placeId;
  for (const q of ["il.cutzz אשקלון", "il.cutzz Ashkelon", "il.cutzz"]) {
    const r = await f(`${PLACES}/places:searchText`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id,places.googleMapsUri" },
      body: JSON.stringify({ textQuery: q, languageCode: "he", regionCode: "IL" }),
    });
    if (!r.ok) throw new Error(`places search ${r.status}`);
    const d = (await r.json()) as { places?: { id?: string; googleMapsUri?: string }[] };
    const hit = (d.places ?? []).find((p) => p.id && cidMatches(p.googleMapsUri));
    if (hit?.id) return (placeId = hit.id);
  }
  return null;
}

type RawReview = {
  rating?: number;
  text?: { text?: string };
  originalText?: { text?: string };
  relativePublishTimeDescription?: string;
  publishTime?: string;
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
};

export function normalize(d: { rating?: number; userRatingCount?: number; googleMapsUri?: string; reviews?: RawReview[] }): GoogleReviews {
  const items = (d.reviews ?? [])
    .map((r) => ({
      name: (r.authorAttribution?.displayName ?? "").trim() || "Google user",
      profile: r.authorAttribution?.uri?.startsWith("https://") ? r.authorAttribution.uri : null,
      photo: r.authorAttribution?.photoUri?.startsWith("https://") ? r.authorAttribution.photoUri : null,
      rating: Math.max(1, Math.min(5, Math.round(Number(r.rating) || 0))),
      text: (r.originalText?.text ?? r.text?.text ?? "").trim().slice(0, 1200),
      when: r.relativePublishTimeDescription ?? "",
      time: r.publishTime ?? null,
    }))
    .filter((r) => r.rating >= 1);
  return {
    enabled: true,
    rating: typeof d.rating === "number" ? Math.round(d.rating * 10) / 10 : null,
    count: Number(d.userRatingCount) || 0,
    url: typeof d.googleMapsUri === "string" ? d.googleMapsUri : `https://maps.google.com/?cid=${BUSINESS_CID}`,
    items,
  };
}

/** Public Google reviews; never throws (a failure keeps the last good copy, or shows nothing). */
export async function googleReviews(f: FetchLike = fetch, now = Date.now()): Promise<GoogleReviews> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return OFF;
  if (cache && now - cache.at < TTL_MS) return cache.data;
  try {
    const id = await resolvePlace(key, f);
    if (!id) return cache?.data ?? OFF;
    const r = await f(`${PLACES}/places/${encodeURIComponent(id)}?languageCode=he`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,googleMapsUri,reviews" },
    });
    if (!r.ok) throw new Error(`place details ${r.status}`);
    const data = normalize(await r.json());
    cache = { at: now, data };
    return data;
  } catch (e) {
    console.error("[google-reviews]", e instanceof Error ? e.message : e);
    return cache?.data ?? OFF;
  }
}

export function __resetGoogleReviews() { cache = null; placeId = null; }
