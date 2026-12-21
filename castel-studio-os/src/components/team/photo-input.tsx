"use client";
import * as React from "react";

/** Picks a photo, crops it to a centred square and shrinks it to 480px JPEG in the browser (fast on mobile data). */
export function StaffPhotoInput({ label }: { label: string }) {
  const [value, setValue] = React.useState("");
  const [err, setErr] = React.useState("");
  async function pick(f: File | undefined) {
    setErr(""); setValue("");
    if (!f) return;
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); }).catch(() => null);
    if (!img) { setErr("לא ניתן לקרוא את התמונה"); return; }
    const side = Math.min(img.naturalWidth, img.naturalHeight), out = Math.min(480, side);
    const c = document.createElement("canvas"); c.width = out; c.height = out;
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    let q = 0.86, url = c.toDataURL("image/jpeg", q);
    while (url.length > 700_000 && q > 0.4) { q -= 0.12; url = c.toDataURL("image/jpeg", q); }
    setValue(url);
  }
  return (
    <div className="space-y-2">
      <label className="block text-sm">{label}
        <input type="file" accept="image/jpeg,image/png,image/webp" required={!value} onChange={(e) => pick(e.target.files?.[0])} className="mt-1 block w-full text-sm" />
      </label>
      <input type="hidden" name="photo" value={value} />
      {err && <p className="text-xs text-danger">{err}</p>}
      {value && <img src={value} alt="" className="h-24 w-24 rounded-full object-cover" />}
    </div>
  );
}
