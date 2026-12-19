"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { sendPush, pushConfigured } from "@/server/notify/push";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";
import { revalidatePath } from "next/cache";
import { notificationWhere } from "@/server/notify/visibility";
import { NOTIF_CATEGORIES, categoryKindFilter, type NotifCategory } from "@/domain/notification-center";

/** Sends a real push to this user's subscribed devices and reports what the push services answered. */
export async function sendTestPushAction(_: ActionState, _fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser();
    if (!pushConfigured()) return { error: "VAPID keys are not configured on the server." };
    const devices = await db.pushSubscription.count({ where: { userId: user.id } });
    if (!devices) return { error: "אין מכשיר רשום. לחצו קודם על ״הפעלת התראות במכשיר הזה״." };
    const r = await sendPush(user.businessId, [user.id], { title: "il.cutzz · בדיקת התראה", body: "אם אתה רואה את זה, התראות לטלפון עובדות ✓", url: "/notifications", tag: "test" });
    if (!r.sent) return { error: `שירות ההתראות דחה את השליחה (${r.failed} מכשירים). נסו להפעיל מחדש במכשיר.` };
    return { ok: true, message: `נשלח ל-${r.sent} מכשירים${r.failed ? ` · ${r.failed} נכשלו` : ""}. בדקו שההתראה הגיעה.` };
  });
}

/** Builds the same filter the notification center shows (category / search / archived view). */
function centerFilter(fd: FormData) {
  const cat = String(fd.get("cat") ?? "");
  const q = String(fd.get("q") ?? "").trim().slice(0, 80);
  const archived = fd.get("view") === "archived";
  return {
    AND: [
      archived ? { archivedAt: { not: null } } : { archivedAt: null },
      (NOTIF_CATEGORIES as readonly string[]).includes(cat) ? { kind: categoryKindFilter(cat as NotifCategory) } : {},
      q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { body: { contains: q, mode: "insensitive" as const } }] } : {},
    ],
  };
}

/**
 * One entry point for the notification center: op = read | unread | archive | unarchive.
 * With ids → those rows; with "<op>:*" → everything the current filter shows.
 * Archiving never deletes: rows stay for history and can be restored.
 */
export async function notifCommandAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  // A per-row button submits op="<op>:<id>" and acts on that row only (ignores the checkboxes).
  const [op, one] = String(fd.get("op") ?? "").split(":");
  // "<op>:*" acts on everything the current filter shows.
  const all = one === "*";
  const ids = all ? [] : one ? [one] : fd.getAll("id").map(String).filter(Boolean).slice(0, 500);
  if (!ids.length && !all) return { error: "לא נבחרו התראות" };
  const where = { AND: [notificationWhere(user), ids.length ? { id: { in: ids } } : centerFilter(fd)] };
  const now = new Date();
  if (op === "read") await db.notification.updateMany({ where: { AND: [where, { readAt: null }] }, data: { readAt: now } });
  else if (op === "unread") await db.notification.updateMany({ where, data: { readAt: null } });
  else if (op === "archive") {
    await db.notification.updateMany({ where: { AND: [where, { readAt: null }] }, data: { readAt: now } });
    await db.notification.updateMany({ where: { AND: [where, { archivedAt: null }] }, data: { archivedAt: now } });
  } else if (op === "archive_read") await db.notification.updateMany({ where: { AND: [where, { readAt: { not: null } }, { archivedAt: null }] }, data: { archivedAt: now } });
  else if (op === "unarchive") await db.notification.updateMany({ where, data: { archivedAt: null } });
  else return { error: "unknown op" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Muted categories stay visible in the center but stop counting in the bell and dashboard. */
export async function saveNotifPrefsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser();
    const muted = fd.getAll("muted").map(String).filter((c) => (NOTIF_CATEGORIES as readonly string[]).includes(c));
    await db.user.update({ where: { id: user.id }, data: { notifMuted: muted } });
    revalidatePath("/", "layout");
    return { ok: true, message: muted.length ? `${muted.length} קטגוריות מושתקות` : "כל הקטגוריות פעילות" };
  });
}
