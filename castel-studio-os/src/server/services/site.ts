import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/utils";
import { liveOn, parseSiteContent, safeHref, type SiteContentData } from "@/domain/site-content";
import { CommunityError, parseMedia } from "./community";

/** Website content managed by the owner: gallery looks, banner, offers, public academy facts. Never invents a value. */
export class SiteError extends Error {}
export const israelToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

export async function getSiteContent(businessId: string) {
  return parseSiteContent((await db.siteContent.findUnique({ where: { businessId } }))?.data);
}
export async function saveSiteContent(businessId: string, section: keyof SiteContentData, value: unknown) {
  const next = parseSiteContent({ ...(await getSiteContent(businessId)), [section]: value });
  const data = next as unknown as Prisma.InputJsonValue;
  await db.siteContent.upsert({ where: { businessId }, create: { businessId, data }, update: { data } });
  return next;
}

// ───────── gallery ─────────
const IMAGE_REF = /^(media:[a-z0-9]{8,40}|\/images\/[\w./-]+(\?v=\w+)?)$/i;

export type LookInput = { id?: string; nameHe?: string; nameEn?: string; descriptionHe?: string; descriptionEn?: string; category?: string; serviceId?: string; videoUrl?: string; sortOrder?: number; active?: boolean; addImage?: string; removeImage?: string };
export async function saveLook(businessId: string, input: LookInput) {
  const cur = input.id ? await db.galleryLook.findFirst({ where: { id: input.id, businessId } }) : null;
  if (input.id && !cur) throw new SiteError("not_found");
  const nameHe = String(input.nameHe ?? cur?.nameHe ?? "").trim().slice(0, 80);
  if (nameHe.length < 2) throw new SiteError("name");
  let serviceId = cur?.serviceId ?? null;
  if (input.serviceId !== undefined) {
    serviceId = input.serviceId ? (await db.service.findFirst({ where: { id: input.serviceId, businessId, isActive: true }, select: { id: true } }))?.id ?? null : null;
    if (input.serviceId && !serviceId) throw new SiteError("service");
  }
  if (input.videoUrl && !safeHref(input.videoUrl)) throw new SiteError("video");
  let images = cur?.images ?? [];
  if (input.removeImage) {
    images = images.filter((x) => x !== input.removeImage);
    if (cur?.images.includes(input.removeImage) && input.removeImage.startsWith("media:")) await db.publicMedia.deleteMany({ where: { id: input.removeImage.slice(6), businessId } });
  }
  if (input.addImage) {
    if (images.length >= 6) throw new SiteError("too_many");
    if (IMAGE_REF.test(input.addImage) && !input.addImage.startsWith("media:")) images = [...images, input.addImage];
    else {
      let m; try { m = parseMedia(input.addImage); } catch (e) { throw e instanceof CommunityError ? new SiteError(e.message) : e; }
      if (!m.mime.startsWith("image/")) throw new SiteError("bad_media");
      const row = await db.publicMedia.create({ data: { businessId, mime: m.mime, data: m.data, bytes: m.data.length }, select: { id: true } });
      images = [...images, `media:${row.id}`];
    }
  }
  const active = input.active ?? cur?.active ?? false;
  if (active && !images.length) throw new SiteError("no_image");
  const s = (v: string | undefined, old: string | undefined, n: number) => (v === undefined ? old ?? "" : v.trim().slice(0, n));
  const data = {
    nameHe, nameEn: s(input.nameEn, cur?.nameEn, 80), descriptionHe: s(input.descriptionHe, cur?.descriptionHe, 400), descriptionEn: s(input.descriptionEn, cur?.descriptionEn, 400),
    category: s(input.category, cur?.category, 40), serviceId, images, active,
    videoUrl: input.videoUrl === undefined ? cur?.videoUrl ?? null : safeHref(input.videoUrl) || null,
    sortOrder: Number.isFinite(input.sortOrder) ? Math.trunc(input.sortOrder!) : cur?.sortOrder ?? 0,
  };
  return cur ? db.galleryLook.update({ where: { id: cur.id }, data }) : db.galleryLook.create({ data: { businessId, ...data } });
}
export async function deleteLook(businessId: string, id: string) {
  const l = await db.galleryLook.findFirst({ where: { id, businessId } });
  if (!l) throw new SiteError("not_found");
  const media = l.images.filter((x) => x.startsWith("media:")).map((x) => x.slice(6));
  await db.$transaction([db.publicMedia.deleteMany({ where: { businessId, id: { in: media } } }), db.lookFavorite.deleteMany({ where: { lookId: id } }), db.galleryLook.delete({ where: { id } })]);
}

