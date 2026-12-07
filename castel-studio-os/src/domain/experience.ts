import { z } from "zod";

/**
 * MY CASTEL programs. Every program is OFF by default: nothing is promised to customers
 * until the owner turns it on and writes the reward in their own words.
 */
const text = (max: number) => z.string().trim().max(max).catch("");
export const ClubSettings = z.object({
  enabled: z.boolean().catch(false),
  visitsRequired: z.coerce.number().int().min(2).max(100).catch(10),
  rewardLabel: text(80),
  /// free_service | discount_percent | discount_amount | gift
  rewardType: z.enum(["free_service", "discount_percent", "discount_amount", "gift"]).catch("free_service"),
  rewardValue: z.coerce.number().min(0).max(10000).catch(0),
  premiumQualifies: z.boolean().catch(false),
  expiryDays: z.coerce.number().int().min(0).max(3650).catch(0), // 0 = never expires
  conditions: text(300),
});
export const VipSettings = z.object({
  enabled: z.boolean().catch(false),
  autoEnabled: z.boolean().catch(false),
  autoMinVisits: z.coerce.number().int().min(1).max(500).catch(20),
  benefits: z.array(z.string().trim().max(120)).max(8).catch([]),
  announcement: text(400),
  waitlistPriority: z.boolean().catch(true),
  /** VIP early access: VIP members (recognised by their device) can book this many days beyond the public booking window. 0 = off. */
  earlyAccessDays: z.coerce.number().int().min(0).max(30).catch(0),
});
export const ReferralSettings = z.object({
  enabled: z.boolean().catch(false),
  referrerRewardLabel: text(80),
  friendRewardLabel: text(80),
  bothBenefit: z.boolean().catch(false),
  minCompleted: z.coerce.number().int().min(1).max(10).catch(1),
  maxPerCustomer: z.coerce.number().int().min(1).max(100).catch(10),
  expiryDays: z.coerce.number().int().min(0).max(3650).catch(0),
  conditions: text(300),
});
export const ReminderSettings = z.object({
  enabled: z.boolean().catch(false),
  h24: z.boolean().catch(true),
  h2: z.boolean().catch(false),
});
export type Club = z.infer<typeof ClubSettings>;
export type Vip = z.infer<typeof VipSettings>;
export type ReferralCfg = z.infer<typeof ReferralSettings>;
export type Reminders = z.infer<typeof ReminderSettings>;
export const parseClub = (v: unknown) => ClubSettings.parse(v ?? {});
export const parseVip = (v: unknown) => VipSettings.parse(v ?? {});
export const parseReferral = (v: unknown) => ReferralSettings.parse(v ?? {});
export const parseReminders = (v: unknown) => ReminderSettings.parse(v ?? {});

/**
 * Visits that count for CASTEL CLUB: completed only (never cancelled / no-show), at most one per calendar day
 * (a duplicate booking can't earn twice), premium appointments only when the owner allows it.
 */
export function qualifyingVisits(appts: { status: string; dayKey: string; premium: boolean }[], club: Pick<Club, "premiumQualifies">) {
  const days = new Set<string>();
  for (const a of appts) if (a.status === "COMPLETED" && (club.premiumQualifies || !a.premium)) days.add(a.dayKey);
  return days.size;
}

/** Where the customer stands: rewards earned so far (cycles) and progress inside the current card. */
export function clubProgress(visits: number, visitsRequired: number) {
  const cycles = Math.floor(visits / visitsRequired);
  const inCard = visits - cycles * visitsRequired;
  return { cycles, inCard, remaining: visitsRequired - inCard, required: visitsRequired };
}

export function rewardText(c: Pick<Club, "rewardLabel" | "rewardType" | "rewardValue">, he = true) {
  if (c.rewardLabel) return c.rewardLabel;
  switch (c.rewardType) {
    case "discount_percent": return he ? `${c.rewardValue}% הנחה על תספורת` : `${c.rewardValue}% off a haircut`;
    case "discount_amount": return he ? `₪${c.rewardValue} הנחה` : `₪${c.rewardValue} off`;
    case "gift": return he ? "מתנה מהמספרה" : "A gift from the shop";
    default: return he ? "תספורת חינם" : "A free haircut";
  }
}

/** Friendly, unambiguous referral codes (no 0/O/1/I). */
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeReferralCode(rand: (n: number) => number = (n) => Math.floor(Math.random() * n)) {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHA[rand(ALPHA.length)];
  return `IL-${s}`; // new codes carry the il.cutzz prefix; existing CS- codes stay valid
}
export const isReferralCode = (v: unknown): v is string => typeof v === "string" && /^(?:IL|CS)-[A-HJ-NP-Z2-9]{6}$/.test(v);

/** A slot fits a waitlist request when it starts inside the customer's time range. */
export const fitsWindow = (startMin: number, fromMin: number, toMin: number) => startMin >= fromMin && startMin < toMin;

