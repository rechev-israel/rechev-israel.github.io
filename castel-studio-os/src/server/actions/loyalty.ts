"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { LoyaltyError, activateMembership, adjustPoints, endMembership, saveChallenge, saveOffer, savePlan, saveShopItem } from "@/server/services/loyalty";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const MSG: Record<string, string> = { title: "נא למלא שם.", cost: "נא לקבוע מחיר בנקודות (1 ומעלה).", not_found: "לא נמצא.", invalid: "ערך לא תקין." };
const fail = (e: unknown) => { if (e instanceof LoyaltyError) return { error: MSG[e.message] ?? e.message }; throw e; };

/** Owner-only: offers / drops, challenges, rewards-shop items and membership plans. Saved inactive unless switched on. */
export async function saveLoyaltyItemAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("services.edit");
    const kind = str(fd, "type");
    const base = Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
    const input: Record<string, unknown> = { ...base, active: fd.get("active") === "on" };
    try {
      if (kind === "offer") await saveOffer(user.businessId, input);
      else if (kind === "challenge") await saveChallenge(user.businessId, input);
      else if (kind === "shop") await saveShopItem(user.businessId, input);
      else if (kind === "plan") await savePlan(user.businessId, { ...input, serviceIds: fd.getAll("serviceIds").map(String), benefits: str(fd, "benefits").split("\n") });
      else return { error: "bad type" };
    } catch (e) { return fail(e); }
    await audit({ businessId: user.businessId, userId: user.id, action: `loyalty.${kind}.saved`, entityType: "Loyalty", metadata: { title: String(input.title ?? input.name ?? ""), active: input.active === true } });
    revalidatePath("/loyalty");
    return { ok: true, message: "נשמר ✓" };
  });
}

export async function deleteLoyaltyItemAction(fd: FormData) {
  const user = await requireUser("services.edit");
  const id = str(fd, "id"), kind = str(fd, "type"), where = { id, businessId: user.businessId };
  if (kind === "offer") await db.loyaltyOffer.deleteMany({ where });
  else if (kind === "challenge") await db.loyaltyChallenge.deleteMany({ where });
  else if (kind === "shop") await db.rewardShopItem.deleteMany({ where });
  else if (kind === "plan") await db.membershipPlan.updateMany({ where, data: { active: false } }); // plans with members are only deactivated
  await audit({ businessId: user.businessId, userId: user.id, action: `loyalty.${kind}.deleted`, entityType: "Loyalty", entityId: id });
  revalidatePath("/loyalty");
}

/** CRM: activate / end a membership after payment at the shop, or correct points. */
export async function membershipAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("crm.edit");
    const customerId = str(fd, "customerId");
    try {
      if (str(fd, "op") === "end") await endMembership(user.businessId, customerId);
      else await activateMembership(user, customerId, str(fd, "planId"));
    } catch (e) { return fail(e); }
    await audit({ businessId: user.businessId, userId: user.id, action: `membership.${str(fd, "op") || "activate"}`, entityType: "Customer", entityId: customerId });
    revalidatePath(`/crm/${customerId}`);
    return { ok: true };
  });
}

export async function adjustPointsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("services.edit");
    const customerId = str(fd, "customerId");
    try { await adjustPoints(user, customerId, Number(str(fd, "delta")), str(fd, "label")); } catch (e) { return fail(e); }
    await audit({ businessId: user.businessId, userId: user.id, action: "points.adjusted", entityType: "Customer", entityId: customerId, metadata: { delta: Number(str(fd, "delta")) } });
    revalidatePath(`/crm/${customerId}`);
    return { ok: true };
  });
}
