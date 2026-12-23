import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { normalizeIsraeliPhone } from "@/domain/crm";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { hashPortalToken, isPlausibleToken } from "./portal";

/** Student sign-in, fully separate from staff sessions: its own cookie, its own table, no access to the management screens. */
export const STUDENT_COOKIE = "ilcutzz_student";
const DAYS = 30, LOCK_AFTER = 6, LOCK_MIN = 15;
const DUMMY = "$2b$12$DtGuDaLBAGbNgVdRVuwj5e3VBDkps/4JXbJgcHgs.Ig.NtVnQl4aq";

export async function studentLogin(businessId: string, phone: string, password: string, now = new Date()): Promise<"ok" | "invalid" | "locked"> {
  const p = normalizeIsraeliPhone(phone);
  const st = p ? await db.student.findFirst({ where: { businessId, passwordHash: { not: null }, phone: { in: [p, phone.trim()] } } }) : null;
  if (!st?.passwordHash) { await verifyPassword(password, DUMMY); return "invalid"; }
  if (st.lockedUntil && st.lockedUntil > now) return "locked";
  if (!(await verifyPassword(password, st.passwordHash))) {
    const n = (await db.student.update({ where: { id: st.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } })).failedLogins;
    if (n >= LOCK_AFTER) await db.student.update({ where: { id: st.id }, data: { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MIN * 60_000) } });
    return n >= LOCK_AFTER ? "locked" : "invalid";
  }
  await db.student.update({ where: { id: st.id }, data: { failedLogins: 0, lockedUntil: null } });
  await startSession(st.id, now);
  return "ok";
}
async function startSession(studentId: string, now: Date) {
  const token = randomBytes(32).toString("base64url"), expiresAt = new Date(now.getTime() + DAYS * 86400_000);
  await db.studentSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.studentSession.create({ data: { studentId, tokenHash: hashPortalToken(token), expiresAt } });
  (await cookies()).set(STUDENT_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt });
}
/** Choosing or changing a password signs out every other device and signs this one in. */
export async function setStudentPassword(studentId: string, password: string) {
  await db.student.update({ where: { id: studentId }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } });
  await db.studentSession.deleteMany({ where: { studentId } });
  await startSession(studentId, new Date());
}
export async function studentLogout() {
  const jar = await cookies(), t = jar.get(STUDENT_COOKIE)?.value;
  if (t) await db.studentSession.deleteMany({ where: { tokenHash: hashPortalToken(t) } });
  jar.delete(STUDENT_COOKIE);
}
/** The student behind this request: a personal link token, or the sign-in cookie. */
export async function currentStudent(portalToken?: unknown): Promise<{ id: string; businessId: string } | null> {
  const select = { id: true, businessId: true };
  if (typeof portalToken === "string" && portalToken) return isPlausibleToken(portalToken) ? db.student.findUnique({ where: { portalTokenHash: hashPortalToken(portalToken) }, select }) : null;
  const t = (await cookies()).get(STUDENT_COOKIE)?.value;
  const s = t ? await db.studentSession.findUnique({ where: { tokenHash: hashPortalToken(t) } }) : null;
  return s && s.expiresAt > new Date() ? db.student.findUnique({ where: { id: s.studentId }, select }) : null;
}
