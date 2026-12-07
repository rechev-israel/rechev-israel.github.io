"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { PersonalError, answerConsultation, setConsultationStatus } from "@/server/services/personal";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

/** The shop's own answer to a customer's personal consultation request (never generated automatically). */
export async function answerConsultationAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("crm.edit");
    const id = String(fd.get("id") ?? "");
    try { await answerConsultation(user.businessId, user.id, id, String(fd.get("answer") ?? "")); }
    catch (e) { if (e instanceof PersonalError) return { error: e.message === "answer" ? "נא לכתוב תשובה." : "הבקשה לא נמצאה." }; throw e; }
    await audit({ businessId: user.businessId, userId: user.id, action: "consultation.answered", entityType: "ConsultationRequest", entityId: id });
    revalidatePath("/consultations");
    return { ok: true, message: "התשובה נשלחה ללקוח ב־MY il.cutzz ✓" };
  });
}

export async function consultationStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("crm.edit");
    try { await setConsultationStatus(user.businessId, String(fd.get("id") ?? ""), fd.get("status") === "OPEN" ? "OPEN" : "CLOSED"); }
    catch (e) { if (e instanceof PersonalError) return { error: "הבקשה לא נמצאה." }; throw e; }
    revalidatePath("/consultations");
    return { ok: true };
  });
}
