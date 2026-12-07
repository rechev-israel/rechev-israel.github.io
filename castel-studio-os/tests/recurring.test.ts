import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("recurring appointments — תור קבוע (PostgreSQL)", () => {
  let db: any, ob: any, xp: any, rc: any;
  let biz = "", serviceId = "";
  const now = new Date(Date.UTC(2027, 2, 1, 4, 0)); // Mon 1 Mar 2027

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ob = await import("@/server/services/online-booking");
    xp = await import("@/server/services/experience");
    rc = await import("@/server/services/recurring");
    const b = await db.business.create({ data: { name: "Recurring", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    const branch = await db.branch.findFirstOrThrow({ where: { businessId: biz } });
    await db.availabilityRule.create({ data: { branchId: branch.id, weekday: 4, startTime: "16:00", endTime: "20:00" } }); // Thursdays
    await db.user.create({ data: { businessId: biz, email: `r${Date.now()}@rc.local`, name: "Barber", passwordHash: "x", role: "OWNER", acceptsBookings: true } });
    serviceId = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 30, minNoticeMin: 60, maxDaysAhead: 30, maxActivePerPhone: 1 } });
  });
  const book = async (phone: string, day: string, hour = 16) => ob.createOnlineBooking(biz, { serviceId, staffId: "any", date: day, start: Date.UTC(2027, 2, Number(day.slice(8)), hour - 2, 0), name: "לקוח קבוע", phone }, now);

  it("off by default", async () => {
    const r = await book("0561000001", "2027-03-04");
    await expect(rc.createSeriesFromToken(r.token, 1, now)).rejects.toThrow("disabled");
    await db.appointment.update({ where: { id: r.appointment.id }, data: { status: "CANCELLED" } });
  });

  it("weekly: books the next Thursdays ahead at the same time, skips a taken week, never double-books", async () => {
    await xp.saveExperience(biz, "recurring", { enabled: true, horizonWeeks: 4, intervals: [1, 2], maxPerCustomer: 1 });
    // someone else already has Thursday 18 March at 18:00
    await book("0561000009", "2027-03-18", 18);
    const r = await book("0561000002", "2027-03-04", 18);
    await expect(rc.createSeriesFromToken(r.token, 3, now)).rejects.toThrow("interval");
    const s = await rc.createSeriesFromToken(r.token, 1, now);
    const appts = await db.appointment.findMany({ where: { seriesId: s.id }, orderBy: { startsAt: "asc" } });
    const days = appts.map((a: any) => a.startsAt.toISOString().slice(0, 10));
    expect(days).toEqual(["2027-03-04", "2027-03-11", "2027-03-25"]); // 18th skipped (taken), horizon 4 weeks
    expect(appts.every((a: any) => a.startsAt.getUTCHours() === 16 && a.status === "CONFIRMED" && a.source !== "online" || a.id === r.appointment.id)).toBe(true);
    const fresh = await db.recurringSeries.findUniqueOrThrow({ where: { id: s.id } });
    expect(fresh.skipped).toEqual(["2027-03-18"]);
    expect(await db.notification.count({ where: { dedupeKey: `recurring-skip:${s.id}:2027-03-18` } })).toBe(1);
    // running again (heartbeat) creates nothing new
    expect(await rc.recurringTick(biz, now)).toBe(0);
    expect(await db.appointment.count({ where: { seriesId: s.id } })).toBe(3);
    // a week later the horizon moves forward by one visit
    expect(await rc.recurringTick(biz, new Date(now.getTime() + 7 * 86400_000))).toBe(1);
    await expect(rc.createSeriesFromToken(r.token, 1, now)).rejects.toThrow("already");
  });

  it("customer ends it: future visits outside the cancellation notice are cancelled", async () => {
    const s = await db.recurringSeries.findFirstOrThrow({ where: { businessId: biz, status: "ACTIVE" } });
    const res = await rc.endSeries({ customerId: s.customerId }, s.id, now);
    expect(res.kept).toBe(0);
    expect(await db.appointment.count({ where: { seriesId: s.id, status: { in: ["SCHEDULED", "CONFIRMED"] } } })).toBe(0);
    expect((await db.recurringSeries.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("ENDED");
    expect(await rc.recurringTick(biz, now)).toBe(0);
  });
});
