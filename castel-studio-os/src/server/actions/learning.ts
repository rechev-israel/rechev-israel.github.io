"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { passwordPolicyError } from "@/server/auth/password";
import { audit } from "@/server/audit";
import { rateLimit } from "@/lib/rate-limit";
import { currentStudent, setStudentPassword, studentLogin, studentLogout } from "@/server/academy/student-auth";
import { publicBusiness } from "@/server/services/online-booking";
import { LearningError, deleteSubmission, deleteTestimonial, publishTestimonial, reviewSubmission, saveModule, saveTestimonial, seedModules, setModuleDone, setPublicConsent, submitHomework } from "@/server/services/learning";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

const MSG: Record<string, string> = {
  not_found: "לא נמצא. רעננו את הדף.", title: "נא לכתוב שם לשיעור.", video: "קישור הסרטון צריך להתחיל ב-https.", link: "הקישור צריך להתחיל ב-https.", empty: "חסר תוכן: כתבו טקסט, הוסיפו קישור או תמונה.", limit: "הגעתם למספר ההגשות היומי. נסו מחר.",
  bad_media: "הקובץ אינו תמונה או סרטון נתמך.", too_large: "הקובץ גדול מדי. סרטון ארוך שולחים כקישור.", no_consent: "התלמיד לא אישר פרסום של העבודה הזו.", consent: "כדי לשלוח המלצה צריך לסמן את אישור הפרסום.", status: "סטטוס לא תקין.",
};
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const on = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "1";
async function guard(fn: () => Promise<string>): Promise<ActionState> {
  return runAction(async () => {
    try { return { ok: true, message: await fn() }; } catch (e) { if (e instanceof LearningError) return { error: MSG[e.message] ?? "הפעולה נכשלה." }; throw e; }
  });
}

// ───── student ─────
export async function studentLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`student-login:${ip}`, 20, 15 * 60_000).ok) return { error: "יותר מדי ניסיונות. נסו שוב בעוד רבע שעה." };
  const b = await publicBusiness();
  const r = b ? await studentLogin(b.id, s(fd, "phone").slice(0, 30), s(fd, "password").slice(0, 200)) : "invalid";
  if (r === "locked") return { error: "הכניסה ננעלה לרבע שעה בגלל ניסיונות כושלים." };
  if (r === "invalid") return { error: "הטלפון או הסיסמה לא נכונים. בכניסה הראשונה נכנסים דרך הקישור האישי שקיבלתם מהמדריך." };
  redirect("/student");
}
export async function studentLogoutAction() { await studentLogout(); redirect("/student/login"); }

/** All student operations: identity comes from the personal link or the sign-in cookie, never from a form id. */
export async function studentAction(token: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const st = await currentStudent(token ?? undefined);
    if (!st) throw new LearningError("not_found");
    const [op, a, b] = s(fd, "op").split("|");
    let msg = "נשמר ✓";
    if (op === "done" || op === "undone") await setModuleDone(st, a, b, op === "done");
    else if (op === "submit") { await submitHomework(st, { enrollmentId: a, moduleId: s(fd, "moduleId"), text: s(fd, "text"), linkUrl: s(fd, "linkUrl"), media: [s(fd, "media1"), s(fd, "media2")], publicConsent: on(fd, "publicConsent") }); msg = "נשלח למדריך ✓"; }
    else if (op === "delete") { await deleteSubmission(st, a); msg = "נמחק ✓"; }
    else if (op === "consent") await setPublicConsent(st, a, b === "1");
    else if (op === "testimonial") { await saveTestimonial(st, { displayName: s(fd, "displayName"), text: s(fd, "text"), consent: on(fd, "consent") }); msg = "תודה! ההמלצה נשלחה לאישור ✓"; }
    else if (op === "untestimonial") { await deleteTestimonial(st); msg = "ההמלצה נמחקה ✓"; }
    else throw new LearningError("not_found");
    revalidatePath(token ? `/portal/${token}` : "/student");
    return msg;
  });
}
export async function studentPasswordAction(token: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const st = await currentStudent(token ?? undefined);
  if (!st) return { error: MSG.not_found };
  const p = s(fd, "password").slice(0, 200);
  if (passwordPolicyError(p)) return { error: "לפחות 10 תווים, עם אותיות וספרות." };
  if (p !== s(fd, "password2")) return { error: "שתי הסיסמאות לא זהות." };
  await setStudentPassword(st.id, p);
  await audit({ businessId: st.businessId, userId: null, action: "student.password_set", entityType: "Student", entityId: st.id });
  redirect("/student");
}

// ───── owner / instructor ─────
export async function seedModulesAction(fd: FormData) {
  const u = await requireUser("academy.edit"), id = s(fd, "courseId");
  await seedModules(u.businessId, id);
  await audit({ businessId: u.businessId, userId: u.id, action: "academy.modules_seeded", entityType: "Course", entityId: id });
  revalidatePath(`/academy/courses/${id}`);
}
export async function saveModuleAction(courseId: string, id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser("academy.edit");
    const m = await saveModule(u.businessId, id, { titleHe: s(fd, "titleHe"), titleEn: s(fd, "titleEn"), body: s(fd, "body"), videoUrl: s(fd, "videoUrl"), homework: s(fd, "homework"), published: on(fd, "published") });
    await audit({ businessId: u.businessId, userId: u.id, action: "academy.module_saved", entityType: "CourseModule", entityId: id });
    revalidatePath(`/academy/courses/${courseId}`);
    return m.published ? "נשמר ופתוח לתלמידים ✓" : "נשמר כטיוטה ✓";
  });
}
export async function reviewSubmissionAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser("academy.edit");
    await reviewSubmission(u, id, { status: s(fd, "status"), feedback: s(fd, "feedback"), portfolio: on(fd, "portfolio"), published: on(fd, "published") });
    await audit({ businessId: u.businessId, userId: u.id, action: "academy.homework_reviewed", entityType: "HomeworkSubmission", entityId: id });
    revalidatePath("/academy/homework");
    return "המשוב נשמר ✓";
  });
}
export async function testimonialAction(fd: FormData) {
  const u = await requireUser("academy.edit"), id = s(fd, "id"), pub = s(fd, "publish") === "1";
  await publishTestimonial(u.businessId, id, pub);
  await audit({ businessId: u.businessId, userId: u.id, action: pub ? "academy.testimonial_published" : "academy.testimonial_hidden", entityType: "StudentTestimonial", entityId: id });
  revalidatePath("/academy/homework");
}
