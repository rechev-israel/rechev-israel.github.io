import { beforeAll, describe, expect, it } from "vitest";
import { categoryOf, priorityOf, excludeCategories, groupByDay, dayBucket, NOTIF_CATEGORIES } from "@/domain/notification-center";

/* eslint-disable @typescript-eslint/no-explicit-any */
describe("notification center classification", () => {
  it("derives category and priority from existing kinds (old rows included)", () => {
    expect(categoryOf("booking_created")).toBe("bookings");
    expect(categoryOf("booking_something_new")).toBe("bookings");
    expect(categoryOf("support")).toBe("community");
    expect(categoryOf("review")).toBe("customers");
    expect(categoryOf("unknown_kind")).toBe("system");
    expect(priorityOf("booking_pending")).toBe("urgent");
    expect(priorityOf("booking_cancelled")).toBe("high");
    expect(priorityOf("system", "warn")).toBe("high");
    expect(priorityOf("ai_insight")).toBe("low");
    expect(priorityOf("booking_created")).toBe("normal");
  });

  it("mute filters", () => {
    expect(excludeCategories([])).toBeNull();
    expect(excludeCategories(["nope"])).toBeNull();
    const f = excludeCategories(["bookings"]) as { notIn: string[] };
    expect(f.notIn).toContain("booking_created");
    const s = excludeCategories(["system"]) as { in: string[] };
    expect(s.in).toContain("booking_created");
    expect(s.in).not.toContain("unknown_kind");
    expect((excludeCategories([...NOTIF_CATEGORIES]) as { in: string[] }).in).toEqual([]);
  });

  it("groups by Israel day", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(dayBucket(new Date("2026-12-10T08:00:00Z"), now)).toBe("today");
    expect(dayBucket(new Date("2026-12-09T08:00:00Z"), now)).toBe("yesterday");
    // 23:30 UTC on the 9th is already the 10th in Israel.
    expect(dayBucket(new Date("2026-12-09T23:30:00Z"), now)).toBe("today");
    const g = groupByDay([{ createdAt: new Date("2026-12-10T09:00:00Z") }, { createdAt: new Date("2026-12-10T07:00:00Z") }, { createdAt: new Date("2026-12-07T07:00:00Z") }], now);
    expect(g.map((x) => [x.key, x.items.length])).toEqual([["today", 2], ["2026-12-07", 1]]);
  });
});

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("notification center inbox (PostgreSQL)", () => {
  let db: any, vis: any;
  let biz = "", user: any;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    vis = await import("@/server/notify/visibility");
    const b = await db.business.create({ data: { name: "Notif", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    user = await db.user.create({ data: { businessId: biz, email: `nc${Date.now()}@nc.local`, name: "Owner", passwordHash: "x", role: "OWNER" } });
    await db.notification.createMany({ data: [
      { businessId: biz, kind: "booking_created", title: "תור חדש" },
      { businessId: biz, kind: "support", title: "פנייה" },
      { businessId: biz, kind: "ai_insight", title: "תובנה", archivedAt: new Date() },
    ] });
  });

  it("archived rows and muted categories leave the inbox but are never deleted", async () => {
    const count = (u: any) => db.notification.count({ where: vis.inboxWhere(u, { readAt: null }) });
    expect(await count(user)).toBe(2);
    expect(await count({ ...user, notifMuted: ["bookings"] })).toBe(1);
    expect(await count({ ...user, notifMuted: ["system", "bookings", "community"] })).toBe(0);
    expect(await db.notification.count({ where: { businessId: biz } })).toBe(3);
  });
});
