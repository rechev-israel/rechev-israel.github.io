import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { sendPush } from "@/server/notify/push";

/**
 * il.cutzz community: stories, community gallery, look of the week and style polls.
 * Everything here is owner-curated. Customer photos only appear after the customer gave public consent AND the
 * owner published them; withdrawing consent hides every post made from that photo at once.
 * The public feed never contains customer names, phones or ids.
 */
export class CommunityError extends Error {}

export const POST_KINDS = ["story", "community"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_STATUSES = ["DRAFT", "PUBLISHED", "HIDDEN"] as const;
/** Reports from different people that hide a post automatically until the owner reviews it. */
export const REPORTS_TO_HIDE = 3;
export const STORY_HOURS = 24;
const IMG_MAX = 1_500_000;
const VID_MAX = 2_800_000;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Checks real file bytes (not the declared type). Images ≤1.5MB, short videos ≤2.8MB. */
export function parseMedia(dataUrl: unknown): { mime: string; data: Uint8Array<ArrayBuffer> } {
  if (typeof dataUrl !== "string") throw new CommunityError("bad_media");
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new CommunityError("bad_media");
  const buf = Buffer.from(m[2], "base64");
  const b = buf.subarray(0, 16);
  let mime = "";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) mime = "image/jpeg";
  else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) mime = "image/png";
  else if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") mime = "image/webp";
  else if (b.subarray(4, 8).toString("ascii") === "ftyp") mime = "video/mp4";
  else if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) mime = "video/webm";
  if (!mime) throw new CommunityError("bad_media");
  if (buf.length > (mime.startsWith("video/") ? VID_MAX : IMG_MAX)) throw new CommunityError("too_large");
  const out = new Uint8Array(new ArrayBuffer(buf.length)); out.set(buf);
  return { mime, data: out };
}

const isLive = (now: Date) => ({ status: "PUBLISHED", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });

type PollOption = { id: string; he: string; en: string };
const pollOptions = (v: unknown): PollOption[] => (Array.isArray(v) ? v.filter((o) => o && typeof o === "object" && typeof (o as PollOption).id === "string") as PollOption[] : []);

/** Public feed: only published, unexpired posts and open polls with their real vote counts. */
export async function publicFeed(businessId: string, now = new Date()) {
  const posts = await db.communityPost.findMany({
    where: { businessId, ...isLive(now) },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 60,
    select: { id: true, kind: true, mime: true, captionHe: true, captionEn: true, styleName: true, lookOfWeek: true, publishedAt: true, createdAt: true, updatedAt: true },
  });
  const view = (p: (typeof posts)[number]) => ({
    id: p.id, kind: p.kind, video: p.mime.startsWith("video/"), caption: { he: p.captionHe, en: p.captionEn || p.captionHe }, style: p.styleName,
    date: (p.publishedAt ?? p.createdAt).toISOString().slice(0, 10), v: p.updatedAt.getTime().toString(36),
  });
  const polls = await db.stylePoll.findMany({ where: { businessId, status: "OPEN", OR: [{ closesAt: null }, { closesAt: { gt: now } }] }, orderBy: { createdAt: "desc" }, take: 3 });
  const counts = polls.length ? await db.styleVote.groupBy({ by: ["pollId", "optionId"], where: { pollId: { in: polls.map((p) => p.id) } }, _count: { _all: true } }) : [];
  const look = posts.find((p) => p.lookOfWeek);
  return {
    stories: posts.filter((p) => p.kind === "story").slice(0, 20).map(view),
    community: posts.filter((p) => p.kind === "community").slice(0, 30).map(view),
    lookOfWeek: look ? view(look) : null,
    polls: polls.map((p) => {
      const opts = pollOptions(p.options);
      const c = (id: string) => counts.find((x) => x.pollId === p.id && x.optionId === id)?._count._all ?? 0;
      return { id: p.id, question: { he: p.question, en: p.questionEn || p.question }, closesAt: p.closesAt?.toISOString() ?? null, options: opts.map((o) => ({ id: o.id, he: o.he, en: o.en || o.he, votes: c(o.id) })), total: opts.reduce((s, o) => s + c(o.id), 0) };
    }),
  };
}

