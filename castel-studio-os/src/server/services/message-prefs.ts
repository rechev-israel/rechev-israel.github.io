import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";

/** What the customer wants to receive. Opting in to marketing here is an explicit choice; opting out stops it at once. */
export const PREF_KEYS = ["reminders", "rebook", "birthday", "review"] as const;
type C = { id: string; businessId: string };

export async function getMessagePrefs(c: C) {
  const row = await db.customer.findUniqueOrThrow({ where: { id: c.id }, select: { messagePrefs: true, marketingConsentWhatsapp: true } });
  const p = (row.messagePrefs ?? {}) as Record<string, unknown>;
  return { prefs: Object.fromEntries(PREF_KEYS.map((k) => [k, p[k] !== false])), marketing: row.marketingConsentWhatsapp === "OPTED_IN" };
}
export async function saveMessagePrefs(c: C, input: { prefs?: unknown; marketing?: unknown }) {
  const cur = await getMessagePrefs(c), p = (input.prefs && typeof input.prefs === "object" ? input.prefs : {}) as Record<string, unknown>;
  const prefs = Object.fromEntries(PREF_KEYS.map((k) => [k, typeof p[k] === "boolean" ? p[k] : cur.prefs[k]]));
  const m = typeof input.marketing === "boolean" && input.marketing !== cur.marketing ? input.marketing : null;
  // Turning marketing off returns to "not agreed" (service messages about booked appointments still arrive); "OPTED_OUT" would block those too.
  await db.customer.update({ where: { id: c.id }, data: { messagePrefs: prefs as Prisma.InputJsonValue, ...(m === null ? {} : { marketingConsentWhatsapp: m ? "OPTED_IN" : "UNKNOWN", marketingConsentSms: m ? "OPTED_IN" : "UNKNOWN", consentUpdatedAt: new Date() }) } });
  await audit({ businessId: c.businessId, userId: null, action: "customer.message_prefs", entityType: "Customer", entityId: c.id, metadata: { prefs, marketing: m ?? cur.marketing } });
  return getMessagePrefs(c);
}
