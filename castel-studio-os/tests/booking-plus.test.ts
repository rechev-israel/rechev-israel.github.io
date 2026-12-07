import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

// March 2027, Israel = UTC+2. Shop hours: Tue + Wed 09:00–13:00, one barber.
const at = (day: number, h: number, m = 0) => new Date(Date.UTC(2027, 2, day, h - 2, m));
const key = (day: number) => `2027-03-${String(day).padStart(2, "0")}`;

d("smart booking extras: for someone, VIP early access, favourites, earlier, duo, transfer (PostgreSQL)", () => {
  let db: any, ob: any, xp: any, bp: any, ar: any, cp: any;
  let biz = "", cut = "", beard = "", owner: any;
  const mon = at(1, 6);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ob = await import("@/server/services/online-booking");
    xp = await import("@/server/services/experience");
    bp = await import("@/server/services/booking-plus");
    ar = await import("@/server/services/arrival");
    cp = await import("@/server/services/customer-portal");
    const b = await db.business.create({ data: { name: "Plus", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    const branch = await db.branch.findFirstOrThrow({ where: { businessId: biz } });
    for (const wd of [2, 3]) await db.availabilityRule.create({ data: { branchId: branch.id, weekday: wd, startTime: "09:00", endTime: "13:00" } });
    const u = await db.user.create({ data: { businessId: biz, email: `p${Date.now()}@bp.local`, name: "Barber", passwordHash: "x", role: "OWNER", acceptsBookings: true } });
    owner = { id: u.id, businessId: biz, role: "OWNER" };
    cut = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    beard = (await db.service.create({ data: { businessId: biz, nameHe: "זקן", nameEn: "Beard", durationMin: 15, price: 40 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 15, minNoticeMin: 60, maxDaysAhead: 10, maxActivePerPhone: 2, cancelNoticeMin: 180 } });
  });
  const book = (o: Record<string, unknown>) => ob.createOnlineBooking(biz, { serviceId: cut, staffId: "any", name: "מזמין", phone: "0581000001", ...o }, mon);

  it("book for someone: the appointment belongs to the other person, the booker is recorded, and no device key opens their account", async () => {
    const r = await book({ date: key(2), start: at(2, 9).getTime(), forName: "אבא של מזמין", forPhone: "0581000002", marketingConsent: true });
    const a = await db.appointment.findUniqueOrThrow({ where: { id: r.appointment.id }, include: { customer: true } });
    expect(a.customer.phone).toBe("+972581000002");
    expect([a.bookedByName, a.bookedByPhone]).toEqual(["מזמין", "+972581000001"]);
    expect(a.customer.marketingConsentWhatsapp).not.toBe("OPTED_IN"); // the booker's consent is not theirs
    expect(r.deviceToken).toBeNull();
    expect(await db.customer.count({ where: { businessId: biz, phone: "+972581000001" } })).toBe(0); // booker's own account untouched
    await expect(book({ date: key(2), start: at(2, 10).getTime(), forName: "x", forPhone: "0581000003" })).rejects.toThrow();
  });

  it("VIP early access: only an active VIP on their own device can book beyond the window", async () => {
    const c = await db.customer.create({ data: { businessId: biz, firstName: "וי", phone: "+972581000010" } });
    const dev = await cp.ensureDevice(c.id);
    expect(await bp.vipExtraDays(biz, dev)).toBe(0);
    await xp.saveExperience(biz, "vip", { enabled: true, earlyAccessDays: 7 });
    expect(await bp.vipExtraDays(biz, dev)).toBe(0); // not a member
    await db.vipMembership.create({ data: { businessId: biz, customerId: c.id, status: "ACTIVE" } });
    expect(await bp.vipExtraDays(biz, dev)).toBe(7);
    // Tue 16 March is 15 days out → public can't, VIP can
    await expect(ob.getSlots(biz, { serviceId: cut, staffId: "any", date: key(16) }, mon)).rejects.toThrow("date");
    expect((await ob.getSlots(biz, { serviceId: cut, staffId: "any", date: "2027-03-09" }, mon)).slots.length).toBeGreaterThan(0);
    await expect(book({ date: key(16), start: at(16, 9).getTime(), phone: "0581000011" })).rejects.toThrow("date");
    await xp.saveExperience(biz, "vip", { enabled: true, earlyAccessDays: 15 });
    const r = await ob.createOnlineBooking(biz, { serviceId: cut, staffId: "any", date: key(16), start: at(16, 9).getTime(), name: "וי", phone: "0581000010", deviceToken: dev }, mon);
    expect(r.appointment.startsAt.getTime()).toBe(at(16, 9).getTime());
    await db.appointment.update({ where: { id: r.appointment.id }, data: { status: "CANCELLED" } });
  });

  it("favourites keep only real services / barbers", async () => {
    const c = await db.customer.create({ data: { businessId: biz, firstName: "פייב", phone: "+972581000020" } });
    const f = await bp.saveFavorites(c, { serviceId: "nope", staffId: "ghost", days: [2, 2, 9, 3], fromMin: 600, toMin: 660 });
    expect(f).toEqual({ serviceId: null, staffId: null, days: [2, 3], fromMin: 600, toMin: 660 });
    expect((await bp.saveFavorites(c, { serviceId: beard, fromMin: 700, toMin: 600 }))).toMatchObject({ serviceId: beard, fromMin: null, toMin: null });
    expect((await bp.saveFavorites(c, { fromMin: 960 }))).toMatchObject({ fromMin: 960, toMin: null });
  });

  it("earlier appointment: notified only for earlier times; original stays until the customer moves it", async () => {
    // Wed 3 March 12:00 booked; everything earlier that week is taken except one time that opens later
    const r = await book({ date: key(3), start: at(3, 12).getTime(), phone: "0581000030", name: "ממהר" });
    const c = { id: r.appointment.customerId, businessId: biz };
    await expect(bp.requestEarlier(c, { appointmentId: r.appointment.id, dates: [key(9)] }, mon)).rejects.toThrow("invalid"); // after the appointment
    await bp.requestEarlier(c, { appointmentId: r.appointment.id, dates: [key(3)], fromMin: 9 * 60, toMin: 11 * 60 }, mon);
    const e = await db.waitlistEntry.findFirstOrThrow({ where: { appointmentId: r.appointment.id } });
    const match = await xp.findWaitlistMatch(biz, { ...e, before: at(3, 12).getTime() }, mon);
    expect(match).toMatchObject({ date: key(3), label: "09:00" });
    await xp.waitlistTick(biz, mon);
    expect((await db.waitlistEntry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("NOTIFIED");
    expect((await db.appointment.findUniqueOrThrow({ where: { id: r.appointment.id } })).startsAt.getTime()).toBe(at(3, 12).getTime()); // untouched
    const dev = await cp.ensureDevice(c.id);
    await ar.rescheduleByCustomer({ device: dev, appointmentId: r.appointment.id }, { date: key(3), start: at(3, 9).getTime() }, mon);
    expect((await db.waitlistEntry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("BOOKED");
  });

  it("duo booking: one barber, back to back, both or neither", async () => {
    const s = await bp.duoSlots(biz, { a: cut, b: beard, date: key(10) }, mon);
    expect(s.slots[0]).toMatchObject({ label: "09:00", second: "09:30" });
    expect(s.slots.at(-1).label).toBe("12:15"); // 12:15 + 45 min = 13:00
    await expect(bp.createDuoBooking(biz, { date: key(10), start: at(10, 9).getTime(), a: { serviceId: cut, name: "דני", phone: "0581000040" }, b: { serviceId: beard, name: "רון", phone: "0581000040" } }, mon)).rejects.toThrow("same_phone");
    const r = await bp.createDuoBooking(biz, { date: key(10), start: at(10, 9).getTime(), a: { serviceId: cut, name: "דני", phone: "0581000040" }, b: { serviceId: beard, name: "רון", phone: "0581000041" } }, mon);
    expect(r).toMatchObject({ total: 120, a: { time: "09:00" }, b: { time: "09:30" } });
    const pair = await db.appointment.findMany({ where: { businessId: biz, startsAt: { gte: at(10, 9), lt: at(10, 10) } }, orderBy: { startsAt: "asc" } });
    expect(pair.length).toBe(2);
    expect(pair[0].duoId).toBe(pair[1].duoId);
    expect(pair[0].staffId).toBe(pair[1].staffId);
    expect(pair[1].startsAt.getTime()).toBe(pair[0].endsAt.getTime());
    // overlapping second half → nothing at all is created
    const before = await db.appointment.count({ where: { businessId: biz } });
    await expect(bp.createDuoBooking(biz, { date: key(10), start: at(10, 9).getTime(), a: { serviceId: cut, name: "אלי", phone: "0581000042" }, b: { serviceId: beard, name: "בני", phone: "0581000043" } }, mon)).rejects.toThrow("slot_taken");
    expect(await db.appointment.count({ where: { businessId: biz } })).toBe(before);
  });

  it("transfer: request keeps the appointment; approve moves it to the new person and kills the old link; reject changes nothing", async () => {
    const r = await book({ date: key(9), start: at(9, 11).getTime(), phone: "0581000050", name: "מעביר" });
    await expect(bp.requestTransfer({ token: r.token }, { name: "חבר", phone: "0581000050" }, mon)).rejects.toThrow("same_phone");
    await bp.requestTransfer({ token: r.token }, { name: "חבר טוב", phone: "0581000051" }, mon);
    await expect(bp.requestTransfer({ token: r.token }, { name: "עוד", phone: "0581000052" }, mon)).rejects.toThrow("pending");
    const t = await db.appointmentTransfer.findFirstOrThrow({ where: { appointmentId: r.appointment.id } });
    expect((await db.appointment.findUniqueOrThrow({ where: { id: r.appointment.id } })).customerId).toBe(r.appointment.customerId);
    expect(await db.notification.count({ where: { entityId: t.id, kind: "transfer_request" } })).toBe(1);
    await expect(bp.decideTransfer({ ...owner, role: "STAFF" }, t.id, true)).rejects.toThrow("forbidden");
    await bp.decideTransfer(owner, t.id, true);
    const a = await db.appointment.findUniqueOrThrow({ where: { id: r.appointment.id }, include: { customer: true } });
    expect([a.customer.phone, a.customer.firstName, a.manageTokenHash, a.status]).toEqual(["+972581000051", "חבר", null, "CONFIRMED"]);
    expect(await ob.findByToken(r.token)).toBeNull();
    const r2 = await book({ date: key(9), start: at(9, 12).getTime(), phone: "0581000053", name: "שני" });
    await bp.requestTransfer({ token: r2.token }, { name: "מישהו", phone: "0581000054" }, mon);
    const t2 = await db.appointmentTransfer.findFirstOrThrow({ where: { appointmentId: r2.appointment.id } });
    await bp.decideTransfer(owner, t2.id, false);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: r2.appointment.id } })).customerId).toBe(r2.appointment.customerId);
    await expect(bp.decideTransfer(owner, t2.id, true)).rejects.toThrow("not_pending");
  });
});
