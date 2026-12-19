import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { sendPush } from "@/server/notify/push";

/**
 * Private help / feedback from MY il.cutzz. Seen only by the owner/manager, answered in the management system,
 * and the answer shows up in the customer's notification center. Nothing here is public.
 */
export class SupportError extends Error {}
export const SUPPORT_TOPICS = ["question", "problem", "feedback", "other"] as const;
export const MAX_OPEN = 5;
type Cust = { id: string; businessId: string };
const TOPIC_HE: Record<string, string> = { question: "שאלה", problem: "בעיה", feedback: "משוב פרטי", other: "פנייה" };

export async function createSupport(c: Cust, input: { topic?: unknown; message?: unknown; appointmentId?: unknown; photoId?: unknown }) {
  const topic = SUPPORT_TOPICS.includes(input.topic as never) ? (input.topic as string) : null;
  if (!topic) throw new SupportError("topic");
  const message = typeof input.message === "string" ? input.message.trim().slice(0, 1500) : "";
  if (message.length < 3) throw new SupportError("message");
  if ((await db.supportRequest.count({ where: { customerId: c.id, status: "OPEN" } })) >= MAX_OPEN) throw new SupportError("limit");
  // Only the customer's own appointment / photo can be attached.
  const appointmentId = typeof input.appointmentId === "string" && input.appointmentId
    ? (await db.appointment.findFirst({ where: { id: input.appointmentId, customerId: c.id }, select: { id: true } }))?.id ?? null : null;
  const photoId = typeof input.photoId === "string" && input.photoId
    ? (await db.customerPhoto.findFirst({ where: { id: input.photoId, customerId: c.id }, select: { id: true } }))?.id ?? null : null;
  const r = await db.supportRequest.create({ data: { businessId: c.businessId, customerId: c.id, topic, message, appointmentId, photoId } });
  const me = await db.customer.findUnique({ where: { id: c.id }, select: { firstName: true, lastName: true } });
  const title = `${TOPIC_HE[topic]} מ${[me?.firstName, me?.lastName].filter(Boolean).join(" ") || "לקוח"}`;
  await db.notification.create({ data: { businessId: c.businessId, kind: "support", level: topic === "problem" ? "warn" : "info", title, body: message.slice(0, 140), link: "/support", entityId: r.id, dedupeKey: `support:${r.id}` } }).catch(() => null);
  const owners = await db.user.findMany({ where: { businessId: c.businessId, isActive: true, role: { in: ["OWNER", "MANAGER"] } }, select: { id: true } });
  await sendPush(c.businessId, owners.map((o) => o.id), { title, body: message.slice(0, 100), url: "/support", tag: `support-${r.id}` }).catch((e) => logger.warn("support.push_failed", { err: String(e) }));
  return { id: r.id };
}

export async function closeSupportByCustomer(c: Cust, id: unknown) {
  if (typeof id !== "string") throw new SupportError("not_found");
  const r = await db.supportRequest.updateMany({ where: { id, customerId: c.id, status: { in: ["OPEN", "ANSWERED"] } }, data: { status: "CLOSED", closedAt: new Date() } });
  if (!r.count) throw new SupportError("not_found");
}

export async function supportFor(customerId: string) {
  const rows = await db.supportRequest.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, take: 10 });
  return rows.map((r) => ({ id: r.id, topic: r.topic, message: r.message, status: r.status, answer: r.answer, answeredAt: r.answeredAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString().slice(0, 10) }));
}

export async function answerSupport(businessId: string, id: unknown, answer: unknown) {
  const text = typeof answer === "string" ? answer.trim().slice(0, 1500) : "";
  if (typeof id !== "string" || !text) throw new SupportError("answer");
  const r = await db.supportRequest.updateMany({ where: { id, businessId }, data: { answer: text, status: "ANSWERED", answeredAt: new Date() } });
  if (!r.count) throw new SupportError("not_found");
}

export async function setSupportStatus(businessId: string, id: unknown, status: unknown) {
  if (typeof id !== "string" || !["OPEN", "ANSWERED", "CLOSED"].includes(status as string)) throw new SupportError("not_found");
  const r = await db.supportRequest.updateMany({ where: { id, businessId }, data: { status: status as string, closedAt: status === "CLOSED" ? new Date() : null } });
  if (!r.count) throw new SupportError("not_found");
}

export async function supportAdmin(businessId: string) {
  return db.supportRequest.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 200 }).then(async (rows) => {
    const rank: Record<string, number> = { OPEN: 0, ANSWERED: 1, CLOSED: 2 };
    rows.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
    const customers = await db.customer.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.customerId))] } }, select: { id: true, firstName: true, lastName: true, phone: true } });
    const cm = new Map(customers.map((c) => [c.id, c]));
    return rows.map((r) => ({ ...r, customer: cm.get(r.customerId) ?? null }));
  });
}

/** The customer opened their notification center — the unread counter starts again from now. */
export async function markNotificationsSeen(c: Cust) {
  const at = new Date();
  await db.customer.update({ where: { id: c.id }, data: { notifSeenAt: at } });
  return at.toISOString();
}
