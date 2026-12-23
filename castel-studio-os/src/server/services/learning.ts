import { db } from "@/lib/db";
import { safeHref } from "@/domain/site-content";
import { CommunityError, parseMedia } from "./community";

/** Digital academy: lesson modules, homework, feedback, portfolio and testimonials. A student only ever sees their own course and work. */
export class LearningError extends Error {}
type S = { id: string; businessId: string };
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** The published six-session curriculum of il.cutzz ACADEMY (titles and descriptions exactly as on the website). */
export const CURRICULUM = [
  ["היכרות ויסודות המקצוע", "Introduction & foundations", "מפגש היכרות, כניסה לעולם ספרות הגברים, התלמדות ראשונית והכנה לתהליך הלימוד."],
  ["הדגמות, למידה ושיעורי בית", "Demonstrations, learning & homework", "מתחילים בלמידה מקצועית ובעבודה על יסודות הספרות. עד שתי הדגמות מעשיות של המדריך, הסברים, רישום במחברת ושיעורי בית להמשך הלמידה."],
  ["מתחילים לעבוד", "Getting hands-on", "תחילת עבודה מעשית, התנסות ראשונית בטכניקות שנלמדו ותרגול בהדרכת המדריך."],
  ["אומנות הגזירות ועבודת מספריים", "The art of scissor work", "למידת גזירות, עבודת מספריים, דיוק, שליטה בכלים וטכניקות עבודה שונות."],
  ["אומנות הפנסים", "The art of hair design", "היכרות עם עולם הפנסים, יצירת קווים ועיצובים בשיער, למידת יסודות העיצוב ותרגול טכניקות."],
  ["מפגש סיום — עבודה מעשית וקבלת תעודות", "Final session: practical work & certificates", "מפגש מסכם הכולל שלוש שעות של עבודה מעשית, תרגול הטכניקות שנלמדו וקבלת תעודות סיום."],
] as const;

