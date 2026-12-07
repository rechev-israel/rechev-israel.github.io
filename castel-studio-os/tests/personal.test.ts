import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;
const PNG = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString("base64");

d("personal experience: hair profile, goals, rating, journey, WRAPPED, next haircut, consultation (PostgreSQL)", () => {
  let db: any, ps: any;
  let biz = "", cut = "", beard = "", owner = "", c: any, other: any;
  const visit = (cust: any, iso: string, svc = cut, status = "COMPLETED") =>
    db.appointment.create({ data: { businessId: biz, customerId: cust.id, serviceId: svc, staffId: owner, startsAt: new Date(iso), endsAt: new Date(new Date(iso).getTime() + 30 * 60_000), status, source: "ONLINE" } });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ps = await import("@/server/services/personal");
    const b = await db.business.create({ data: { name: "Personal", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } });
    biz = b.id;
    owner = (await db.user.create({ data: { businessId: biz, email: `ps${Date.now()}@ps.local`, name: "Barber", passwordHash: "x", role: "OWNER", acceptsBookings: true } })).id;
    cut = (await db.service.create({ data: { businessId: biz, nameHe: "תספורת", nameEn: "Cut", durationMin: 30, price: 80 } })).id;
    beard = (await db.service.create({ data: { businessId: biz, nameHe: "זקן", nameEn: "Beard", durationMin: 15, price: 40 } })).id;
    c = await db.customer.create({ data: { businessId: biz, firstName: "פרסונל", phone: "+972582000001" } });
    other = await db.customer.create({ data: { businessId: biz, firstName: "אחר", phone: "+972582000002" } });
  });

  it("hair profile keeps only known values, can be cleared, and preferred styles de-duplicate", async () => {
    const h = await ps.saveHair(c, { type: "wavy", texture: "bogus", length: "short", styles: ["Mid Fade", "Mid Fade", ""], products: "  קליי  מט ", styling: "x".repeat(400) });
    expect(h).toMatchObject({ type: "wavy", texture: null, length: "short", styles: ["Mid Fade"], products: "קליי מט" });
    expect(h.styling.length).toBe(200);
    expect((await ps.addPreferredStyle(c, "Buzz Cut")).styles).toEqual(["Buzz Cut", "Mid Fade"]);
    expect((await ps.addPreferredStyle(c, "Mid Fade")).styles).toEqual(["Buzz Cut", "Mid Fade"]);
    await ps.saveHair(c, {});
    expect((await db.haircutProfile.findUnique({ where: { customerId: c.id } })).hair).toBeNull();
    await ps.saveHair(c, { type: "curly" });
  });

  it("goals: add, progress, done, delete — only for the owner of the profile", async () => {
    await expect(ps.goalAction(c, "add", { kind: "magic" })).rejects.toThrow("invalid");
    let g = await ps.goalAction(c, "add", { kind: "grow", note: "להאריך את הקדמה" });
    const id = g[0].id;
    g = await ps.goalAction(c, "progress", { id, note: "חודש ראשון" });
    expect(g[0].progress[0].note).toBe("חודש ראשון");
    g = await ps.goalAction(c, "done", { id });
    expect(g[0].done).toBe(true);
    await expect(ps.goalAction(other, "delete", { id })).rejects.toThrow("not_found");
    expect((await ps.goalAction(c, "add", { kind: "keep" })).length).toBe(2);
    expect((await ps.goalAction(c, "delete", { id })).length).toBe(1);
  });

  it("private rating only on the customer's own completed visit; photo metadata only links own appointments", async () => {
    const done = await visit(c, "2026-01-05T08:00:00Z");
    const future = await visit(c, "2030-01-05T08:00:00Z", cut, "CONFIRMED");
    await expect(ps.rateHaircut(c, future.id, { overall: 5 })).rejects.toThrow("not_found");
    await expect(ps.rateHaircut(other, done.id, { overall: 5 })).rejects.toThrow("not_found");
    await expect(ps.rateHaircut(c, done.id, { overall: 9 })).rejects.toThrow("invalid");
    await ps.rateHaircut(c, done.id, { overall: 5, style: 4, note: "מעולה", next: "קצת יותר קצר" });
    const a = await db.appointment.findUnique({ where: { id: done.id } });
    expect([a.ratingOverall, a.ratingStyle, a.ratingNext]).toEqual([5, 4, "קצת יותר קצר"]);
    expect(await db.review.count({ where: { appointmentId: done.id } })).toBe(0); // never published as a review
    const p = await db.customerPhoto.create({ data: { businessId: biz, customerId: c.id, mime: "image/png", data: Buffer.from([1]), bytes: 1 } });
    await ps.setPhotoMeta(c, p.id, { kind: "after", styleName: "Mid Fade", appointmentId: done.id });
    const otherVisit = await visit(other, "2026-01-06T08:00:00Z");
    await expect(ps.setPhotoMeta(c, p.id, { appointmentId: otherVisit.id })).rejects.toThrow("not_found");
    await expect(ps.setPhotoMeta(other, p.id, { kind: "wish" })).rejects.toThrow("not_found");
    await db.appointment.update({ where: { id: future.id }, data: { status: "CANCELLED" } });
  });

  it("journey + WRAPPED use real visits only; next haircut follows the customer's own rhythm", async () => {
    await visit(c, "2026-01-26T08:00:00Z", beard);
    await visit(c, "2026-02-16T08:00:00Z");
    await visit(c, "2025-06-01T08:00:00Z");
    await visit(c, "2026-03-01T08:00:00Z", cut, "CANCELLED");
    const j = await ps.journey(c);
    expect(j.visits.map((v: any) => v.date)).toEqual(["2025-06-01", "2026-01-05", "2026-01-26", "2026-02-16"]);
    expect(j.visits[1]).toMatchObject({ rating: 5, photos: [{ kind: "after", styleName: "Mid Fade" }] });
    const w = await ps.wrapped(c, "2026", new Date("2026-12-01T10:00:00Z"));
    expect(w).toMatchObject({ period: "2026", visits: 3, topService: { he: "תספורת", count: 2 }, avgGapDays: 21, firstVisit: "2025-06-01", avgRating: 5, years: [2025, 2026] });
    expect((await ps.wrapped(c, "all", new Date("2026-12-01T10:00:00Z"))).visits).toBe(4);
    expect((await ps.wrapped(other, "2026", new Date("2026-12-01T10:00:00Z"))).topService).toMatchObject({ count: 1 });
    // next haircut: last 16 Feb, own gap (the 7-month gap is ignored as an outlier) = 21 days → due 9 Mar
    const n = ps.nextCutFrom([new Date("2025-06-01T08:00:00Z"), new Date("2026-01-05T08:00:00Z"), new Date("2026-01-26T08:00:00Z"), new Date("2026-02-16T08:00:00Z")], { enabled: false, weeks: null }, false, new Date("2026-03-10T10:00:00Z"));
    expect(n).toMatchObject({ lastDate: "2026-02-16", gapDays: 21, basis: "history", dueDate: "2026-03-09", due: true, weeksSince: 3 });
    expect(ps.nextCutFrom([new Date("2026-02-16T08:00:00Z")], { enabled: true, weeks: 6 }, false, new Date("2026-03-10T10:00:00Z"))).toMatchObject({ basis: "reminder", due: false });
    expect(ps.nextCutFrom([new Date("2026-02-16T08:00:00Z")], { enabled: true, weeks: null }, true)).toBeNull(); // already booked → no nudge
    expect(ps.nextCutFrom([], { enabled: true, weeks: null }, false)).toBeNull(); // no history → nothing invented
    expect(ps.parseReminder({ enabled: true, weeks: 40 })).toEqual({ enabled: true, weeks: null });
  });

  it("achievements and member code come from real records; the code is not the device key", async () => {
    const a = await ps.achievements(c, 4);
    const on = a.filter((x: any) => x.earned).map((x: any) => x.id);
    expect(on).toEqual(["first", "profile"]); // the finished goal was deleted above → no "goal" badge
    expect(ps.memberCode(c.id)).toMatch(/^ILC-[0-9A-F]{8}$/);
    expect(ps.memberCode(c.id)).toBe(ps.memberCode(c.id));
    expect(ps.memberCode(c.id)).not.toBe(ps.memberCode(other.id));
  });

  it("consultation: validated, limited to 3 open, photos stay private to the shop, only the shop answers", async () => {
    await expect(ps.createConsultation(c, { question: "?" })).rejects.toThrow("question");
    const r = await ps.createConsultation(c, { question: "איזה פייד יתאים לי לחתונה?", preferredStyle: "Low Taper", inspoPhoto: PNG });
    const row = await db.consultationRequest.findUnique({ where: { id: r.id } });
    expect(row.status).toBe("OPEN");
    const photo = await db.customerPhoto.findUnique({ where: { id: row.inspoPhotoId } });
    expect([photo.kind, photo.sharedWithBarber]).toEqual(["consult", true]);
    expect(await db.notification.count({ where: { businessId: biz, kind: "consultation" } })).toBe(1);
    await ps.createConsultation(c, { question: "שאלה שנייה כאן" });
    await ps.createConsultation(c, { question: "שאלה שלישית כאן" });
    await expect(ps.createConsultation(c, { question: "שאלה רביעית כאן" })).rejects.toThrow("limit");
    await expect(ps.answerConsultation("other-biz", owner, r.id, "תשובה")).rejects.toThrow("not_found");
    await ps.answerConsultation(biz, owner, r.id, "לואו טייפר יתאים מצוין");
    const list = await ps.consultationsFor(c);
    expect(list.find((x: any) => x.id === r.id)).toMatchObject({ status: "ANSWERED", answer: "לואו טייפר יתאים מצוין", hasInspo: true });
    await expect(ps.closeConsultationByCustomer(other, r.id)).rejects.toThrow("not_found");
    await ps.closeConsultationByCustomer(c, r.id);
    expect((await db.consultationRequest.findUnique({ where: { id: r.id } })).status).toBe("CLOSED");
  });

  it("glance exposes only first name, next appointment and the next-haircut hint", async () => {
    const g = await ps.glance(c, new Date("2026-12-01T10:00:00Z"));
    expect(Object.keys(g).sort()).toEqual(["firstName", "next", "nextCut", "visits"]);
    expect(g).toMatchObject({ firstName: "פרסונל", next: null, visits: 4 });
    expect(JSON.stringify(g)).not.toContain("+97258");
  });
});