// ───────── Surprise after a completed visit (owner-defined benefits; free; assigned on the server) ─────────
export const SurpriseSettings = z.object({
  enabled: z.boolean().catch(false),
  /// Owner-approved benefits. weight = how often it comes up relative to the others.
  rewards: z.array(z.object({ label: z.string().trim().min(1).max(80), weight: z.coerce.number().int().min(1).max(100).catch(1) })).max(10).catch([]),
  windowDays: z.coerce.number().int().min(1).max(60).catch(14), // completed within the last N days
  expiryDays: z.coerce.number().int().min(0).max(3650).catch(30),
  terms: text(300),
});
export type Surprise = z.infer<typeof SurpriseSettings>;
export const parseSurprise = (v: unknown) => SurpriseSettings.parse(v ?? {});
/** Weighted pick of one owner-approved benefit. r ∈ [0,1). */
export function pickSurprise(rewards: { label: string; weight: number }[], r = Math.random()) {
  const total = rewards.reduce((s, x) => s + x.weight, 0);
  if (!total) return null;
  let at = r * total;
  for (const x of rewards) { if (at < x.weight) return x.label; at -= x.weight; }
  return rewards[rewards.length - 1].label;
}

// ───────── Gift cards (manual payment: the owner confirms; no online checkout) ─────────
export const GiftSettings = z.object({
  enabled: z.boolean().catch(false),
  amounts: z.array(z.coerce.number().int().min(20).max(5000)).max(8).catch([100, 150, 200]),
  allowServices: z.boolean().catch(true),
  expiryMonths: z.coerce.number().int().min(0).max(60).catch(12), // 0 = no expiry
  payNote: text(300),
  terms: text(400),
});
export type Gifts = z.infer<typeof GiftSettings>;
export const parseGifts = (v: unknown) => GiftSettings.parse(v ?? {});
export function makeGiftCode(rand: (n: number) => number = (n) => Math.floor(Math.random() * n)) {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHA[rand(ALPHA.length)];
  return `GIFT-${s.slice(0, 4)}-${s.slice(4)}`;
}
export const isGiftCode = (v: unknown): v is string => typeof v === "string" && /^GIFT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(v);

// ───────── Live appointment status (real data only) ─────────
export type LiveState = "pending" | "confirmed" | "soon" | "delay" | "ready" | "completed" | "cancelled" | "no_show";
/**
 * What the customer sees. "delay" / "ready" appear only when the shop set them today for this appointment;
 * "soon" = confirmed and starting within 2 hours. Nothing is guessed.
 */
export function liveState(a: { status: string; startsAt: Date; endsAt: Date; liveStatus?: string | null; liveUpdatedAt?: Date | null }, now = new Date()): LiveState {
  if (a.status === "CANCELLED") return "cancelled";
  if (a.status === "COMPLETED") return "completed";
  if (a.status === "NO_SHOW") return "no_show";
  const fresh = a.liveUpdatedAt && now.getTime() - a.liveUpdatedAt.getTime() < 12 * 3600_000 && now.getTime() < a.endsAt.getTime() + 3600_000;
  if (fresh && a.liveStatus === "ready") return "ready";
  if (fresh && a.liveStatus === "delay") return "delay";
  if (a.status === "SCHEDULED") return "pending";
  return a.startsAt.getTime() - now.getTime() <= 2 * 3600_000 ? "soon" : "confirmed";
}

