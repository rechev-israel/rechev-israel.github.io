"use client";
import * as React from "react";

/** Picks a photo (resized in the browser to ≤1600px JPEG) or a short video (≤2.8MB) and stores it as a data URL. */
export function MediaInput({ name = "media", required, label, imagesOnly }: { name?: string; required?: boolean; label: string; imagesOnly?: boolean }) {
  const [value, setValue] = React.useState("");
  const [preview, setPreview] = React.useState<{ url: string; video: boolean } | null>(null);
  const [err, setErr] = React.useState("");
  async function pick(f: File | undefined) {
    setErr(""); setValue(""); setPreview(null);
    if (!f) return;
    if (f.type.startsWith("video/")) {
      if (f.size > 2_800_000) { setErr("הסרטון גדול מדי (עד 2.8MB) · Video too large"); return; }
      const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f); });
      setValue(url); setPreview({ url, video: true }); return;
    }
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); }).catch(() => null);
    if (!img) { setErr("לא ניתן לקרוא את התמונה · Could not read image"); return; }
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    let q = 0.86, url = c.toDataURL("image/jpeg", q);
    while (url.length > 1_900_000 && q > 0.4) { q -= 0.12; url = c.toDataURL("image/jpeg", q); }
    setValue(url); setPreview({ url, video: false });
  }
  return (
    <div className="space-y-2">
      <label className="block text-sm">{label}
        <input type="file" accept={imagesOnly ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,video/mp4,video/webm"} required={required && !value} onChange={(e) => pick(e.target.files?.[0])} className="mt-1 block w-full text-sm" />
      </label>
      <input type="hidden" name={name} value={value} />
      {err && <p className="text-xs text-danger">{err}</p>}
      {preview && (preview.video ? <video src={preview.url} className="h-32 rounded-lg" muted playsInline controls /> : <img src={preview.url} alt="" className="h-32 rounded-lg object-cover" />)}
    </div>
  );
}
