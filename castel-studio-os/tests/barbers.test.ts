import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

const at = (day: number, h: number, m = 0) => new Date(Date.UTC(2027, 2, day, h - 2, m));

d("per-barber isolation + choosing a barber online (PostgreSQL)", () => {
  let db: any, ob: any, scope: any, team: any, bk: any, rbac: any;
  let biz = "", serviceId = "", ownerId = "", yarinId = "";
  const mon = at(1, 6);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ob = await import("@/server/services/online-booking");
    scope = await import("@/server/auth/scope");
    team = await import("@/server/services/team");
    bk = await import("@/server/services/bookings");
    rbac = await import("@/server/auth/rbac");
    const b = await db.business.create({ data: { name: "Barbers", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    const branchId = (await db.branch.findFirstOrThrow({ where: { businessId: biz } })).id;
    for (const wd of [2, 3]) await db.availabilityRule.create({ data: { branchId, weekday: wd, startTime: "09:00", endTime: "13:00" } });
    ownerId = (await db.user.create({ data: { businessId: biz, email: `o${Date.now()}@bb.local`, name: "Owner", passwordHash: "x", role: "OWNER", acceptsBookings: true } })).id;
    yarinId = (await db.user.create({ data: { businessId: biz, email: `y${Date.now()}@bb.local`, name: "ירין כוהן", passwordHash: "x", role: "BARBER", acceptsBookings: true } })).id;
    serviceId = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 30, minNoticeMin: 60, maxDaysAhead: 30, maxActivePerPhone: 3, cancelNoticeMin: 180 } });
  });
  const book = (phone: string, staffId: string, h: number) =>
    ob.createOnlineBooking(biz, { serviceId, staffId, date: "2027-03-02", start: at(2, h).getTime(), name: "לקוח " + phone, phone }, mon);

  it("slots list which barbers are free at each time; a customer's chosen barber gets the appointment", async () => {
    const { slots } = await ob.getSlots(biz, { serviceId, staffId: "any", date: "2027-03-02" }, mon);
    expect(slots[0].staffIds.sort()).toEqual([ownerId, yarinId].sort());
    const r = await book("0571100001", yarinId, 10);
    expect(r.appointment.staffId).toBe(yarinId);
    // 10:00 is now only free with the owner
    const after = (await ob.getSlots(biz, { serviceId, staffId: "any", date: "2027-03-02" }, mon)).slots.find((s: any) => s.start === at(2, 10).getTime());
    expect(after.staffIds).toEqual([ownerId]);
    const o = await book("0571100002", ownerId, 11);
    expect(o.appointment.staffId).toBe(ownerId);
  });

  it("a barber can reach only his own appointments", async () => {
    const mine = await db.appointment.findFirstOrThrow({ where: { businessId: biz, staffId: yarinId } });
    const owners = await db.appointment.findFirstOrThrow({ where: { businessId: biz, staffId: ownerId } });
    const y = { id: yarinId, businessId: biz, role: "BARBER" };
    await expect(scope.assertAppointmentAccess(y, mine.id)).resolves.toMatchObject({ id: mine.id });
    await expect(scope.assertAppointmentAccess(y, owners.id)).rejects.toBeInstanceOf(rbac.ForbiddenError);
    // the owner can reach both
    await expect(scope.assertAppointmentAccess({ id: ownerId, businessId: biz, role: "OWNER" }, mine.id)).resolves.toBeTruthy();
    expect(scope.staffScope({ id: yarinId, role: "BARBER" })).toEqual({ staffId: yarinId });
    expect(scope.staffScope({ id: ownerId, role: "OWNER" })).toEqual({});
  });

  it("stats and customer lists are per barber", async () => {
    await db.appointment.updateMany({ where: { businessId: biz }, data: { status: "COMPLETED" } });
    const now = new Date();
    await db.appointment.updateMany({ where: { businessId: biz }, data: { startsAt: new Date(now.getTime() - 86400_000), endsAt: new Date(now.getTime() - 86400_000 + 1800_000) } });
    const ys = await team.barberStats(biz, yarinId);
    const os = await team.barberStats(biz, ownerId);
    expect(ys).toMatchObject({ completed: 1, unique: 1 });
    expect(os).toMatchObject({ completed: 1, unique: 1 });
    const yc = await team.barberCustomers(biz, yarinId);
    expect(yc.map((c: any) => c.phone)).toEqual(["+972571100001"]);
    expect((await bk.bookingAnalytics(biz, 30)).completed).toBe(2);
    expect((await bk.bookingAnalytics(biz, 30, yarinId)).completed).toBe(1);
  });

  it("RBAC: a barber sees the shop's customers (read-only) but has no finance / tasks-edit; has his calendar and numbers", () => {
    for (const p of ["crm.edit", "finance.view", "tasks.edit", "comms.draft"]) expect(rbac.can("BARBER", p)).toBe(false);
    for (const p of ["crm.view", "bookings.view", "bookings.edit", "team.view"]) expect(rbac.can("BARBER", p)).toBe(true);
  });

  it("staff photo: only real images within the size limit", () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect(team.parseStaffPhoto("data:image/jpeg;base64," + jpg.toString("base64")).mime).toBe("image/jpeg");
    expect(() => team.parseStaffPhoto("data:image/png;base64," + jpg.toString("base64"))).toThrow();
    expect(() => team.parseStaffPhoto("data:image/svg+xml;base64,PHN2Zz4=")).toThrow();
    expect(() => team.parseStaffPhoto("data:image/jpeg;base64," + Buffer.concat([jpg, Buffer.alloc(700_000)]).toString("base64"))).toThrow("too_big");
  });
});
