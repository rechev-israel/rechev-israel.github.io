import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

// March 2027, Israel = UTC+2 (DST starts 26 March). Shop hours: Tue + Wed 09:00–13:00.
const at = (day: number, h: number, m = 0) => new Date(Date.UTC(2027, 2, day, h - 2, m));

d("smart booking & arrival (PostgreSQL)", () => {
  let db: any, ob: any, xp: any, ar: any, cp: any;
  let biz = "", serviceId = "", branchId = "";
  const mon = at(1, 6); // Mon 1 Mar 06:00

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ob = await import("@/server/services/online-booking");
    xp = await import("@/server/services/experience");
    ar = await import("@/server/services/arrival");
    cp = await import("@/server/services/customer-portal");
    const b = await db.business.create({ data: { name: "Arrival", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    branchId = (await db.branch.findFirstOrThrow({ where: { businessId: biz } })).id;
    for (const wd of [2, 3]) await db.availabilityRule.create({ data: { branchId, weekday: wd, startTime: "09:00", endTime: "13:00" } });
    await db.user.create({ data: { businessId: biz, email: `a${Date.now()}@ar.local`, name: "Barber", passwordHash: "x", role: "OWNER", acceptsBookings: true } });
    serviceId = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 30, minNoticeMin: 60, maxDaysAhead: 30, maxActivePerPhone: 3, cancelNoticeMin: 180 } });
  });
  const book = (phone: string, day: number, h: number, m = 0, now = mon) =>
    ob.createOnlineBooking(biz, { serviceId, staffId: "any", date: `2027-03-${String(day).padStart(2, "0")}`, start: at(day, h, m).getTime(), name: "לקוח בדיקה", phone }, now);

  it("business status from real hours: closed → opening soon → open, and vacation from a shop-wide closure", async () => {
    expect(await ar.businessStatus(biz, mon)).toMatchObject({ status: "closed", nextOpen: { date: "2027-03-02", time: "09:00" } });
    expect(await ar.businessStatus(biz, at(2, 8, 30))).toMatchObject({ status: "opening_soon", nextOpen: { date: "2027-03-02", time: "09:00" } });
    expect(await ar.businessStatus(biz, at(2, 10))).toMatchObject({ status: "open", until: { time: "13:00" } });
    expect(await ar.businessStatus(biz, at(2, 14))).toMatchObject({ status: "closed", nextOpen: { date: "2027-03-03", time: "09:00" } });
    const off = await db.timeOff.create({ data: { businessId: biz, staffId: null, startsAt: at(15, 0), endsAt: at(18, 0), reason: "חופשה" } });
    expect(await ar.businessStatus(biz, at(16, 10))).toMatchObject({ status: "vacation", until: { date: "2027-03-18" }, nextOpen: { date: "2027-03-23", time: "09:00" } });
    await db.timeOff.delete({ where: { id: off.id } });
  });

  it("nearest free appointment is a real slot; last-minute shows only times freed by a cancellation that are still free", async () => {
    expect(await ar.nearestSlot(biz, mon)).toMatchObject({ date: "2027-03-02", time: "09:00", serviceId });
    expect(await ar.lastMinuteSlots(biz, mon)).toEqual([]);
    const r = await book("0571000001", 2, 10);
    await db.appointment.update({ where: { id: r.appointment.id }, data: { status: "CANCELLED", cancelledAt: mon } });
    expect((await ar.lastMinuteSlots(biz, mon)).map((x: any) => x.time)).toEqual(["10:00"]);
    await book("0571000002", 2, 10); // taken again → no longer offered
    expect(await ar.lastMinuteSlots(biz, mon)).toEqual([]);
  });

  it("'free today' uses the service customers book most, not the first (shortest) one", async () => {
    const trim = (await db.service.create({ data: { businessId: biz, nameHe: "סידור זקן", nameEn: "Beard", durationMin: 10, price: 20, sortOrder: -1 } })).id;
    const pop = await ar.popularServiceId(biz, at(1, 6));
    expect(pop).toBe(serviceId); // haircut was booked in the earlier test; the 10-min trim never
    expect((await ar.nearestSlot(biz, at(1, 6), pop)).serviceId).toBe(serviceId);
    await db.service.update({ where: { id: trim }, data: { isActive: false } });
  });

  it("'on my way' and check-in: only near the appointment, once each, one owner notification each", async () => {
    const r = await book("0571000003", 3, 11);
    const device = await cp.ensureDevice(r.appointment.customerId);
    const auth = { device, appointmentId: r.appointment.id };
    await expect(ar.arrivalTap(auth, "on_the_way", mon)).rejects.toThrow("too_early");
    await expect(ar.arrivalTap({ device: "x".repeat(43), appointmentId: r.appointment.id }, "on_the_way", at(3, 10))).rejects.toThrow("unauthorized");
    expect(await ar.arrivalTap(auth, "on_the_way", at(3, 10))).toMatchObject({ onTheWay: true, arrived: false });
    await ar.arrivalTap(auth, "on_the_way", at(3, 10, 5));
    await expect(ar.arrivalTap(auth, "arrived", at(3, 9, 30))).rejects.toThrow("too_early"); // check-in opens 60 min before
    expect(await ar.arrivalTap({ token: r.token }, "arrived", at(3, 10, 55))).toMatchObject({ arrived: true });
    await ar.arrivalTap(auth, "arrived", at(3, 10, 56));
    expect(await db.notification.count({ where: { entityId: r.appointment.id, kind: "customer_on_way" } })).toBe(1);
    expect(await db.notification.count({ where: { entityId: r.appointment.id, kind: "customer_arrived" } })).toBe(1);
    await xp.saveExperience(biz, "arrival", { buttons: false });
    await expect(ar.arrivalTap(auth, "arrived", at(3, 10, 57))).rejects.toThrow("disabled");
    await xp.saveExperience(biz, "arrival", { buttons: true, parkingHe: "חניה ברחוב" });
    expect((await xp.getExperience(biz)).arrival).toMatchObject({ parkingHe: "חניה ברחוב", entranceHe: "" });
  });

  it("smart reschedule moves the same appointment only to a free time, within the change policy", async () => {
    const r = await book("0571000004", 9, 9);
    const device = await cp.ensureDevice(r.appointment.customerId);
    const auth = { device, appointmentId: r.appointment.id };
    const other = await book("0571000005", 10, 10);
    const slots = (await ar.rescheduleSlots(auth, "2027-03-10", mon)).slots.map((x: any) => x.label);
    expect(slots).not.toContain("10:00");
    await expect(ar.rescheduleByCustomer(auth, { date: "2027-03-10", start: at(10, 10).getTime() }, mon)).rejects.toThrow("slot_taken");
    // overlapping its own current time is fine (09:00 → 09:30 the same day)
    expect(await ar.rescheduleByCustomer(auth, { date: "2027-03-09", start: at(9, 9, 30).getTime() }, mon)).toMatchObject({ ok: true, time: "09:30" });
    expect(await ar.rescheduleByCustomer({ token: r.token }, { date: "2027-03-10", start: at(10, 11).getTime() }, mon)).toMatchObject({ ok: true, date: "2027-03-10", time: "11:00" });
    const moved = await db.appointment.findUniqueOrThrow({ where: { id: r.appointment.id } });
    expect([moved.status, moved.startsAt.getTime(), moved.serviceId]).toEqual(["CONFIRMED", at(10, 11).getTime(), serviceId]);
    expect(await db.appointment.count({ where: { customerId: r.appointment.customerId } })).toBe(1); // moved, not re-created
    expect(await db.notification.count({ where: { entityId: r.appointment.id, kind: "booking_rescheduled" } })).toBe(2);
    await expect(ar.rescheduleByCustomer(auth, { date: "2027-03-09", start: at(9, 12).getTime() }, at(10, 9))).rejects.toThrow("too_late");
    await db.appointment.update({ where: { id: other.appointment.id }, data: { status: "CANCELLED" } });
  });

  it("smart booking recommends a real free time from the customer's own habits (none for new customers)", async () => {
    const c = await db.customer.create({ data: { businessId: biz, firstName: "קבוע", phone: "0571000099" } });
    expect(await ar.recommendation(biz, c.id, mon)).toBeNull();
    for (const day of [2, 16]) await db.appointment.create({ data: { businessId: biz, customerId: c.id, serviceId, startsAt: new Date(Date.UTC(2027, 1, day, 9, 0)), endsAt: new Date(Date.UTC(2027, 1, day, 9, 30)), status: "COMPLETED", price: 80 } }); // Tuesdays 11:00, 14 days apart
    const s = await ar.recommendation(biz, c.id, mon);
    expect(s).toMatchObject({ serviceId, time: "11:00", sameWeekday: true, gapDays: 14 });
    expect(s.date >= "2027-03-02").toBe(true);
    expect(new Date(s.date + "T12:00:00Z").getUTCDay()).toBe(2);
  });
});
