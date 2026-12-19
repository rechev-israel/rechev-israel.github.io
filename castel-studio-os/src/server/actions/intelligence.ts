"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { IntelError, addMarketEntry, deleteMarketEntry, intelligenceHub, saveGoal } from "@/server/services/intelligence";
import { generateWithAgent } from "@/server/ai/orchestrator";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

const MSG: Record<string, string> = { bad_month: "חודש לא תקין.", bad_metric: "מדד לא תקין.", bad_target: "יעד לא תקין.", bad_entry: "נא למלא סוג ונושא.", no_source: "חובה לציין מקור (קישור או מאיפה המידע).", bad_date: "תאריך לא תקין.", bad_price: "מחיר לא תקין.", not_found: "לא נמצא." };
async function owner() {
  const u = await requireUser("finance.view");
  if (u.role !== "OWNER" && u.role !== "MANAGER") throw new IntelError("forbidden");
  return u;
}
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");
function guard(fn: () => Promise<ActionState | void>) {
  return runAction(async () => {
    try { return await fn(); } catch (e) { if (e instanceof IntelError) return { error: e.message === "forbidden" ? "רק בעלים או מנהל." : MSG[e.message] ?? "הפעולה נכשלה." }; throw e; }
  });
}

export async function saveGoalsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await owner();
    const month = s(fd, "month");
    for (const m of ["revenue", "visits", "newCustomers", "noShowRate"]) await saveGoal(u.businessId, month, m, s(fd, m));
    await audit({ businessId: u.businessId, userId: u.id, action: "goals.saved", entityType: "BusinessGoal", entityId: month });
    revalidatePath("/intelligence");
    return { ok: true, message: "היעדים נשמרו ✓" };
  });
}

export async function addMarketAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await owner();
    const e = await addMarketEntry(u.businessId, u.id, { kind: s(fd, "kind"), subject: s(fd, "subject"), detail: s(fd, "detail"), price: s(fd, "price"), source: s(fd, "source"), observedAt: s(fd, "observedAt") });
    await audit({ businessId: u.businessId, userId: u.id, action: "market.added", entityType: "MarketEntry", entityId: e.id });
    revalidatePath("/intelligence");
    return { ok: true, message: "נשמר ✓" };
  });
}

export async function deleteMarketAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await owner();
    await deleteMarketEntry(u.businessId, s(fd, "id"));
    revalidatePath("/intelligence");
    return { ok: true };
  });
}

/**
 * AI boardroom: one question, answered by the CEO agent with the hub's real numbers attached.
 * Only works when an AI key is configured; never invents figures (the numbers are passed in).
 */
export async function boardroomAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await owner();
    const q = s(fd, "q").trim().slice(0, 600);
    if (q.length < 4) return { error: "נא לכתוב שאלה." };
    const h = await intelligenceHub(u.businessId);
    const facts = JSON.stringify({ last30: { ...h.cur, byService: h.cur.byService.slice(0, 5) }, prev30: { revenue: h.prev.revenue, completed: h.prev.completed }, radar: h.radar, leaks90: h.leaks, dueCustomers: h.dueCount, waitlist: h.waitlist, score: h.score, goals: h.goals, weekdayLoad: h.load });
    const r = await generateWithAgent({ user: u, agent: "ceo", locale: "he", title: `boardroom: ${q.slice(0, 50)}`, task: `שאלת הבעלים: ${q}\n\nנתוני העסק האמיתיים (JSON, מחושבים מהמערכת):\n${facts}\n\nענה בעברית, קצר ומעשי: מסקנה, 3 צעדים, וסיכון אחד. השתמש רק במספרים שבנתונים; אם חסר מידע — אמור מה חסר. אל תמציא מספרים.` });
    if (!r.configured) return { error: "AI לא מוגדר עדיין — צריך להוסיף מפתח ANTHROPIC_API_KEY בעמוד החיבורים." };
    if (!r.text) return { error: "ה-AI לא החזיר תשובה. נסו שוב." };
    return { ok: true, message: r.text };
  });
}
