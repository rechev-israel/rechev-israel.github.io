import { beforeAll, describe, expect, it } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;
const PNG = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString("base64");
const TXT = "data:image/png;base64," + Buffer.from("hello world, not an image").toString("base64");

d("community + support (PostgreSQL)", () => {
  let db: any, cm: any, sp: any;
  let biz = "", other = "", c: any, c2: any, photo = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    cm = await import("@/server/services/community");
    sp = await import("@/server/services/support");
    biz = (await db.business.create({ data: { name: "Comm", category: "x", city: "Ashkelon" } })).id;
    other = (await db.business.create({ data: { name: "Other", category: "x", city: "Ashkelon" } })).id;
    await db.user.create({ data: { businessId: biz, email: `cm${Date.now()}@cm.local`, name: "Owner", passwordHash: "x", role: "OWNER" } });
    c = await db.customer.create({ data: { businessId: biz, firstName: "קהילה", phone: "+972583000001" } });
    c2 = await db.customer.create({ data: { businessId: biz, firstName: "שני", phone: "+972583000002" } });
    photo = (await db.customerPhoto.create({ data: { businessId: biz, customerId: c.id, mime: "image/png", data: Buffer.from([1, 2, 3]), bytes: 3, styleName: "Mid Fade" } })).id;
  });

  it("media is checked by its real bytes", () => {
    expect(cm.parseMedia(PNG).mime).toBe("image/png");
    expect(() => cm.parseMedia(TXT)).toThrow("bad_media");
    expect(() => cm.parseMedia("nope")).toThrow("bad_media");
  });

  it("drafts are not public; published posts are, without customer details; stories expire", async () => {
    const draft = await cm.savePost(biz, { kind: "community", media: PNG, captionHe: "טיוטה" });
    const story = await cm.savePost(biz, { kind: "story", media: PNG, captionHe: "סטורי", publish: true });
    let feed = await cm.publicFeed(biz);
    expect(feed.community).toHaveLength(0);
    expect(feed.stories.map((s: any) => s.id)).toEqual([story.id]);
    expect(JSON.stringify(feed)).not.toContain(c.phone);
    expect(await cm.publicMedia(biz, draft.id)).toBeNull();
    expect(await cm.publicMedia(other, story.id)).toBeNull();
    feed = await cm.publicFeed(biz, new Date(Date.now() + 25 * 3600_000));
    expect(feed.stories).toHaveLength(0);
    await cm.setPostStatus(biz, draft.id, "PUBLISHED");
    await cm.setLookOfWeek(biz, draft.id);
    feed = await cm.publicFeed(biz);
    expect(feed.lookOfWeek?.id).toBe(draft.id);
    await expect(cm.setPostStatus(other, draft.id, "HIDDEN")).rejects.toThrow("not_found");
  });

  it("customer photos need consent to publish; withdrawing consent hides them", async () => {
    await expect(cm.publishCustomerPhoto(biz, photo, {})).rejects.toThrow("no_consent");
    await expect(cm.setPhotoConsent(c2, photo, true)).rejects.toThrow("not_found");
    await cm.setPhotoConsent(c, photo, true);
    const post = await cm.publishCustomerPhoto(biz, photo, { kind: "community" });
    expect((await cm.publicFeed(biz)).community.some((p: any) => p.id === post.id)).toBe(true);
    expect((await cm.myPublished(c.id)).has(photo)).toBe(true);
    await cm.setPhotoConsent(c, photo, false);
    expect((await cm.publicFeed(biz)).community.some((p: any) => p.id === post.id)).toBe(false);
    await expect(cm.setPostStatus(biz, post.id, "PUBLISHED")).rejects.toThrow("no_consent");
  });

  it("polls: one vote per person (changeable), options locked after votes", async () => {
    const poll = await cm.savePoll(biz, { question: "מה הסגנון הבא?", options: ["Buzz", "Fade", ""] });
    await expect(cm.vote(biz, poll.id, "o1", { clientId: "abcdefgh12" })).rejects.toThrow("not_found"); // still a draft
    await cm.setPollStatus(biz, poll.id, "OPEN");
    await cm.vote(biz, poll.id, "o1", { clientId: "abcdefgh12" });
    await cm.vote(biz, poll.id, "o2", { clientId: "abcdefgh12" });
    const r = await cm.vote(biz, poll.id, "o2", { customerId: c.id });
    expect(r.total).toBe(2);
    expect(r.options.find((o: any) => o.id === "o2").votes).toBe(2);
    await expect(cm.vote(biz, poll.id, "o9", { customerId: c.id })).rejects.toThrow("not_found");
    await expect(cm.vote(biz, poll.id, "o1", { clientId: "x" })).rejects.toThrow("bad_voter");
    await cm.savePoll(biz, { id: poll.id, question: "שאלה חדשה", options: ["A", "B", "C"] });
    const p = await db.stylePoll.findUnique({ where: { id: poll.id } });
    expect(p.question).toBe("שאלה חדשה");
    expect(p.options).toHaveLength(2);
  });

  it("reports: same reporter counts once; 3 different reporters hide the post and notify the owner", async () => {
    const post = await cm.savePost(biz, { kind: "community", media: PNG, publish: true });
    await cm.reportPost(biz, post.id, "r1", "x");
    await cm.reportPost(biz, post.id, "r1", "x");
    expect((await db.communityPost.findUnique({ where: { id: post.id } })).reports).toBe(1);
    await cm.reportPost(biz, post.id, "r2", "");
    await cm.reportPost(biz, post.id, "r3", "");
    expect((await db.communityPost.findUnique({ where: { id: post.id } })).status).toBe("HIDDEN");
    expect(await db.notification.count({ where: { businessId: biz, kind: "community" } })).toBeGreaterThan(0);
  });

  it("support: own items only, limits, answer, close, notifications seen", async () => {
    await expect(sp.createSupport(c, { topic: "bogus", message: "שלום" })).rejects.toThrow("topic");
    await expect(sp.createSupport(c, { topic: "question", message: "x" })).rejects.toThrow("message");
    const otherPhoto = (await db.customerPhoto.create({ data: { businessId: biz, customerId: c2.id, mime: "image/png", data: Buffer.from([1]), bytes: 1 } })).id;
    const r = await sp.createSupport(c, { topic: "problem", message: "התור לא מופיע", photoId: otherPhoto });
    expect((await db.supportRequest.findUnique({ where: { id: r.id } })).photoId).toBeNull();
    expect(await db.notification.count({ where: { businessId: biz, kind: "support" } })).toBe(1);
    for (let i = 0; i < 4; i++) await sp.createSupport(c, { topic: "question", message: `שאלה ${i}` });
    await expect(sp.createSupport(c, { topic: "question", message: "עוד אחת" })).rejects.toThrow("limit");
    await expect(sp.answerSupport(other, r.id, "תשובה")).rejects.toThrow("not_found");
    await sp.answerSupport(biz, r.id, "בדקנו, הכל תקין");
    expect((await sp.supportFor(c.id)).find((x: any) => x.id === r.id).status).toBe("ANSWERED");
    await expect(sp.closeSupportByCustomer(c2, r.id)).rejects.toThrow("not_found");
    await sp.closeSupportByCustomer(c, r.id);
    const at = await sp.markNotificationsSeen(c);
    expect((await db.customer.findUnique({ where: { id: c.id } })).notifSeenAt.toISOString()).toBe(at);
  });
});
