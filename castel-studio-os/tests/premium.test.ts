import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MIRROR_STYLES, liveOn, mirrorPrompt, parseSiteContent, safeHref } from "@/domain/site-content";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;
const JPG = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString("base64");
const KEY = "k".repeat(40), KEY2 = "z".repeat(40);

describe("website content", () => {
  it("is off by default and drops unsafe links", () => {
    const c = parseSiteContent(null);
    expect([c.banner.on, c.academy.showSeats, c.mirror.enabled]).toEqual([false, false, false]);
    for (const bad of ["javascript:alert(1)", "http://x.com", "//evil.com", 'https://a"b', 5]) expect(safeHref(bad)).toBe("");
    expect(safeHref("https://ilcutzz.com/a")).toBe("https://ilcutzz.com/a"); expect(safeHref("/book/")).toBe("/book/");
    expect(liveOn({ from: "2027-01-02", until: "2027-01-03" }, "2027-01-04")).toBe(false);
  });
  it("has all 12 mirror styles and an identity-preserving prompt", () => {
    expect(Object.keys(MIRROR_STYLES)).toHaveLength(12);
    expect(mirrorPrompt("low-fade")).toMatch(/identity exactly the same/);
  });
});

d("premium platform (PostgreSQL)", () => {
  let db: any, site: any, mirror: any, learn: any, ob: any, rep: any, prefs: any, msgs: any;
  let biz = "", other = "", svc = "", staff = "", course = "";
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    site = await import("@/server/services/site"); mirror = await import("@/server/services/mirror"); learn = await import("@/server/services/learning");
    ob = await import("@/server/services/online-booking"); rep = await import("@/server/services/business-report"); prefs = await import("@/server/services/message-prefs"); msgs = await import("@/server/comms/messages");
    biz = (await db.business.create({ data: { name: "Premium", category: "x", city: "Ashkelon", branches: { create: { name: "main" } } } })).id;
    other = (await db.business.create({ data: { name: "Other", category: "x", city: "X" } })).id;
    const branchId = (await db.branch.findFirstOrThrow({ where: { businessId: biz } })).id;
    await db.availabilityRule.create({ data: { branchId, weekday: 2, startTime: "09:00", endTime: "13:00" } });
    staff = (await db.user.create({ data: { businessId: biz, email: `pr${Date.now()}@x.local`, name: "Owner", passwordHash: "x", role: "OWNER", acceptsBookings: true } })).id;
    svc = (await db.service.create({ data: { businessId: biz, nameHe: "תיספורת גבר", nameEn: "תיספורת גבר", durationMin: 30, price: 60 } })).id;
    await db.bookingSettings.create({ data: { businessId: biz, enabled: true, autoConfirm: true, slotStepMin: 30, minNoticeMin: 60, maxDaysAhead: 40, maxActivePerPhone: 3, cancelNoticeMin: 180 } });
    course = (await db.course.create({ data: { businessId: biz, code: "G", nameHe: "קורס", nameEn: "Course", format: "GROUP", lessonCount: 6, lessonsPerWeek: 2, lessonDurations: [120, 120, 120, 120, 120, 180], price: 5500, maxStudents: 5 } })).id;
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.OPENAI_API_KEY; });

  it("suggests spelling without touching price or duration", () => {
    expect(site.suggestServiceName({ nameHe: "תיספורת גבר", nameEn: "תיספורת גבר" })).toEqual({ nameHe: "תספורת גבר", nameEn: "Men's haircut" });
    expect(site.suggestServiceName({ nameHe: "תספורת", nameEn: "Cut" })).toBeNull();
  });

  it("gallery: price comes from the service, hidden looks and media stay private, other businesses can't be used", async () => {
    const foreign = (await db.service.create({ data: { businessId: other, nameHe: "זר", nameEn: "F", durationMin: 10, price: 1 } })).id;
    await expect(site.saveLook(biz, { nameHe: "פייד", serviceId: foreign })).rejects.toThrow("service");
    await expect(site.saveLook(biz, { nameHe: "פייד", active: true })).rejects.toThrow("no_image");
    const l = await site.saveLook(biz, { nameHe: "פייד", serviceId: svc, addImage: JPG });
    const mid = l.images[0].slice(6);
    expect((await site.publicSite(biz)).looks).toHaveLength(0);
    expect(await site.publicSiteMedia(biz, mid)).toBeNull();
    await site.saveLook(biz, { id: l.id, active: true });
    const pub = (await site.publicSite(biz)).looks[0];
    expect(pub.service).toMatchObject({ price: 60, durationMin: 30 });
    expect(await site.publicSiteMedia(biz, mid)).not.toBeNull();
    expect(await site.importExistingLooks(biz)).toBe(6); expect(await site.importExistingLooks(biz)).toBe(0);
  });

  it("books with the chosen look and ignores an invalid one", async () => {
    const look = await db.galleryLook.findFirstOrThrow({ where: { businessId: biz, nameHe: "פייד" } });
    const now = new Date(Date.UTC(2027, 2, 1, 4)), at = (h: number) => new Date(Date.UTC(2027, 2, 2, h - 2));
    const mk = (h: number, phone: string, lookId: string) => ob.createOnlineBooking(biz, { serviceId: svc, staffId: staff, date: "2027-03-02", start: at(h).getTime(), name: "בדיקה", phone, lookId }, now);
    const a = (await mk(9, "0573200001", look.id)).appointment;
    const row = await db.appointment.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.lookId).toBe(look.id); expect(row.notes).toContain("מהגלריה: פייד");
    const b = (await mk(10, "0573200002", "doesnotexist1")).appointment;
    expect((await db.appointment.findUniqueOrThrow({ where: { id: b.id } })).lookId).toBeNull();
  });

  it("weekly opening hours come from the shop's own rules", async () => {
    const { weeklyHours } = await import("@/server/services/arrival");
    const branch = await db.branch.findFirstOrThrow({ where: { businessId: biz } });
    await db.availabilityRule.createMany({ data: [{ branchId: branch.id, weekday: 4, startTime: "12:00", endTime: "20:00" }, { branchId: branch.id, weekday: 4, startTime: "09:30", endTime: "13:00" }, { branchId: branch.id, weekday: 4, startTime: "20:00", endTime: "23:00", kind: "premium" }, { branchId: branch.id, weekday: 4, staffId: staff, startTime: "06:00", endTime: "07:00" }] });
    const h = await weeklyHours(biz);
    expect(h[4].windows).toEqual(["09:30-20:00"]); expect(h[2].windows).toEqual(["09:00-13:00"]); expect(h[6].windows).toEqual([]);
  });

  it("favourites and message preferences belong to the customer", async () => {
    const c = await db.customer.findFirstOrThrow({ where: { businessId: biz } }), look = await db.galleryLook.findFirstOrThrow({ where: { businessId: biz } });
    expect(await site.setFavorites(c, [look.id, look.id, "nope-nope", 7])).toEqual([look.id]);
    expect(await site.removeFavorite(c, look.id)).toEqual([]);
    const p = await prefs.saveMessagePrefs(c, { prefs: { reminders: false }, marketing: true });
    expect(p).toMatchObject({ prefs: { reminders: false, birthday: true }, marketing: true });
    expect(msgs.topicDeclined({ reminders: false }, "appointment_reminder")).toBe(true);
    expect(msgs.topicDeclined({ reminders: false }, "booking_confirmation")).toBe(false);
    expect((await prefs.saveMessagePrefs(c, { marketing: false })).marketing).toBe(false);
  });

  it("AI Mirror: unavailable without a key, never simulated", async () => {
    await site.saveSiteContent(biz, "mirror", { enabled: true, perVisitor: 1, daily: 2, monthly: 2, costAgorot: 20, keepHours: 24 });
    await expect(mirror.startMirror(biz, { key: KEY, style: "low-fade", image: JPG, consent: true, adult: true })).rejects.toThrow("unavailable");
    expect((await site.publicSite(biz)).mirror.on).toBe(false);
  });

  it("AI Mirror: consent, limits, private result, delete, failures not counted", async () => {
    process.env.OPENAI_API_KEY = "test";
    const calls: any[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, o: any) => { calls.push([u, o]); return Response.json({ data: [{ b64_json: JPG.split(",")[1] }] }); }));
    const go = (x: any) => mirror.startMirror(biz, { key: KEY, style: "low-fade", image: JPG, consent: true, adult: true, ...x });
    await expect(go({ consent: false })).rejects.toThrow("consent"); await expect(go({ adult: undefined })).rejects.toThrow("consent");
    await expect(go({ style: "constructor" })).rejects.toThrow("style"); await expect(go({ image: "data:image/png;base64,AAAA" })).rejects.toThrow("bad_image");
    const j = await go({}); await j.run();
    expect(calls[0][0]).toBe("https://api.openai.com/v1/images/edits"); expect(calls[0][1].body.get("image[]")).toBeInstanceOf(Blob);
    expect((await mirror.mirrorStatus(biz, { key: KEY, id: j.id })).image).toMatch(/^data:image\/jpeg/);
    await expect(mirror.mirrorStatus(biz, { key: KEY2, id: j.id })).rejects.toThrow("not_found");
    await expect(go({})).rejects.toThrow("visitor_limit");
    await mirror.deleteMirror(biz, { key: KEY });
    const row = await db.mirrorJob.findUniqueOrThrow({ where: { id: j.id } }); expect([row.status, row.data]).toEqual(["deleted", null]);
    await expect(go({})).rejects.toThrow("visitor_limit"); // deleting does not reset the limit
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "nope" } }, { status: 400 })));
    const f = await go({ key: KEY2 }); await f.run();
    expect((await mirror.mirrorStatus(biz, { key: KEY2, id: f.id })).status).toBe("failed");
    const k = await go({ key: KEY2 }); expect(k.id).toBeTruthy(); // the failed one did not count
    await expect(go({ key: "y".repeat(40) })).rejects.toThrow("shop_limit");
  });

  it("academy: only enrolled students, own work, publish needs consent, seats are real", async () => {
    await learn.seedModules(biz, course);
    const mods = await db.courseModule.findMany({ where: { courseId: course }, orderBy: { number: "asc" } });
    expect(mods).toHaveLength(6); expect(mods.every((m: any) => !m.published)).toBe(true);
    const cohort = await db.cohort.create({ data: { courseId: course, name: "A", startDate: new Date(Date.now() + 9 * 864e5), status: "OPEN" } });
    const mk = (n: string) => db.student.create({ data: { businessId: biz, firstName: n, status: "ENROLLED" } });
    const s1 = await mk("א"), s2 = await mk("ב");
    const e1 = await db.enrollment.create({ data: { cohortId: cohort.id, studentId: s1.id, agreedPrice: 5500 } });
    await expect(learn.setModuleDone(s1, e1.id, mods[0].id, true)).rejects.toThrow("not_found"); // draft lesson
    await learn.saveModule(biz, mods[0].id, { titleHe: "שיעור", titleEn: "", body: "", videoUrl: "https://youtu.be/abcdefghijk", homework: "", published: true });
    await learn.setModuleDone(s1, e1.id, mods[0].id, true);
    await expect(learn.submitHomework(s2, { enrollmentId: e1.id, text: "x" })).rejects.toThrow("not_found");
    await expect(learn.submitHomework(s1, { enrollmentId: e1.id, linkUrl: "javascript:1" })).rejects.toThrow("link");
    const h = await learn.submitHomework(s1, { enrollmentId: e1.id, text: "עבודה", media: [JPG] });
    expect(await learn.studentMedia(h.mediaIds[0], { studentId: s2.id })).toBeNull(); expect(await learn.studentMedia(h.mediaIds[0], {})).toBeNull();
    const review = (p: boolean) => learn.reviewSubmission({ id: staff, businessId: biz }, h.id, { status: "APPROVED", feedback: "יפה", portfolio: true, published: p });
    await expect(review(true)).rejects.toThrow("no_consent");
    await learn.setPublicConsent(s1, h.id, true); await review(true);
    expect(await site.publicWork(biz, h.mediaIds[0])).not.toBeNull();
    await learn.setPublicConsent(s1, h.id, false);
    expect(await site.publicWork(biz, h.mediaIds[0])).toBeNull();
    await expect(learn.saveTestimonial(s1, { displayName: "אבי", text: "קורס מעולה מאוד", consent: false })).rejects.toThrow("consent");
    const t = await learn.saveTestimonial(s1, { displayName: "אבי", text: "קורס מעולה מאוד", consent: true });
    expect((await site.publicSite(biz)).academy.testimonials).toHaveLength(0);
    await learn.publishTestimonial(biz, t.id, true);
    expect((await site.publicSite(biz)).academy.next).toBeNull();
    await site.saveSiteContent(biz, "academy", { showNext: true, showSeats: true });
    const a = (await site.publicSite(biz)).academy; expect(a.testimonials).toHaveLength(1); expect(a.next.seatsLeft).toBe(4);
  });

  it("business report separates collected from expected", async () => {
    const [a] = await db.appointment.findMany({ where: { businessId: biz }, orderBy: { startsAt: "asc" } });
    await db.appointment.update({ where: { id: a.id }, data: { status: "COMPLETED" } });
    await db.transaction.create({ data: { businessId: biz, type: "INCOME", kind: "ACTUAL", category: "services", amount: 60, occurredAt: a.startsAt } });
    await db.transaction.create({ data: { businessId: biz, type: "INCOME", kind: "ESTIMATE", category: "services", amount: 999, occurredAt: a.startsAt } });
    const r = await rep.businessReport(biz, { from: "2027-03-01", to: "2027-03-31" }, new Date(Date.UTC(2027, 2, 2, 7, 45)));
    expect(r.collected).toBe(60); expect(r.expected).toEqual({ count: 1, value: 60 });
    expect(r).toMatchObject({ completed: 1, avgTicket: 60, perHour: 120, newCustomers: 1, returningCustomers: 0 });
    expect(r.looks).toEqual([{ he: "פייד", en: "פייד", count: 1 }]);
    expect(rep.parseRange({ from: "2027-05-01", to: "2027-01-01" }).preset).toBe("month");
  });
});
