import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("loyalty: points ledger, levels, rewards shop, offers / drops, challenges, birthday, comeback, membership (PostgreSQL)", () => {
  let db: any, ly: any, dx: any;
  let biz = "", cut = "", owner = "", c: any, other: any;
  const now = new Date("2026-12-07T10:00:00Z");
  const visit = (cust: any, iso: string, status = "COMPLETED") =>
    db.appointment.create({ data: { businessId: biz, customerId: cust.id, serviceId: cut, staffId: owner, startsAt: new Date(iso), endsAt: new Date(new Date(iso).getTime() + 30 * 60_000), status, source: "ONLINE" } });
  const cfg = (o: Record<string, unknown> = {}) => dx.parseLoyalty({ pointsEnabled: true, pointsPerVisit: 10, levelsEnabled: true, levels: { silver: { minVisits: 2, benefits: ["קפה"] }, gold: { minVisits: 4, benefits: [] }, black: { minVisits: 0 } }, ...o });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ly = await import("@/server/services/loyalty");
    dx = await import("@/domain/experience");
    const b = await db.business.create({ data: { name: "Loyal", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    owner = (await db.user.create({ data: { businessId: biz, email: `ly${Date.now()}@ly.local`, name: "Barber", passwordHash: "x", role: "OWNER" } })).id;
    cut = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    c = await db.customer.create({ data: { businessId: biz, firstName: "נאמן", phone: "+972583000001" } });
    other = await db.customer.create({ data: { businessId: biz, firstName: "אחר", phone: "+972583000002" } });
  });

  it("everything is off by default and levels need owner thresholds", () => {
    const off = dx.parseLoyalty({});
    expect([off.pointsEnabled, off.pointsPerVisit, off.levelsEnabled, off.birthdayEnabled, off.comebackEnabled]).toEqual([false, 0, false, false, false]);
    expect(dx.levelFor(50, { levelsEnabled: true, levels: off.levels })).toBeNull(); // no thresholds → no levels
    expect(dx.levelFor(3, cfg())).toMatchObject({ current: { key: "silver" }, next: { key: "gold", remaining: 1 } });
    expect(dx.levelFor(1, cfg())).toMatchObject({ current: null, next: { key: "silver", remaining: 1 } });
    expect(dx.eligible("level:silver", { vip: false, level: "gold", visits: 0 })).toBe(true);
    expect(dx.eligible("level:black", { vip: false, level: "gold", visits: 0 })).toBe(false);
    expect(dx.eligible("visits:3", { vip: false, level: null, visits: 2 })).toBe(false);
  });

  it("points: one entry per qualifying visit day, idempotent, respects 'since'", async () => {
    await visit(c, "2026-10-01T08:00:00Z"); await visit(c, "2026-10-01T09:00:00Z"); // same day → once
    await visit(c, "2026-11-01T08:00:00Z"); await visit(c, "2026-11-20T08:00:00Z", "CANCELLED");
    await ly.syncLoyalty(c, cfg({ pointsSince: "2026-10-15" }), { vip: false, clubVisits: 2 }, now);
    expect(await ly.pointsBalance(c.id)).toBe(10);
    await ly.syncLoyalty(c, cfg(), { vip: false, clubVisits: 2 }, now);
    await ly.syncLoyalty(c, cfg(), { vip: false, clubVisits: 2 }, now);
    expect(await ly.pointsBalance(c.id)).toBe(20);
  });

  it("rewards shop: server-side balance check, atomic deduction, stock, no double redemption", async () => {
    const item = (await db.rewardShopItem.create({ data: { businessId: biz, title: "שעווה", cost: 15, stock: 1, active: true } })).id;
    const hidden = (await db.rewardShopItem.create({ data: { businessId: biz, title: "לא פעיל", cost: 1, active: false } })).id;
    await expect(ly.redeemShopItem(c, hidden, "nonce-hidden-1", 30, now)).rejects.toThrow("not_found");
    const [a, b] = await Promise.all([ly.redeemShopItem(c, item, "nonce-same-111", 30, now), ly.redeemShopItem(c, item, "nonce-same-111", 30, now)]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(await ly.pointsBalance(c.id)).toBe(5);
    expect(await db.loyaltyReward.count({ where: { customerId: c.id, kind: "shop" } })).toBe(1);
    await expect(ly.redeemShopItem(c, item, "nonce-second-2", 30, now)).rejects.toThrow(/sold_out|points/);
    await db.rewardShopItem.update({ where: { id: item }, data: { stock: 5 } });
    await expect(ly.redeemShopItem(c, item, "nonce-third-33", 30, now)).rejects.toThrow("points");
    await expect(ly.redeemShopItem(other, item, "nonce-other-4", 30, now)).rejects.toThrow("points");
  });

  it("offers and drops: eligibility, real capacity, one claim per customer, dates", async () => {
    const id = await ly.saveOffer(biz, { kind: "drop", title: "ערב VIP", eligibility: "visits:2", capacity: "1", active: true });
    const ctx = { vip: false, level: "silver", visits: 2 };
    await expect(ly.claimOffer(other, id, { vip: false, level: null, visits: 0 }, 30, now)).rejects.toThrow("not_eligible");
    await ly.claimOffer(c, id, ctx, 30, now);
    await expect(ly.claimOffer(c, id, ctx, 30, now)).rejects.toThrow("already");
    const third = await db.customer.create({ data: { businessId: biz, firstName: "שלישי", phone: "+972583000003" } });
    await expect(ly.claimOffer(third, id, ctx, 30, now)).rejects.toThrow("sold_out");
    const future = await ly.saveOffer(biz, { title: "בקרוב", startsAt: "2027-01-10", active: true });
    await expect(ly.claimOffer(c, future, ctx, 30, now)).rejects.toThrow("not_found");
    const draft = await ly.saveOffer(biz, { title: "טיוטה", active: false });
    await expect(ly.claimOffer(c, draft, ctx, 30, now)).rejects.toThrow("not_found");
    const v = await ly.loyaltyView(c, cfg(), { vip: false, clubVisits: 2 }, now);
    expect(v.drops).toEqual([expect.objectContaining({ title: "ערב VIP", claimed: true, remaining: 0 })]);
    expect(v.offers.map((o: any) => o.title)).not.toContain("טיוטה");
  });

  it("challenges reward only verified activity, and only with an owner-written reward", async () => {
    await ly.saveChallenge(biz, { title: "3 ביקורים בסתיו", metric: "visits", target: 2, startsAt: "2026-09-01", endsAt: "2026-12-31", rewardLabel: "מוצר עיצוב", active: true });
    await ly.saveChallenge(biz, { title: "בלי פרס", metric: "visits", target: 1, active: true });
    await ly.syncLoyalty(c, cfg(), { vip: false, clubVisits: 2 }, now);
    const r = await db.loyaltyReward.findMany({ where: { customerId: c.id, kind: "challenge" } });
    expect(r.map((x: any) => x.label)).toEqual(["3 ביקורים בסתיו: מוצר עיצוב"]);
    await ly.syncLoyalty(other, cfg(), { vip: false, clubVisits: 0 }, now);
    expect(await db.loyaltyReward.count({ where: { customerId: other.id, kind: "challenge" } })).toBe(0);
  });

  it("birthday: voluntary date, benefit only when configured, once a year; comeback after a quiet period", async () => {
    await expect(ly.setBirthday(c, "02-30")).rejects.toThrow("invalid");
    expect(await ly.setBirthday(c, "12-09")).toBe("12-09");
    await ly.syncLoyalty(c, cfg({ birthdayEnabled: true, birthdayBenefit: "" }), { vip: false, clubVisits: 2 }, now);
    expect(await db.loyaltyReward.count({ where: { customerId: c.id, kind: "birthday" } })).toBe(0); // greeting only
    await ly.syncLoyalty(c, cfg({ birthdayEnabled: true, birthdayBenefit: "קפה ועוגה" }), { vip: false, clubVisits: 2 }, now);
    await ly.syncLoyalty(c, cfg({ birthdayEnabled: true, birthdayBenefit: "קפה ועוגה" }), { vip: false, clubVisits: 2 }, now);
    expect(await db.loyaltyReward.count({ where: { customerId: c.id, kind: "birthday" } })).toBe(1);
    expect(ly.birthdayWindow(new Date(Date.UTC(2000, 0, 2, 12)), 7, new Date("2026-12-30T10:00:00Z"))).toMatchObject({ inWindow: true, year: 2027 });
    // comeback: last visit 1 Nov, 36 days ago
    await ly.syncLoyalty(c, cfg({ comebackEnabled: true, comebackAfterDays: 60, comebackBenefit: "10% הנחה" }), { vip: false, clubVisits: 2 }, now);
    expect(await db.loyaltyReward.count({ where: { customerId: c.id, kind: "comeback" } })).toBe(0);
    await ly.syncLoyalty(c, cfg({ comebackEnabled: true, comebackAfterDays: 30, comebackBenefit: "10% הנחה" }), { vip: false, clubVisits: 2 }, now);
    expect(await db.loyaltyReward.count({ where: { customerId: c.id, kind: "comeback" } })).toBe(1);
  });

  it("membership: owner activates (no billing), remaining haircuts this month from completed visits", async () => {
    const plan = await ly.savePlan(biz, { name: "מנוי חודשי", monthlyPrice: "", haircutsPerMonth: 2, serviceIds: [cut, "ghost"], active: true });
    expect((await db.membershipPlan.findUnique({ where: { id: plan } })).serviceIds).toEqual([cut]);
    expect((await db.membershipPlan.findUnique({ where: { id: plan } })).monthlyPrice).toBeNull(); // no invented price
    expect(await ly.membershipFor(c, now)).toBeNull();
    await ly.activateMembership({ id: owner, businessId: biz }, c.id, plan, new Date("2026-12-01T08:00:00Z"));
    await visit(c, "2026-12-03T08:00:00Z");
    expect(await ly.membershipFor(c, now)).toMatchObject({ plan: { name: "מנוי חודשי" }, used: 1, remaining: 1 });
    await expect(ly.activateMembership({ id: owner, businessId: "x" }, c.id, plan)).rejects.toThrow("not_found");
    await ly.endMembership(biz, c.id);
    expect(await ly.membershipFor(c, now)).toBeNull();
  });
});