export async function seedModules(businessId: string, courseId: string) {
  const c = await db.course.findFirst({ where: { id: courseId, businessId }, select: { id: true } });
  if (!c) throw new LearningError("not_found");
  // Titles only appear as drafts: the owner reviews and publishes each lesson
  return (await db.courseModule.createMany({ data: CURRICULUM.map((m, i) => ({ courseId, number: i + 1, titleHe: m[0], titleEn: m[1], body: m[2] })), skipDuplicates: true })).count;
}
export async function saveModule(businessId: string, id: string, v: { titleHe: string; titleEn: string; body: string; videoUrl: string; homework: string; published: boolean }) {
  const m = await db.courseModule.findUnique({ where: { id } });
  if (!m || !(await db.course.findFirst({ where: { id: m.courseId, businessId }, select: { id: true } }))) throw new LearningError("not_found");
  if (str(v.titleHe, 120).length < 2) throw new LearningError("title");
  if (v.videoUrl && !/^https:\/\//.test(safeHref(v.videoUrl))) throw new LearningError("video");
  return db.courseModule.update({ where: { id }, data: { titleHe: str(v.titleHe, 120), titleEn: str(v.titleEn, 120), body: str(v.body, 4000), homework: str(v.homework, 2000), videoUrl: safeHref(v.videoUrl) || null, published: v.published } });
}

async function access(st: S, enrollmentId: string, moduleId?: string) {
  const e = await db.enrollment.findFirst({ where: { id: enrollmentId, studentId: st.id, status: { not: "CANCELLED" } }, select: { id: true, cohort: { select: { courseId: true } } } });
  if (!e) throw new LearningError("not_found");
  if (moduleId && !(await db.courseModule.findFirst({ where: { id: moduleId, courseId: e.cohort.courseId, published: true }, select: { id: true } }))) throw new LearningError("not_found");
  return e;
}
export async function setModuleDone(st: S, enrollmentId: string, moduleId: string, done: boolean) {
  await access(st, enrollmentId, moduleId);
  const key = { enrollmentId_moduleId: { enrollmentId, moduleId } };
  if (done) await db.moduleProgress.upsert({ where: key, create: { enrollmentId, moduleId }, update: {} });
  else await db.moduleProgress.deleteMany({ where: { enrollmentId, moduleId } });
}

export async function submitHomework(st: S, v: { enrollmentId: string; moduleId?: string; text?: string; linkUrl?: string; media?: string[]; publicConsent?: boolean }, now = new Date()) {
  await access(st, v.enrollmentId, v.moduleId || undefined);
  const text = str(v.text, 2000), link = str(v.linkUrl, 500), raw = (v.media ?? []).filter(Boolean).slice(0, 2);
  if (link && !/^https:\/\//.test(safeHref(link))) throw new LearningError("link");
  if (!text && !link && !raw.length) throw new LearningError("empty");
  if ((await db.homeworkSubmission.count({ where: { studentId: st.id, createdAt: { gt: new Date(now.getTime() - 86400_000) } } })) >= 15) throw new LearningError("limit");
  let media;
  try { media = raw.map(parseMedia); } catch (e) { throw e instanceof CommunityError ? new LearningError(e.message) : e; }
  return db.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const m of media) ids.push((await tx.studentMedia.create({ data: { businessId: st.businessId, studentId: st.id, mime: m.mime, data: m.data, bytes: m.data.length }, select: { id: true } })).id);
    return tx.homeworkSubmission.create({ data: { businessId: st.businessId, studentId: st.id, enrollmentId: v.enrollmentId, moduleId: v.moduleId || null, text, linkUrl: link || null, mediaIds: ids, publicConsentAt: v.publicConsent && ids.length ? now : null } });
  });
}
/** Students may delete their own work at any time (it also disappears from the public page). */
export async function deleteSubmission(st: S, id: string) {
  const h = await db.homeworkSubmission.findFirst({ where: { id, studentId: st.id } });
  if (!h) throw new LearningError("not_found");
  await db.$transaction([db.studentMedia.deleteMany({ where: { id: { in: h.mediaIds }, studentId: st.id } }), db.homeworkSubmission.delete({ where: { id } })]);
}
export async function setPublicConsent(st: S, id: string, on: boolean) {
  const r = await db.homeworkSubmission.updateMany({ where: { id, studentId: st.id }, data: on ? { publicConsentAt: new Date() } : { publicConsentAt: null, published: false } });
  if (!r.count) throw new LearningError("not_found");
}
export async function reviewSubmission(actor: { id: string; businessId: string }, id: string, v: { status: string; feedback: string; portfolio: boolean; published: boolean }) {
  const h = await db.homeworkSubmission.findFirst({ where: { id, businessId: actor.businessId } });
  if (!h) throw new LearningError("not_found");
  if (!["SUBMITTED", "APPROVED", "REDO"].includes(v.status)) throw new LearningError("status");
  if (v.published && !h.publicConsentAt) throw new LearningError("no_consent");
  return db.homeworkSubmission.update({ where: { id }, data: { status: v.status, feedback: str(v.feedback, 2000) || null, portfolio: v.portfolio && v.status === "APPROVED", published: v.published, reviewedById: actor.id, reviewedAt: new Date() } });
}

export async function saveTestimonial(st: S, v: { displayName: string; text: string; consent: boolean }) {
  const text = str(v.text, 600), displayName = str(v.displayName, 40);
  if (!v.consent) throw new LearningError("consent");
  if (text.length < 10 || displayName.length < 2) throw new LearningError("empty");
  // Any edit goes back to the owner for approval
  return db.studentTestimonial.upsert({ where: { studentId: st.id }, create: { businessId: st.businessId, studentId: st.id, displayName, text, consentAt: new Date() }, update: { displayName, text, consentAt: new Date(), published: false } });
}
export const deleteTestimonial = (st: S) => db.studentTestimonial.deleteMany({ where: { studentId: st.id } });
/** The owner can publish or hide a testimonial, never edit its words. */
export async function publishTestimonial(businessId: string, id: string, published: boolean) {
  if (!(await db.studentTestimonial.updateMany({ where: { id, businessId }, data: { published } })).count) throw new LearningError("not_found");
}

export async function studentMedia(id: string, viewer: { studentId?: string; businessId?: string }) {
  if (!viewer.studentId && !viewer.businessId) return null;
  return db.studentMedia.findFirst({ where: { id, ...(viewer.studentId ? { studentId: viewer.studentId } : { businessId: viewer.businessId }) }, select: { mime: true, data: true } });
}
