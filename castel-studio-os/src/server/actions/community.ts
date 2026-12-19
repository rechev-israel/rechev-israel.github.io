"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { CommunityError, deletePoll, deletePost, publishCustomerPhoto, savePoll, savePost, setLookOfWeek, setPollStatus, setPostStatus } from "@/server/services/community";
import { SupportError, answerSupport, setSupportStatus } from "@/server/services/support";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

const MSG: Record<string, string> = {
  bad_media: "הקובץ אינו תמונה או סרטון נתמך.", too_large: "הקובץ גדול מדי.", bad_kind: "סוג פוסט לא תקין.", not_found: "הפריט לא נמצא.",
  no_consent: "הלקוח לא אישר פרסום של התמונה הזו.", not_published: "אפשר לבחור רק פוסט שמפורסם.", bad_question: "נא לכתוב שאלה.", bad_options: "נא להזין לפחות 2 אפשרויות.", bad_date: "תאריך לא תקין.", answer: "נא לכתוב תשובה.",
};
async function owner() {
  const user = await requireUser("crm.edit");
  if (user.role !== "OWNER" && user.role !== "MANAGER") throw new CommunityError("forbidden");
  return user;
}
function wrap(fn: (user: Awaited<ReturnType<typeof owner>>, fd: FormData) => Promise<string | void>, path = "/community") {
  return (fd: FormData) => runAction(async () => {
    let user;
    try { user = await owner(); } catch (e) { if (e instanceof CommunityError) return { error: "רק בעלים או מנהל." }; throw e; }
    try {
      const message = await fn(user, fd);
      revalidatePath(path);
      return { ok: true, message: message || undefined };
    } catch (e) {
      if (e instanceof CommunityError || e instanceof SupportError) return { error: MSG[e.message] ?? "הפעולה נכשלה." };
      throw e;
    }
  });
}
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

const _post = wrap(async (user, fd) => {
  const p = await savePost(user.businessId, { kind: s(fd, "kind"), media: s(fd, "media") || undefined, captionHe: s(fd, "captionHe"), captionEn: s(fd, "captionEn"), styleName: s(fd, "styleName"), publish: fd.get("publish") === "1" });
  await audit({ businessId: user.businessId, userId: user.id, action: "community.post_saved", entityType: "CommunityPost", entityId: p.id });
  return p.status === "PUBLISHED" ? "פורסם ✓" : "נשמר כטיוטה ✓";
});
export async function savePostAction(_: ActionState, fd: FormData): Promise<ActionState> { return _post(fd); }

const _cmd = wrap(async (user, fd) => {
  const [op, id] = s(fd, "op").split(":");
  if (op === "publish") await setPostStatus(user.businessId, id, "PUBLISHED");
  else if (op === "hide") await setPostStatus(user.businessId, id, "HIDDEN");
  else if (op === "draft") await setPostStatus(user.businessId, id, "DRAFT");
  else if (op === "look") await setLookOfWeek(user.businessId, id);
  else if (op === "delete") await deletePost(user.businessId, id);
  else if (op === "poll_open") await setPollStatus(user.businessId, id, "OPEN");
  else if (op === "poll_close") await setPollStatus(user.businessId, id, "CLOSED");
  else if (op === "poll_delete") await deletePoll(user.businessId, id);
  else throw new CommunityError("not_found");
  await audit({ businessId: user.businessId, userId: user.id, action: `community.${op}`, entityType: op.startsWith("poll") ? "StylePoll" : "CommunityPost", entityId: id });
  return "עודכן ✓";
});
/** Buttons send name="op" value="<op>:<id>". */
export async function communityCommandAction(_: ActionState, fd: FormData): Promise<ActionState> { return _cmd(fd); }

const _poll = wrap(async (user, fd) => {
  const options = s(fd, "options").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const p = await savePoll(user.businessId, { id: s(fd, "id") || undefined, question: s(fd, "question"), questionEn: s(fd, "questionEn"), options, closesAt: s(fd, "closesAt") || undefined });
  await audit({ businessId: user.businessId, userId: user.id, action: "community.poll_saved", entityType: "StylePoll", entityId: p.id });
  return "הסקר נשמר ✓ (כדי שיופיע באתר — לחצו ״פתיחה״)";
});
export async function savePollAction(_: ActionState, fd: FormData): Promise<ActionState> { return _poll(fd); }

const _photo = wrap(async (user, fd) => {
  const p = await publishCustomerPhoto(user.businessId, s(fd, "photoId"), { kind: s(fd, "kind"), captionHe: s(fd, "captionHe"), styleName: s(fd, "styleName") });
  await audit({ businessId: user.businessId, userId: user.id, action: "community.customer_photo_published", entityType: "CommunityPost", entityId: p.id });
  return "התמונה פורסמה ✓";
});
export async function publishCustomerPhotoAction(_: ActionState, fd: FormData): Promise<ActionState> { return _photo(fd); }

const _answer = wrap(async (user, fd) => {
  await answerSupport(user.businessId, s(fd, "id"), s(fd, "answer"));
  await audit({ businessId: user.businessId, userId: user.id, action: "support.answered", entityType: "SupportRequest", entityId: s(fd, "id") });
  return "התשובה נשלחה ללקוח ב־MY il.cutzz ✓";
}, "/support");
export async function answerSupportAction(_: ActionState, fd: FormData): Promise<ActionState> { return _answer(fd); }

const _sstatus = wrap(async (user, fd) => { await setSupportStatus(user.businessId, s(fd, "id"), s(fd, "status")); }, "/support");
export async function supportStatusAction(_: ActionState, fd: FormData): Promise<ActionState> { return _sstatus(fd); }
