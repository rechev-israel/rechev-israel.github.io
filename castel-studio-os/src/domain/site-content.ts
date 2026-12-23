import { z } from "zod";

/** Owner-managed website content. Everything is off / empty until the owner fills it in. Only http(s) and same-site links are accepted. */
const txt = (n: number) => z.string().trim().max(n).catch("");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).catch("");
export const safeHref = (v: unknown) => (typeof v === "string" && /^(https:\/\/[^\s"'<>]+|\/[^\s"'<>/][^\s"'<>]*|\/)$/.test(v.trim()) ? v.trim().slice(0, 500) : "");
const href = z.unknown().transform(safeHref);
const int = (d: number, min: number, max: number) => z.coerce.number().int().min(min).max(max).catch(d);

export const siteContentSchema = z.object({
  banner: z.object({ on: z.boolean().catch(false), he: txt(160), en: txt(160), href, from: day, until: day }).catch({ on: false, he: "", en: "", href: "", from: "", until: "" }),
  offers: z.array(z.object({ on: z.boolean().catch(false), titleHe: txt(80), titleEn: txt(80), textHe: txt(300), textEn: txt(300), until: day })).max(6).catch([]),
  hero: z.object({ shopHe: txt(120), shopEn: txt(120), academyHe: txt(120), academyEn: txt(120) }).catch({ shopHe: "", shopEn: "", academyHe: "", academyEn: "" }),
  academy: z.object({
    showNext: z.boolean().catch(false), showSeats: z.boolean().catch(false), videoUrl: href,
    equipmentHe: txt(1500), equipmentEn: txt(1500), paymentHe: txt(800), paymentEn: txt(800),
  }).catch({ showNext: false, showSeats: false, videoUrl: "", equipmentHe: "", equipmentEn: "", paymentHe: "", paymentEn: "" }),
  mirror: z.object({
    enabled: z.boolean().catch(false), perVisitor: int(3, 1, 20), daily: int(20, 1, 500), monthly: int(200, 1, 10000), costAgorot: int(0, 0, 5000), keepHours: int(24, 1, 72),
  }).catch({ enabled: false, perVisitor: 3, daily: 20, monthly: 200, costAgorot: 0, keepHours: 24 }),
});
export type SiteContentData = z.infer<typeof siteContentSchema>;
export const parseSiteContent = (v: unknown): SiteContentData => {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return siteContentSchema.parse({ banner: o.banner ?? {}, offers: o.offers ?? [], hero: o.hero ?? {}, academy: o.academy ?? {}, mirror: o.mirror ?? {} });
};
/** Is a dated item visible on this day (YYYY-MM-DD)? */
export const liveOn = (x: { from?: string; until?: string }, today: string) => (!x.from || x.from <= today) && (!x.until || x.until >= today);

/** AI Mirror styles. The prompt text is fixed on the server; visitors only choose a key. */
export const MIRROR_STYLES = {
  "low-fade": { he: "פייד נמוך", en: "Low Fade", p: "a low fade: skin-to-short gradient that begins just above the ears, natural length kept on top" },
  "mid-fade": { he: "פייד בינוני", en: "Mid Fade", p: "a mid fade: gradient that begins halfway up the sides, clean transition, medium-short top" },
  "high-fade": { he: "פייד גבוה", en: "High Fade", p: "a high fade: gradient that begins high near the temples, strong contrast with the top" },
  "skin-fade": { he: "סקין פייד", en: "Skin Fade", p: "a skin (bald) fade: sides faded down to bare skin with a smooth gradient" },
  "taper-fade": { he: "טייפר", en: "Taper Fade", p: "a taper fade: only the sideburns and neckline are softly tapered, the rest of the sides stay fuller" },
  "buzz-cut": { he: "באז קאט", en: "Buzz Cut", p: "a buzz cut: very short, even clipper length all over the head" },
  "french-crop": { he: "פרנץ׳ קרופ", en: "French Crop", p: "a French crop: short top with a straight short fringe forward and short faded sides" },
  "textured-crop": { he: "קרופ טקסטורה", en: "Textured Crop", p: "a textured crop: choppy matte texture on top brushed forward with faded sides" },
  mullet: { he: "מולט", en: "Mullet", p: "a modern mullet: short faded sides, textured top, longer hair at the back of the neck" },
  "burst-fade": { he: "ברסט פייד", en: "Burst Fade", p: "a burst fade: a semicircular fade around the ear, longer hair kept at the back" },
  "hair-design": { he: "פנסים (עיצוב בשיער)", en: "Hair Design", p: "a mid fade with two clean, simple shaved design lines on the visible side" },
  "curly-taper": { he: "טייפר לשיער מתולתל", en: "Curly Taper", p: "a curly taper: natural defined curls on top with softly tapered sides and neckline" },
} as const;
export type MirrorStyle = keyof typeof MIRROR_STYLES;
export const mirrorPrompt = (s: MirrorStyle) =>
  `Edit only the hair on the head of the adult in this photo so they have ${MIRROR_STYLES[s].p}. Photorealistic barbershop result. ` +
  "Keep the person's identity exactly the same: face shape, facial features, skin tone and texture, eyes, expression, age, beard, ears, clothes, pose, camera angle, lighting and background must not change. " +
  "Keep the natural hair colour and hair type. Do not beautify, slim, retouch or relight. Do not add text, logos, accessories or other people.";