/** Media of a published post only. */
export async function publicMedia(businessId: string, id: unknown, now = new Date()) {
  if (typeof id !== "string" || id.length > 40) return null;
  return db.communityPost.findFirst({ where: { id, businessId, ...isLive(now) }, select: { mime: true, data: true } });
}

export const voterHash = (pollId: string, who: { customerId?: string | null; clientId?: string | null }) => {
  const key = who.customerId ? `c:${who.customerId}` : who.clientId ? `v:${who.clientId}` : "";
  if (!key) throw new CommunityError("bad_voter");
  return createHash("sha256").update(`${pollId}|${key}`).digest("hex");
};

/** One vote per person per poll; voting again changes the choice. */
export async function vote(businessId: string, pollId: unknown, optionId: unknown, who: { customerId?: string | null; clientId?: string | null }, now = new Date()) {
  if (typeof pollId !== "string" || typeof optionId !== "string") throw new CommunityError("not_found");
  if (who.clientId && !/^[\w-]{8,64}$/.test(who.clientId)) throw new CommunityError("bad_voter");
  const poll = await db.stylePoll.findFirst({ where: { id: pollId, businessId, status: "OPEN", OR: [{ closesAt: null }, { closesAt: { gt: now } }] } });
  if (!poll || !pollOptions(poll.options).some((o) => o.id === optionId)) throw new CommunityError("not_found");
  const voterHashValue = voterHash(poll.id, who);
  await db.styleVote.upsert({ where: { pollId_voterHash: { pollId: poll.id, voterHash: voterHashValue } }, create: { pollId: poll.id, optionId, voterHash: voterHashValue }, update: { optionId } });
  return (await publicFeed(businessId, now)).polls.find((p) => p.id === poll.id) ?? null;
}

