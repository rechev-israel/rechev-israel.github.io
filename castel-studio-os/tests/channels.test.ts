import { beforeAll, describe, expect, it } from "vitest";
import { channelBucket, normalizeChannel } from "@/lib/channels";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;
const at = (day: number, h: number, m = 0) => new Date(Date.UTC(2027, 2, day, h - 2, m));

describe("booking channel whitelist", () => {
  it("keeps known channels, drops everything else", () => {
    expect(normalizeChannel(" Instagram ")).toBe("instagram");
    for (const bad of ["<script>", "0501234567", "", null, 5, {}]) expect(normalizeChannel(bad)).toBeNull();
    expect(channelBucket({ source: "manual", channel: "instagram" })).toBe("manual");
    expect(channelBucket({ source: "online", channel: null })).toBe("unknown");
  });
});

d("where customers come from + next appointment (PostgreSQL)", () => {
  let db: any, ob: any, acq: any, ar: any;
  let biz = "", serviceId = "", ownerId = "", otherId = "";
  const mon = at(1, 6);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ob = await import("@/server/services/online-booking");
    acq = await import("@/server/services/acquisition");
    ar = await import("@/server/services/arrival");
    biz = (await db.business.create({ data: { name: "Channels", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } })).id;
    const branchId = (await db.branch.findFirstOrThrow({ where: { businessId: biz } })).id;
    for (const wd of [2, 3]) await db.availabilityRule.create({ data: { branchId, weekday: wd, startTime: "09:00", endTime: "13:00" } });
    ownerId = (await db.user.create({ data: { businessId: biz, email: `o${Date.now()}@ch.local`, name: "Owner", passwordHash: "x", role: "OWNER", acceptsBookings: true } })).id;
    otherId = (await db.user.create({ data: { businessId: biz, email: `p${Date.now()}@ch.local`, name: "Second", passwordHash: "x", role: "BARBER", acceptsBookings: true } })).id;
    serviceId = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 60 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 30, minNoticeMin: 60, maxDaysAhead: 40, maxActivePerPhone: 3, cancelNoticeMin: 180 } });
  });
  const book = (phone: string, day: number, h: number, channel?: string) =>
    ob.createOnlineBooking(biz, { serviceId, staffId: ownerId, date: `2027-03-0${day}`, start: at(day, h).getTime(), name: "לקוח " + phone, phone, channel }, mon);

  it("stores the channel with the booking and reports bookings, new customers and completed revenue", async () => {
    const a = await book("0573100001", 2, 9, "instagram");
    await book("0573100001", 3, 9, "instagram"); // same customer again: not a new customer
    await book("0573100002", 2, 10, "google-ads");
    await book("0573100003", 2, 11, "evil-value");
    const gone = await book("0573100004", 2, 12, "tiktok");
    await db.appointment.update({ where: { id: a.appointment.id }, data: { status: "COMPLETED" } });
    await db.appointment.update({ where: { id: gone.appointment.id }, data: { status: "CANCELLED" } });
    const rows = await acq.channelReport(biz, 30);
    const by = Object.fromEntries(rows.map((r: any) => [r.key, r]));
    expect(by.instagram).toMatchObject({ bookings: 2, newCustomers: 1, completed: 1, revenue: 60 });
    expect(by["google-ads"]).toMatchObject({ bookings: 1, newCustomers: 1, revenue: 0 });
    expect(by.unknown).toMatchObject({ bookings: 1 });
    expect(by.tiktok).toMatchObject({ bookings: 0, newCustomers: 0 });
  });

  it("after ONE visit already suggests about 3 weeks later, with the same barber while he takes bookings", async () => {
    const c = await db.customer.create({ data: { businessId: biz, firstName: "חדש", phone: "0573100009" } });
    await db.appointment.create({ data: { businessId: biz, customerId: c.id, serviceId, staffId: otherId, startsAt: new Date(Date.UTC(2027, 1, 23, 9, 0)), endsAt: new Date(Date.UTC(2027, 1, 23, 9, 30)), status: "COMPLETED", price: 60 } });
    expect(await ar.recommendation(biz, c.id, mon)).toMatchObject({ gapDays: 21, date: "2027-03-16", time: "11:00", staffId: otherId });
    await db.user.update({ where: { id: otherId }, data: { acceptsBookings: false } });
    expect(await ar.recommendation(biz, c.id, mon)).toMatchObject({ date: "2027-03-16", staffId: null });
  });
});
