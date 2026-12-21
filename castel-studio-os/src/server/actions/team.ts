"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { ForbiddenError } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { db } from "@/lib/db";
import { parseStaffPhoto } from "@/server/services/team";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

/** A barber sets his own photo; the owner/manager can set any team member's photo. */
async function target(fd: FormData) {
  const user = await requireUser("team.view");
  const id = String(fd.get("staffId") ?? "") || user.id;
  if (user.role === "BARBER" && id !== user.id) throw new ForbiddenError("team");
  const member = await db.user.findFirst({ where: { id, businessId: user.businessId }, select: { id: true } });
  if (!member) throw new ForbiddenError("team");
  return { user, id };
}

export async function setStaffPhotoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const { user, id } = await target(fd);
    let p: ReturnType<typeof parseStaffPhoto>;
    try { p = parseStaffPhoto(fd.get("photo")); } catch (e) { return { error: (e as Error).message === "too_big" ? "התמונה גדולה מדי." : "נא לבחור תמונה (JPG / PNG / WEBP)." }; }
    await db.user.update({ where: { id }, data: { photoMime: p.mime, photoData: p.data, photoUpdatedAt: new Date() } });
    await audit({ businessId: user.businessId, userId: user.id, action: "staff.photo.set", entityType: "User", entityId: id });
    revalidatePath("/team");
    return { ok: true, message: "התמונה נשמרה ✓ הלקוחות יראו אותה כשהם בוחרים ספר." };
  });
}

export async function removeStaffPhotoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const { user, id } = await target(fd);
    await db.user.update({ where: { id }, data: { photoMime: null, photoData: null, photoUpdatedAt: new Date() } });
    await audit({ businessId: user.businessId, userId: user.id, action: "staff.photo.remove", entityType: "User", entityId: id });
    revalidatePath("/team");
    return { ok: true, message: "התמונה הוסרה." };
  });
}
