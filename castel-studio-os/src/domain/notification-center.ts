/**
 * Notification center classification. Category and priority are derived from the existing
 * `kind` / `level` columns, so every notification ever written (including old rows) is
 * classified the same way without touching the code that creates them.
 */
export const NOTIF_CATEGORIES = ["bookings", "customers", "community", "money", "marketing", "system"] as const;
export type NotifCategory = (typeof NOTIF_CATEGORIES)[number];
export type NotifPriority = "urgent" | "high" | "normal" | "low";

const KINDS: Record<Exclude<NotifCategory, "system">, string[]> = {
  bookings: ["booking_created", "booking_pending", "booking_cancelled", "booking_rescheduled", "waitlist", "earlier", "transfer_request", "recurring", "on_the_way", "reminder", "schedule", "premium", "nextcut"],
  customers: ["review", "vip", "regular", "club", "reward", "referral", "gift_request", "consult", "consultation", "surprise", "model_application", "event"],
  community: ["community", "support"],
  money: ["shop", "report"],
  marketing: ["graphic", "voiceover", "automation", "ai_insight", "csv", "service"],
};

const KIND_TO_CAT = new Map<string, NotifCategory>(Object.entries(KINDS).flatMap(([c, ks]) => ks.map((k) => [k, c as NotifCategory])));

export function categoryOf(kind: string): NotifCategory {
  return KIND_TO_CAT.get(kind) ?? (kind.startsWith("booking") ? "bookings" : "system");
}

/** Kinds that need the owner's action soon rank above everything else. */
const URGENT = new Set(["booking_pending", "transfer_request", "support"]);
const HIGH = new Set(["booking_cancelled", "booking_rescheduled", "community", "gift_request", "model_application", "review"]);
const LOW = new Set(["ai_insight", "csv", "report", "graphic", "voiceover", "automation"]);

export function priorityOf(kind: string, level?: string | null): NotifPriority {
  if (URGENT.has(kind)) return "urgent";
  if (HIGH.has(kind) || level === "warn") return "high";
  if (LOW.has(kind)) return "low";
  return "normal";
}

export const PRIORITY_RANK: Record<NotifPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

/** Prisma `kind` filter selecting one category (system = everything not listed elsewhere). */
export function categoryKindFilter(cat: NotifCategory): { in: string[] } | { notIn: string[] } {
  if (cat === "system") return { notIn: [...KIND_TO_CAT.keys()] };
  return { in: KINDS[cat] };
}

/** Kind filter that excludes the given (muted) categories; null when nothing is muted. */
export function excludeCategories(muted: readonly string[]): { notIn: string[] } | { in: string[] } | null {
  const m = muted.filter((c): c is NotifCategory => (NOTIF_CATEGORIES as readonly string[]).includes(c));
  if (!m.length) return null;
  if (m.includes("system")) {
    // Keep only the listed kinds of the categories that are not muted.
    return { in: NOTIF_CATEGORIES.filter((c) => c !== "system" && !m.includes(c)).flatMap((c) => KINDS[c as Exclude<NotifCategory, "system">]) };
  }
  return { notIn: m.flatMap((c) => KINDS[c as Exclude<NotifCategory, "system">]) };
}

/** Day bucket key in Israel time: "today" | "yesterday" | YYYY-MM-DD. */
export function dayBucket(d: Date, now = new Date(), tz = "Asia/Jerusalem"): string {
  const f = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  const k = f(d);
  if (k === f(now)) return "today";
  if (k === f(new Date(now.getTime() - 86_400_000))) return "yesterday";
  return k;
}

/** Groups items (already ordered newest first) by day, keeping order. */
export function groupByDay<T extends { createdAt: Date }>(items: T[], now = new Date()): { key: string; items: T[] }[] {
  const out: { key: string; items: T[] }[] = [];
  for (const it of items) {
    const k = dayBucket(it.createdAt, now);
    const last = out[out.length - 1];
    if (last && last.key === k) last.items.push(it);
    else out.push({ key: k, items: [it] });
  }
  return out;
}