/** The photos already shown on the website, so the owner can manage them here (created hidden or live, never priced by us). */
export const EXISTING_LOOKS = [
  { nameHe: "עיצוב בשיער", nameEn: "Hair Design", category: "design", image: "/images/gallery/05.webp", descriptionHe: "תספורת עם פייד ופנסים: עיצוב קווים בצד הראש." },
  { nameHe: "גוונים", nameEn: "Highlights", category: "highlights", image: "/images/gallery/04.webp", descriptionHe: "תספורת עם פייד וגוונים בהירים בחלק העליון." },
  { nameHe: "טייפר לשיער מתולתל", nameEn: "Curly Taper", category: "taper", image: "/images/gallery/01.webp", descriptionHe: "שיער מתולתל עם טייפר נמוך וקו בצד." },
  { nameHe: "עיצוב פריסטייל", nameEn: "Freestyle Design", category: "design", image: "/images/gallery/03.webp?v=3", descriptionHe: "פייד עם פנסים: עיצוב פריסטייל בצד הראש." },
  { nameHe: "סקין פייד", nameEn: "Skin Fade", category: "skin", image: "/images/gallery/02.webp", descriptionHe: "סקין פייד עם שביל חרוט." },
  { nameHe: "קרופ טקסטורה", nameEn: "Textured Crop", category: "crop", image: "/images/gallery/06.webp", descriptionHe: "קרופ עם טקסטורה וטייפר נמוך." },
];
export async function importExistingLooks(businessId: string) {
  const have = (await db.galleryLook.findMany({ where: { businessId }, select: { images: true } })).flatMap((x) => x.images);
  let n = 0;
  for (const [i, l] of EXISTING_LOOKS.entries()) {
    if (have.includes(l.image)) continue;
    await db.galleryLook.create({ data: { businessId, nameHe: l.nameHe, nameEn: l.nameEn, descriptionHe: l.descriptionHe, category: l.category, images: [l.image], sortOrder: i, active: true } });
    n++;
  }
  return n;
}

export async function publicSiteMedia(businessId: string, id: unknown) {
  if (typeof id !== "string" || !/^[a-z0-9]{8,40}$/i.test(id)) return null;
  // Public only while a visible look uses it
  const used = await db.galleryLook.findFirst({ where: { businessId, active: true, images: { has: `media:${id}` } }, select: { id: true } });
  return used ? db.publicMedia.findFirst({ where: { id, businessId }, select: { mime: true, data: true } }) : null;
}

