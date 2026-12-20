import { afterEach, describe, expect, it } from "vitest";
import { __resetGoogleReviews, BUSINESS_CID, cidMatches, googleReviews } from "@/server/services/google-reviews";

const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
const details = { rating: 4.94, userRatingCount: 12, googleMapsUri: `https://maps.google.com/?cid=${BUSINESS_CID}`,
  reviews: [{ rating: 5, originalText: { text: "מקצוען אמיתי" }, text: { text: "translated" }, relativePublishTimeDescription: "לפני שבוע",
    authorAttribution: { displayName: "דני כ", uri: "https://www.google.com/maps/contrib/1", photoUri: "javascript:alert(1)" } }] };

afterEach(() => { delete process.env.GOOGLE_PLACES_API_KEY; delete process.env.GOOGLE_PLACE_ID; __resetGoogleReviews(); });

describe("google reviews", () => {
  it("is off without a key and calls nothing", async () => {
    let calls = 0;
    const r = await googleReviews((async () => { calls++; return ok({}); }) as typeof fetch);
    expect(r.enabled).toBe(false); expect(calls).toBe(0);
  });
  it("only uses the search result whose Maps link has our CID", async () => {
    process.env.GOOGLE_PLACES_API_KEY = "k";
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u);
      if (u.endsWith(":searchText")) return ok({ places: [{ id: "other", googleMapsUri: "https://maps.google.com/?cid=1" }, { id: "ours", googleMapsUri: `https://maps.google.com/?cid=${BUSINESS_CID}` }] });
      return ok(details); }) as unknown as typeof fetch;
    const r = await googleReviews(f, 1000);
    expect(urls[1]).toContain("/places/ours?");
    expect(r).toMatchObject({ enabled: true, rating: 4.9, count: 12 });
    expect(r.items[0]).toMatchObject({ name: "דני כ", text: "מקצוען אמיתי", rating: 5, photo: null, profile: "https://www.google.com/maps/contrib/1" });
    // cached for 6 hours
    await googleReviews(f, 1000 + 3600_000); expect(urls.length).toBe(2);
  });
  it("shows nothing when no result matches (never another shop)", async () => {
    process.env.GOOGLE_PLACES_API_KEY = "k";
    const r = await googleReviews((async () => ok({ places: [{ id: "x", googleMapsUri: "https://maps.google.com/?cid=5" }] })) as unknown as typeof fetch);
    expect(r.enabled).toBe(false);
  });
  it("keeps the last good copy when Google fails", async () => {
    process.env.GOOGLE_PLACES_API_KEY = "k"; process.env.GOOGLE_PLACE_ID = "p";
    await googleReviews((async () => ok(details)) as unknown as typeof fetch, 0);
    const r = await googleReviews((async () => new Response("", { status: 500 })) as unknown as typeof fetch, 7 * 3600_000);
    expect(r.count).toBe(12);
  });
  it("cid matching is exact", () => {
    expect(cidMatches(`https://maps.google.com/?cid=${BUSINESS_CID}`)).toBe(true);
    expect(cidMatches(`https://maps.google.com/?cid=${BUSINESS_CID}9`)).toBe(false);
  });
});