async function notifyOwners(businessId: string, n: { kind: string; title: string; body: string; link: string; entityId: string; dedupeKey: string; level?: string }) {
  await db.notification.create({ data: { businessId, kind: n.kind, level: n.level ?? "info", title: n.title, body: n.body, link: n.link, entityId: n.entityId, dedupeKey: n.dedupeKey } }).catch(() => null);
  const owners = await db.user.findMany({ where: { businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(businessId, owners.map((o) => o.id), { title: n.title, body: n.body.slice(0, 100), url: n.link, tag: n.dedupeKey }).catch((e) => logger.warn("community.push_failed", { err: String(e) }));
}

/** Anyone can report a post; after REPORTS_TO_HIDE different reporters it is hidden until the owner checks it. */
export async function reportPost(businessId: string, postId: unknown, reporter: string, reason: unknown) {
  if (typeof postId !== "string") throw new CommunityError("not_found");
  const post = await db.communityPost.findFirst({ where: { id: postId, businessId, status: "PUBLISHED" } });
  if (!post) throw new CommunityError("not_found");
  const rep = createHash("sha256").update(`${post.id}|${reporter}`).digest("hex");
  const created = await db.communityReport.create({ data: { postId: post.id, reporter: rep, reason: str(reason, 300) } }).then(() => true).catch(() => false);
  if (!created) return { ok: true };
  const reports = await db.communityReport.count({ where: { postId: post.id } });
  const hide = reports >= REPORTS_TO_HIDE;
  await db.communityPost.update({ where: { id: post.id }, data: { reports, ...(hide ? { status: "HIDDEN" } : {}) } });
  await notifyOwners(businessId, { kind: "community", level: hide ? "warn" : "info", title: hide ? "פוסט בקהילה הוסתר אוטומטית" : "דיווח על פוסט בקהילה", body: `${reports} דיווחים${str(reason, 80) ? ` · ${str(reason, 80)}` : ""}`, link: "/community", entityId: post.id, dedupeKey: `community:report:${post.id}:${reports}` });
  return { ok: true };
}

/** The customer's choice for one of their own photos. Withdrawing consent hides every post made from it immediately. */
export async function setPhotoConsent(customer: { id: string; businessId: string }, photoId: unknown, consent: unknown) {
  if (typeof photoId !== "string") throw new CommunityError("not_found");
  const photo = await db.customerPhoto.findFirst({ where: { id: photoId, customerId: customer.id }, select: { id: true } });
  if (!photo) throw new CommunityError("not_found");
  const on = consent === true;
  await db.customerPhoto.update({ where: { id: photo.id }, data: { publicConsent: on, publicConsentAt: on ? new Date() : null } });
  if (!on) await db.communityPost.updateMany({ where: { photoId: photo.id, businessId: customer.businessId }, data: { status: "HIDDEN", lookOfWeek: false } });
  return { consent: on };
}

/** Which of this customer's photos are currently published (shown in MY il.cutzz). */
export async function myPublished(customerId: string) {
  const rows = await db.communityPost.findMany({ where: { customerId, status: "PUBLISHED", photoId: { not: null } }, select: { photoId: true } });
  return new Set(rows.map((r) => r.photoId!));
}

// ───────────── Owner management ─────────────

export async function savePost(businessId: string, input: { id?: unknown; kind?: unknown; media?: unknown; captionHe?: unknown; captionEn?: unknown; styleName?: unknown; publish?: unknown }) {
  const fields = { captionHe: str(input.captionHe, 300), captionEn: str(input.captionEn, 300), styleName: str(input.styleName, 60) };
  if (typeof input.id === "string" && input.id) {
    const p = await db.communityPost.findFirst({ where: { id: input.id, businessId } });
    if (!p) throw new CommunityError("not_found");
    return db.communityPost.update({ where: { id: p.id }, data: { ...fields, ...(input.media ? parseMediaRow(input.media) : {}) } });
  }
  const kind = POST_KINDS.includes(input.kind as PostKind) ? (input.kind as PostKind) : null;
  if (!kind) throw new CommunityError("bad_kind");
  const media = parseMediaRow(input.media);
  const publish = input.publish === true;
  const now = new Date();
  return db.communityPost.create({ data: { businessId, kind, ...fields, ...media, status: publish ? "PUBLISHED" : "DRAFT", publishedAt: publish ? now : null, expiresAt: publish && kind === "story" ? new Date(now.getTime() + STORY_HOURS * 3600_000) : null } });
}
function parseMediaRow(media: unknown) {
  const m = parseMedia(media);
  return { mime: m.mime, data: m.data, bytes: m.data.length };
}

/** Publishing a customer's photo requires that customer's current public consent. */
export async function publishCustomerPhoto(businessId: string, photoId: unknown, input: { kind?: unknown; captionHe?: unknown; captionEn?: unknown; styleName?: unknown }) {
  if (typeof photoId !== "string") throw new CommunityError("not_found");
  const photo = await db.customerPhoto.findFirst({ where: { id: photoId, businessId } });
  if (!photo) throw new CommunityError("not_found");
  if (!photo.publicConsent) throw new CommunityError("no_consent");
  const kind = input.kind === "story" ? "story" : "community";
  const now = new Date();
  return db.communityPost.create({ data: {
    businessId, kind, mime: photo.mime, data: photo.data, bytes: photo.bytes, customerId: photo.customerId, photoId: photo.id,
    captionHe: str(input.captionHe, 300), captionEn: str(input.captionEn, 300), styleName: str(input.styleName, 60) || photo.styleName || "",
    status: "PUBLISHED", publishedAt: now, expiresAt: kind === "story" ? new Date(now.getTime() + STORY_HOURS * 3600_000) : null,
  } });
}

export async function setPostStatus(businessId: string, id: unknown, status: unknown) {
  if (typeof id !== "string" || !POST_STATUSES.includes(status as never)) throw new CommunityError("not_found");
  const p = await db.communityPost.findFirst({ where: { id, businessId } });
  if (!p) throw new CommunityError("not_found");
  if (status === "PUBLISHED" && p.photoId) {
    const photo = await db.customerPhoto.findUnique({ where: { id: p.photoId }, select: { publicConsent: true } });
    if (!photo?.publicConsent) throw new CommunityError("no_consent");
  }
  const now = new Date();
  const republishStory = status === "PUBLISHED" && p.kind === "story" && (!p.expiresAt || p.expiresAt <= now);
  return db.communityPost.update({ where: { id: p.id }, data: {
    status: status as string,
    ...(status === "PUBLISHED" ? { publishedAt: p.publishedAt ?? now, reports: 0 } : { lookOfWeek: false }),
    ...(republishStory ? { publishedAt: now, expiresAt: new Date(now.getTime() + STORY_HOURS * 3600_000) } : {}),
  } });
}

export async function setLookOfWeek(businessId: string, id: unknown) {
  if (typeof id !== "string") throw new CommunityError("not_found");
  const p = await db.communityPost.findFirst({ where: { id, businessId, status: "PUBLISHED" } });
  if (!p) throw new CommunityError("not_published");
  await db.$transaction([
    db.communityPost.updateMany({ where: { businessId, lookOfWeek: true }, data: { lookOfWeek: false } }),
    db.communityPost.update({ where: { id: p.id }, data: { lookOfWeek: true } }),
  ]);
}

export async function deletePost(businessId: string, id: unknown) {
  if (typeof id !== "string") throw new CommunityError("not_found");
  const r = await db.communityPost.deleteMany({ where: { id, businessId } });
  if (!r.count) throw new CommunityError("not_found");
  await db.communityReport.deleteMany({ where: { postId: id } });
}

export async function savePoll(businessId: string, input: { id?: unknown; question?: unknown; questionEn?: unknown; options?: unknown; closesAt?: unknown }) {
  const question = str(input.question, 200);
  if (!question) throw new CommunityError("bad_question");
  const raw = Array.isArray(input.options) ? input.options : [];
  const options = raw.map((o, i) => ({ id: `o${i + 1}`, he: str((o as { he?: unknown })?.he ?? o, 60), en: str((o as { en?: unknown })?.en, 60) })).filter((o) => o.he).slice(0, 6);
  if (options.length < 2) throw new CommunityError("bad_options");
  const closesAt = typeof input.closesAt === "string" && input.closesAt ? new Date(input.closesAt) : null;
  if (closesAt && Number.isNaN(closesAt.getTime())) throw new CommunityError("bad_date");
  if (typeof input.id === "string" && input.id) {
    const p = await db.stylePoll.findFirst({ where: { id: input.id, businessId } });
    if (!p) throw new CommunityError("not_found");
    const votes = await db.styleVote.count({ where: { pollId: p.id } });
    // Options are locked once people voted, so results stay honest.
    return db.stylePoll.update({ where: { id: p.id }, data: { question, questionEn: str(input.questionEn, 200), closesAt, ...(votes ? {} : { options }) } });
  }
  return db.stylePoll.create({ data: { businessId, question, questionEn: str(input.questionEn, 200), options, closesAt } });
}

export async function setPollStatus(businessId: string, id: unknown, status: unknown) {
  if (typeof id !== "string" || !["DRAFT", "OPEN", "CLOSED"].includes(status as string)) throw new CommunityError("not_found");
  const r = await db.stylePoll.updateMany({ where: { id, businessId }, data: { status: status as string } });
  if (!r.count) throw new CommunityError("not_found");
}

export async function deletePoll(businessId: string, id: unknown) {
  if (typeof id !== "string") throw new CommunityError("not_found");
  const r = await db.stylePoll.deleteMany({ where: { id, businessId } });
  if (!r.count) throw new CommunityError("not_found");
}

/** Owner view: every post (without media bytes), polls with counts, and customer photos with consent. */
export async function communityAdmin(businessId: string) {
  const [posts, polls, consented] = await Promise.all([
    db.communityPost.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, kind: true, status: true, mime: true, captionHe: true, captionEn: true, styleName: true, lookOfWeek: true, reports: true, photoId: true, expiresAt: true, publishedAt: true, createdAt: true, updatedAt: true } }),
    db.stylePoll.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, include: { votes: { select: { optionId: true } } } }),
    db.customerPhoto.findMany({ where: { businessId, publicConsent: true }, orderBy: { publicConsentAt: "desc" }, take: 60, select: { id: true, styleName: true, kind: true, publicConsentAt: true, customer: { select: { firstName: true } } } }),
  ]);
  const usedPhotos = new Set(posts.filter((p) => p.photoId && p.status !== "HIDDEN").map((p) => p.photoId));
  return {
    posts,
    polls: polls.map((p) => ({ ...p, options: pollOptions(p.options).map((o) => ({ ...o, votes: p.votes.filter((v) => v.optionId === o.id).length })), total: p.votes.length })),
    consented: consented.map((c) => ({ id: c.id, styleName: c.styleName, kind: c.kind, at: c.publicConsentAt, firstName: c.customer.firstName, published: usedPhotos.has(c.id) })),
  };
}
