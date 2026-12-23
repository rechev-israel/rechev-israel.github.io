/** Where an online booking came from (first-party, set by the customer site; never a personal identifier). */
export const CHANNELS = ["google-ads", "google-maps", "google", "instagram", "tiktok", "facebook", "whatsapp", "story", "link", "direct"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABEL: Record<Channel | "manual" | "unknown", { he: string; en: string }> = {
  "google-ads": { he: "גוגל ממומן (מודעות)", en: "Google Ads" },
  "google-maps": { he: "גוגל מפות / פרופיל העסק", en: "Google Maps / Business Profile" },
  google: { he: "חיפוש בגוגל", en: "Google search" },
  instagram: { he: "אינסטגרם", en: "Instagram" },
  tiktok: { he: "טיקטוק", en: "TikTok" },
  facebook: { he: "פייסבוק", en: "Facebook" },
  whatsapp: { he: "וואטסאפ", en: "WhatsApp" },
  story: { he: "סטורי תורים פנויים", en: "Free-slots story" },
  link: { he: "לינק בביו", en: "Link in bio" },
  direct: { he: "ישיר (הקלידו את הכתובת)", en: "Direct" },
  manual: { he: "נקבע במספרה / בטלפון", en: "Booked by the shop" },
  unknown: { he: "אונליין (מקור לא ידוע)", en: "Online (unknown source)" },
};

/** Whitelist only — anything else is dropped. */
export function normalizeChannel(v: unknown): Channel | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return (CHANNELS as readonly string[]).includes(s) ? (s as Channel) : null;
}

/** Bucket used in reports: online bookings by channel, everything entered by the shop as "manual". */
export function channelBucket(a: { source: string; channel: string | null }): Channel | "manual" | "unknown" {
  if (a.source !== "online") return "manual";
  return normalizeChannel(a.channel) ?? "unknown";
}