/** Everything the public website shows from the owner's settings. Public information only. */
export async function publicSite(businessId: string, now = new Date()) {
  const today = israelToday(now);
  const [c, looks, services, cohorts, modules, testimonials, works] = await Promise.all([
    getSiteContent(businessId),
    db.galleryLook.findMany({ where: { businessId, active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 60 }),
    db.service.findMany({ where: { businessId, isActive: true, bookableOnline: true }, select: { id: true, nameHe: true, nameEn: true, price: true, durationMin: true } }),
    db.cohort.findMany({
      where: { course: { businessId, isActive: true }, status: { in: ["PLANNED", "OPEN"] }, startDate: { gt: now } }, orderBy: { startDate: "asc" }, take: 6,
      select: { startDate: true, course: { select: { format: true, maxStudents: true } }, _count: { select: { enrollments: { where: { status: { not: "CANCELLED" } } } } } },
    }),
    db.course.findMany({ where: { businessId }, select: { id: true } }).then((cs) => db.courseModule.count({ where: { published: true, courseId: { in: cs.map((x) => x.id) } } })),
    db.studentTestimonial.findMany({ where: { businessId, published: true }, orderBy: { updatedAt: "desc" }, take: 12, select: { displayName: true, text: true } }),
    db.homeworkSubmission.findMany({ where: { businessId, published: true, publicConsentAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 12, select: { mediaIds: true } }),
  ]);
  const { mirrorReady } = await import("./mirror");
  const next = c.academy.showNext ? cohorts.find((x) => x._count.enrollments < x.course.maxStudents) ?? null : null;
  return {
    banner: c.banner.on && (c.banner.he || c.banner.en) && liveOn(c.banner, today) ? { he: c.banner.he, en: c.banner.en, href: c.banner.href } : null,
    offers: c.offers.filter((o) => o.on && o.titleHe && liveOn(o, today)).map((o) => ({ titleHe: o.titleHe, titleEn: o.titleEn, textHe: o.textHe, textEn: o.textEn, until: o.until })),
    hero: c.hero,
    looks: looks.map((l) => {
      const s = services.find((x) => x.id === l.serviceId);
      return {
        id: l.id, he: l.nameHe, en: l.nameEn, dhe: l.descriptionHe, den: l.descriptionEn, cat: l.category, video: l.videoUrl,
        images: l.images.map((x) => (x.startsWith("media:") ? `/api/public/site/media?id=${x.slice(6)}` : x)),
        service: s ? { id: s.id, he: s.nameHe, en: s.nameEn, price: toNumber(s.price), durationMin: s.durationMin } : null,
      };
    }),
    academy: {
      next: next ? { date: israelToday(next.startDate), format: next.course.format, seatsLeft: c.academy.showSeats ? Math.max(0, next.course.maxStudents - next._count.enrollments) : null } : null,
      video: c.academy.videoUrl, equipment: { he: c.academy.equipmentHe, en: c.academy.equipmentEn }, payment: { he: c.academy.paymentHe, en: c.academy.paymentEn },
      portal: modules > 0, testimonials, works: works.flatMap((w) => w.mediaIds.slice(0, 2)).slice(0, 12).map((id) => `/api/public/site/work?id=${id}`),
    },
    mirror: { on: c.mirror.enabled && mirrorReady(), perVisitor: c.mirror.perVisitor, keepHours: c.mirror.keepHours },
  };
}

/** Student work shown publicly: only with the student's consent AND the owner's publish. */
export async function publicWork(businessId: string, id: unknown) {
  if (typeof id !== "string" || !/^[a-z0-9]{8,40}$/i.test(id)) return null;
  const ok = await db.homeworkSubmission.findFirst({ where: { businessId, published: true, publicConsentAt: { not: null }, mediaIds: { has: id } }, select: { id: true } });
  return ok ? db.studentMedia.findFirst({ where: { id, businessId }, select: { mime: true, data: true } }) : null;
}

// ───────── favourites (MY il.cutzz) ─────────
export async function setFavorites(customer: { id: string; businessId: string }, input: unknown) {
  const ids = Array.isArray(input) ? [...new Set(input.filter((x): x is string => typeof x === "string" && /^[a-z0-9]{8,40}$/i.test(x)))].slice(0, 60) : [];
  const valid = (await db.galleryLook.findMany({ where: { businessId: customer.businessId, id: { in: ids } }, select: { id: true } })).map((x) => x.id);
  if (valid.length) await db.lookFavorite.createMany({ data: valid.map((lookId) => ({ businessId: customer.businessId, customerId: customer.id, lookId })), skipDuplicates: true });
  return listFavorites(customer);
}
export async function removeFavorite(customer: { id: string; businessId: string }, id: unknown) {
  if (typeof id === "string") await db.lookFavorite.deleteMany({ where: { customerId: customer.id, lookId: id } });
  return listFavorites(customer);
}
export async function listFavorites(customer: { id: string }) {
  const rows = await db.lookFavorite.findMany({ where: { customerId: customer.id }, orderBy: { createdAt: "desc" }, select: { lookId: true } });
  return rows.map((r) => r.lookId);
}

// ───────── service-name proofreading (suggestions only; the owner taps to apply) ─────────
const FIXES: [RegExp, string][] = [[/תיספורת/g, "תספורת"], [/תיספורות/g, "תספורות"], [/שהיתבטל/g, "שהתבטל"], [/מ(\d+)/g, "מ־$1"], [/ {2,}/g, " "]];
export function proofread(text: string) { return FIXES.reduce((t, [a, b]) => t.replace(a, b), text).trim(); }
const EN_NAMES: Record<string, string> = { "תספורת גבר": "Men's haircut", "סידור זקן": "Beard trim", "תספורת גזירות": "Scissor haircut", "תור פרימיום": "Premium appointment", "תספורת + זקן": "Haircut + beard" };
export function suggestServiceName(s: { nameHe: string; nameEn: string }) {
  const he = proofread(s.nameHe), en = !s.nameEn || s.nameEn === s.nameHe ? EN_NAMES[he] ?? s.nameEn : s.nameEn;
  return he !== s.nameHe || en !== s.nameEn ? { nameHe: he, nameEn: en } : null;
}