/** Google Calendar "add event" link (UTC times, so the timezone is always right). */
export function googleCalendarUrl(e: { title: string; start: Date; end: Date; location?: string; details?: string }) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${f(e.start)}/${f(e.end)}`, ctz: "Asia/Jerusalem", ...(e.location ? { location: e.location } : {}), ...(e.details ? { details: e.details } : {}) });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
export const bookingRef = (id: string) => id.slice(-6).toUpperCase();

// ───────── CASTEL MODEL EXPERIENCE (hair-model applications) ─────────
export const ModelSettings = z.object({
  enabled: z.boolean().catch(false),
  holdHours: z.coerce.number().int().min(2).max(240).catch(48), // a pending request expires after N hours
  releaseOnReject: z.boolean().catch(true), // free the day again after a rejection
  disabledDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(200).catch([]),
  photoRetentionDays: z.coerce.number().int().min(1).max(365).catch(30), // photos of closed requests are deleted after N days
});
export type ModelCfg = z.infer<typeof ModelSettings>;
export const parseModel = (v: unknown) => ModelSettings.parse(v ?? {});
export const MODEL_SERVICE_REF = "auto:model";
export const MODEL_DURATION_MIN = 120;
/** Statuses that hold their day (one model per calendar day). */
export const MODEL_ACTIVE = ["PENDING_APPROVAL", "APPROVED"] as const;

// ───────── Recurring appointments ("תור קבוע") ─────────
export const RecurringSettings = z.object({
  enabled: z.boolean().catch(false),
  horizonWeeks: z.coerce.number().int().min(1).max(12).catch(4), // how far ahead visits are booked
  intervals: z.array(z.coerce.number().int().min(1).max(8)).min(1).max(4).catch([1, 2, 3, 4]),
  maxPerCustomer: z.coerce.number().int().min(1).max(3).catch(1),
});
export type RecurringCfg = z.infer<typeof RecurringSettings>;
export const parseRecurring = (v: unknown) => RecurringSettings.parse(v ?? {});
// ───────── Arrival (owner-entered text only — nothing invented) ─────────
const txt = (n: number) => z.string().trim().max(n).catch("");
export const ArrivalSettings = z.object({
  entranceHe: txt(300), entranceEn: txt(300), parkingHe: txt(300), parkingEn: txt(300), notesHe: txt(300), notesEn: txt(300),
  /** "אני בדרך" / "הגעתי למספרה" buttons on the customer's appointment */
  buttons: z.boolean().catch(true),
});
export type ArrivalCfg = z.infer<typeof ArrivalSettings>;
export const parseArrival = (v: unknown) => ArrivalSettings.parse(v ?? {});
/** Arrival buttons are offered only around the appointment itself (never days ahead). */
export const ON_THE_WAY_FROM_MIN = 180, CHECK_IN_FROM_MIN = 60;
export function arrivalWindow(a: { status: string; startsAt: Date; endsAt: Date }, now: number) {
  const active = a.status === "SCHEDULED" || a.status === "CONFIRMED";
  const s = a.startsAt.getTime(), e = a.endsAt.getTime();
  return { onTheWay: active && now >= s - ON_THE_WAY_FROM_MIN * 60_000 && now < e, checkIn: active && now >= s - CHECK_IN_FROM_MIN * 60_000 && now < e };
}

/** YYYY-MM-DD + n days (calendar arithmetic, no timezone drift). */
export function addDaysKey(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

// ───────── Loyalty: points, levels, birthday, comeback (all OFF and owner-written) ─────────
export const LEVEL_KEYS = ["silver", "gold", "black"] as const;
const Tier = z.object({ minVisits: z.coerce.number().int().min(0).max(1000).catch(0), benefits: z.array(z.string().trim().max(120)).max(6).catch([]) });
export const LoyaltySettings = z.object({
  pointsEnabled: z.boolean().catch(false),
  /** points per qualifying completed visit (one per day). 0 = no points. */
  pointsPerVisit: z.coerce.number().int().min(0).max(1000).catch(0),
  /** visits before this date don't earn points (empty = all completed visits) */
  pointsSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).catch(""),
  levelsEnabled: z.boolean().catch(false),
  /** minVisits 0 = this level is not configured (hidden) */
  levels: z.object({ silver: Tier.catch({ minVisits: 0, benefits: [] }), gold: Tier.catch({ minVisits: 0, benefits: [] }), black: Tier.catch({ minVisits: 0, benefits: [] }) }).catch({ silver: { minVisits: 0, benefits: [] }, gold: { minVisits: 0, benefits: [] }, black: { minVisits: 0, benefits: [] } }),
  birthdayEnabled: z.boolean().catch(false),
  /** empty = greeting only, no benefit */
  birthdayBenefit: text(120),
  birthdayWindowDays: z.coerce.number().int().min(0).max(31).catch(7),
  comebackEnabled: z.boolean().catch(false),
  comebackAfterDays: z.coerce.number().int().min(14).max(730).catch(60),
  comebackBenefit: text(120),
  rewardExpiryDays: z.coerce.number().int().min(0).max(3650).catch(30),
});
export type LoyaltyCfg = z.infer<typeof LoyaltySettings>;
export const parseLoyalty = (v: unknown) => LoyaltySettings.parse(v ?? {});

/** Current level from qualifying visits; only levels the owner configured (minVisits > 0) count. */
export function levelFor(visits: number, cfg: Pick<LoyaltyCfg, "levelsEnabled" | "levels">) {
  if (!cfg.levelsEnabled) return null;
  const tiers = LEVEL_KEYS.map((k) => ({ key: k, ...cfg.levels[k] })).filter((t) => t.minVisits > 0).sort((a, b) => a.minVisits - b.minVisits);
  if (!tiers.length) return null;
  let cur: (typeof tiers)[number] | null = null;
  for (const t of tiers) if (visits >= t.minVisits) cur = t;
  const next = tiers.find((t) => t.minVisits > visits) ?? null;
  return { current: cur ? { key: cur.key, benefits: cur.benefits } : null, next: next ? { key: next.key, minVisits: next.minVisits, remaining: next.minVisits - visits } : null, tiers: tiers.map((t) => ({ key: t.key, minVisits: t.minVisits })) };
}

/** Eligibility rule shared by offers, drops and challenges. */
export function eligible(rule: string, ctx: { vip: boolean; level: string | null; visits: number }) {
  if (!rule || rule === "all") return true;
  if (rule === "vip") return ctx.vip;
  if (rule.startsWith("level:")) { const order = ["silver", "gold", "black"]; const need = order.indexOf(rule.slice(6)); return need >= 0 && ctx.level != null && order.indexOf(ctx.level) >= need; }
  if (rule.startsWith("visits:")) return ctx.visits >= Number(rule.slice(7) || 0);
  return false;
}
