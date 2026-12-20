import { beforeAll, describe, expect, it } from "vitest";
import { businessScore, dueCustomers, goalProgress, moneyLeaks, periodStats, radar, rootCause, simulate, type IAppt } from "@/domain/intelligence";

/* eslint-disable @typescript-eslint/no-explicit-any */
const NOW = new Date("2026-12-19T12:00:00Z");
const D = 86400_000;
let n = 0;
const ap = (daysAgo: number, status: IAppt["status"], extra: Partial<IAppt> = {}): IAppt => {
  const startsAt = new Date(NOW.getTime() - daysAgo * D);
  return { id: `a${n++}`, startsAt, createdAt: new Date(startsAt.getTime() - 3 * D), cancelledAt: status === "CANCELLED" ? new Date(startsAt.getTime() - 2 * 3600_000) : null, status, revenue: 60, service: "תספורת", customerId: "c1", cancelReason: null, source: "online", paymentStatus: "PAID", ...extra };
};

describe("intelligence (pure)", () => {
  it("period stats count only completed visits as revenue", () => {
    const l = [ap(1, "COMPLETED"), ap(2, "COMPLETED", { revenue: 90, service: "גזירות" }), ap(3, "CANCELLED"), ap(4, "NO_SHOW")];
    const s = periodStats(l, new Date(NOW.getTime() - 30 * D), NOW);
    expect(s).toMatchObject({ completed: 2, revenue: 150, avgTicket: 75, cancelled: 1, noShow: 1, cancelRate: 25 });
    expect(s.byService[0]).toEqual({ service: "גזירות", visits: 1, revenue: 90 });
    expect(periodStats([], NOW, NOW).avgTicket).toBeNull();
  });

  it("radar fires only on a meaningful baseline and ±30% change", () => {
    const base = Array.from({ length: 16 }, (_, i) => ap(8 + i, "COMPLETED")); // 4/week for 4 weeks
    expect(radar(base, NOW).find((s) => s.key === "revenue")?.direction).toBe("down"); // nothing this week
    const busy = [...base, ...Array.from({ length: 8 }, (_, i) => ap(i % 6, "COMPLETED"))];
    const rev = radar(busy, NOW).find((s) => s.key === "revenue");
    expect(rev).toMatchObject({ direction: "up", good: true });
    expect(radar([ap(1, "NO_SHOW")], NOW).find((s) => s.key === "noShows")).toBeUndefined(); // baseline too small
  });

  it("money leaks: no-shows, late cancels (< notice), unpaid completed", () => {
    const l = [ap(1, "NO_SHOW"), ap(2, "CANCELLED"), ap(3, "CANCELLED", { cancelledAt: new Date(NOW.getTime() - 10 * D) }), ap(4, "COMPLETED", { paymentStatus: "UNPAID" })];
    const m = moneyLeaks(l, new Date(NOW.getTime() - 90 * D), NOW, 24);
    expect(m.noShows).toEqual({ count: 1, value: 60 });
    expect(m.lateCancels.count).toBe(1);
    expect(m.unpaid.count).toBe(1);
  });

  it("root cause groups losses by lead time and reason", () => {
    const l = [ap(1, "CANCELLED", { createdAt: new Date(NOW.getTime() - 1 * D - 3600_000), cancelReason: "מחלה" }), ap(2, "COMPLETED"), ap(3, "NO_SHOW", { cancelReason: "מחלה" })];
    const r = rootCause(l, new Date(NOW.getTime() - 90 * D), NOW);
    expect(r.lost).toBe(2);
    expect(r.byLead.find((b) => b.key === "<24h")?.lost).toBe(1);
    expect(r.reasons[0]).toEqual({ reason: "מחלה", count: 2 });
  });

  it("due customers: past their own rhythm, no upcoming booking", () => {
    const l = [ap(70, "COMPLETED"), ap(49, "COMPLETED"), ap(28, "COMPLETED")]; // every 21 days, last 28 days ago
    expect(dueCustomers(l, NOW)).toHaveLength(1);
    expect(dueCustomers([...l, ap(-3, "CONFIRMED")], NOW)).toHaveLength(0);
    expect(dueCustomers([ap(40, "COMPLETED")], NOW)).toHaveLength(0); // one visit: no rhythm yet
  });

  it("score uses only parts with enough data", () => {
    const empty = periodStats([], NOW, NOW);
    expect(businessScore(empty, empty, { customers: 0, returning: 0 }, { count: 0, avg: null }).score).toBeNull();
    const s = businessScore(empty, empty, { customers: 10, returning: 7 }, { count: 4, avg: 4.5 });
    expect(s.score).toBe(Math.round((70 + 90) / 2));
  });

  it("decision lab: owner's assumptions, break-even", () => {
    const r = simulate({ visitsPerMonth: 100, avgTicket: 60, avgDurationMin: 30 }, { pricePct: 10, lossPct: 0, extraHoursWeek: 0, fillPct: 0 });
    expect(r).toMatchObject({ current: 6000, projected: 6600, delta: 600, breakEvenLossPct: 9.1 });
    expect(simulate({ visitsPerMonth: 100, avgTicket: 60, avgDurationMin: 30 }, { pricePct: 0, lossPct: 0, extraHoursWeek: 1, fillPct: 100 }).extraVisits).toBe(9);
  });

  it("goal progress (lower is better for no-show)", () => {
    expect(goalProgress("revenue", 1000, 500)).toEqual({ pct: 50, met: false });
    expect(goalProgress("noShowRate", 5, 4)).toEqual({ pct: 100, met: true });
    expect(goalProgress("visits", 10, null).pct).toBeNull();
  });
});

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("intelligence storage (PostgreSQL)", () => {
  let db: any, svc: any, biz = "";
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    svc = await import("@/server/services/intelligence");
    biz = (await db.business.create({ data: { name: "Intel", category: "x", city: "Ashkelon" } })).id;
  });
  it("goals upsert, clear and validate", async () => {
    await svc.saveGoal(biz, "2026-12", "revenue", "5000");
    await svc.saveGoal(biz, "2026-12", "revenue", "6000");
    expect((await db.businessGoal.findMany({ where: { businessId: biz } }))[0].target).toBe(6000);
    await svc.saveGoal(biz, "2026-12", "revenue", "");
    expect(await db.businessGoal.count({ where: { businessId: biz } })).toBe(0);
    await expect(svc.saveGoal(biz, "2026-12", "magic", "1")).rejects.toThrow("bad_metric");
    await expect(svc.saveGoal(biz, "12-2026", "visits", "1")).rejects.toThrow("bad_month");
  });
  it("market entries need a source and a real date", async () => {
    await expect(svc.addMarketEntry(biz, "u", { kind: "price", subject: "X", source: "", observedAt: "2026-12-01" })).rejects.toThrow("no_source");
    await expect(svc.addMarketEntry(biz, "u", { kind: "price", subject: "X", source: "ig", observedAt: "2099-01-01" })).rejects.toThrow("bad_date");
    const e = await svc.addMarketEntry(biz, "u", { kind: "price", subject: "מספרה א", price: "70", source: "https://example.com", observedAt: "2026-12-01" });
    expect(e.price).toBe(70);
    await svc.deleteMarketEntry(biz, e.id);
  });
  it("site events: allow-listed names only, counted per day", async () => {
    await svc.recordSiteEvent(biz, "page_view", "/book/");
    await svc.recordSiteEvent(biz, "page_view", "/book/");
    await svc.recordSiteEvent(biz, "book_done", "/book/");
    await expect(svc.recordSiteEvent(biz, "steal_data", "/")).rejects.toThrow("bad_event");
    await svc.recordSiteEvent(biz, "page_view", "https://evil.example/x?y=1");
    const f = await svc.siteFunnel(biz, 30);
    expect(f.funnel[0].count).toBe(3);
    expect(f.funnel.find((x: any) => x.step === "book_done").count).toBe(1);
    expect(f.pages.map((p: any) => p.path).sort()).toEqual(["/book/", "/other"]);
  });
  it("consenting visitors: hashed id, furthest step, returning", async () => {
    const vid = "abcdefghij0123456789";
    await expect(svc.recordVisitorEvent(biz, "bad id!", "page_view")).rejects.toThrow("bad_visitor");
    const d1 = new Date("2026-12-10T10:00:00Z"), d2 = new Date("2026-12-12T10:00:00Z");
    await svc.recordVisitorEvent(biz, vid, "page_view", d1);
    await svc.recordVisitorEvent(biz, vid, "book_time", d1);
    await svc.recordVisitorEvent(biz, vid, "book_open", d1);
    await svc.recordVisitorEvent(biz, vid, "page_view", d2);
    await svc.recordVisitorEvent(biz, "zzzzzzzzzzzzzzzzzzzz", "book_done", d2);
    const raw = JSON.stringify(await db.siteVisit.findMany({ where: { businessId: biz } }));
    expect(raw).not.toContain(vid);
    const v = await svc.visitorStats(biz, 30, new Date("2026-12-13T10:00:00Z"));
    expect(v.unique).toBe(2);
    expect(v.returning).toBe(1);
    expect(v.booked).toBe(1);
    expect(v.stoppedAt[3].count).toBe(1);
    expect((await db.siteVisitor.findFirst({ where: { businessId: biz, visitorHash: svc.visitorHash(biz, vid) } }))?.days).toBe(2);
  });
  it("hub works on an empty business without inventing numbers", async () => {
    const h = await svc.intelligenceHub(biz);
    expect(h.cur.revenue).toBe(0);
    expect(h.score.score).toBeNull();
    expect(h.radar).toEqual([]);
  });
});

describe("google review ask", () => {
  it("is offered only once per customer", async () => {
    const { claimGoogleReviewAsk } = await import("@/server/services/reviews");
    const { db } = await import("@/lib/db");
    const b = await db.business.create({ data: { name: "G", category: "x", city: "Ashkelon" } });
    const c = await db.customer.create({ data: { businessId: b.id, firstName: "א", phone: `+9725${Date.now() % 100000000}` } });
    expect(await claimGoogleReviewAsk(null)).toBe(false);
    const [x, y] = await Promise.all([claimGoogleReviewAsk(c.id), claimGoogleReviewAsk(c.id)]);
    expect([x, y].filter(Boolean).length).toBe(1);
    expect(await claimGoogleReviewAsk(c.id)).toBe(false);
  });
});
