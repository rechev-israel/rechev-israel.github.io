"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { SiteError, deleteLook, getSiteContent, importExistingLooks, saveLook, saveSiteContent } from "@/server/services/site";
import type { ActionState } from "@/lib/validation";
import { runAction } from "./util";

const MSG: Record<string, string> = {
  not_found: "הפריט לא נמצא.", name: "נא לכתוב שם לתספורת.", service: "השירות לא קיים או כבוי.", video: "קישור הסרטון צריך להתחיל ב-https.", too_many: "אפשר עד 6 תמונות לתספורת.",
  bad_media: "הקובץ אינו תמונה נתמכת.", too_large: "התמונה גדולה מדי.", no_image: "כדי להציג באתר צריך לפחות תמונה אחת.",
};
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const on = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "1";
const wrap = (path: string, fn: (u: Awaited<ReturnType<typeof requireUser>>) => Promise<string>) => runAction(async () => {
  const user = await requireUser("site.edit");
  try { const message = await fn(user); revalidatePath(path); return { ok: true, message }; }
  catch (e) { if (e instanceof SiteError) return { error: MSG[e.message] ?? "הפעולה נכשלה." }; throw e; }
});

export async function saveLookAction(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return wrap("/gallery", async (u) => {
    const l = await saveLook(u.businessId, {
      id: id ?? undefined, nameHe: s(fd, "nameHe"), nameEn: s(fd, "nameEn"), descriptionHe: s(fd, "descriptionHe"), descriptionEn: s(fd, "descriptionEn"), category: s(fd, "category"),
      serviceId: s(fd, "serviceId"), videoUrl: s(fd, "videoUrl"), sortOrder: Number(s(fd, "sortOrder")) || 0, active: on(fd, "active"), addImage: s(fd, "media") || undefined,
    });
    await audit({ businessId: u.businessId, userId: u.id, action: id ? "gallery.update" : "gallery.create", entityType: "GalleryLook", entityId: l.id });
    return l.active ? "נשמר ומוצג באתר ✓" : "נשמר, עדיין לא מוצג באתר ✓";
  });
}
export async function lookCommandAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return wrap("/gallery", async (u) => {
    const [op, id, ref] = s(fd, "op").split("|");
    if (op === "import") { const n = await importExistingLooks(u.businessId); await audit({ businessId: u.businessId, userId: u.id, action: "gallery.import", entityType: "GalleryLook", metadata: { n } }); return n ? `נוספו ${n} עבודות ✓` : "כל העבודות כבר כאן."; }
    if (op === "delete") { await deleteLook(u.businessId, id); await audit({ businessId: u.businessId, userId: u.id, action: "gallery.delete", entityType: "GalleryLook", entityId: id }); return "נמחק ✓"; }
    if (op === "rmimg") { await saveLook(u.businessId, { id, removeImage: ref }); return "התמונה הוסרה ✓"; }
    return "";
  });
}

export async function saveSiteSectionAction(section: "banner" | "offers" | "hero" | "academy" | "mirror", _: ActionState, fd: FormData): Promise<ActionState> {
  return wrap("/website", async (u) => {
    const g = (k: string) => s(fd, k);
    const value = section === "banner" ? { on: on(fd, "on"), he: g("he"), en: g("en"), href: g("href"), from: g("from"), until: g("until") }
      : section === "offers" ? Array.from({ length: 3 }, (_x, i) => ({ on: on(fd, `on${i}`), titleHe: g(`titleHe${i}`), titleEn: g(`titleEn${i}`), textHe: g(`textHe${i}`), textEn: g(`textEn${i}`), until: g(`until${i}`) })).filter((o) => o.titleHe)
      : section === "hero" ? { shopHe: g("shopHe"), shopEn: g("shopEn"), academyHe: g("academyHe"), academyEn: g("academyEn") }
      : section === "academy" ? { showNext: on(fd, "showNext"), showSeats: on(fd, "showSeats"), videoUrl: g("videoUrl"), equipmentHe: g("equipmentHe"), equipmentEn: g("equipmentEn"), paymentHe: g("paymentHe"), paymentEn: g("paymentEn") }
      : { ...(await getSiteContent(u.businessId)).mirror, enabled: on(fd, "enabled"), perVisitor: g("perVisitor"), daily: g("daily"), monthly: g("monthly"), costAgorot: Math.round(Number(g("costIls") || 0) * 100), keepHours: g("keepHours") };
    await saveSiteContent(u.businessId, section, value);
    await audit({ businessId: u.businessId, userId: u.id, action: `website.${section}`, entityType: "SiteContent", entityId: u.businessId });
    return "נשמר ✓ האתר מתעדכן תוך דקה.";
  });
}
