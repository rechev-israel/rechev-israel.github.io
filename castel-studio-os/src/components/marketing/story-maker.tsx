"use client";
import { useEffect, useRef, useState } from "react";

type Props = { times: string[]; closed: boolean; dateLabel: string; tomorrow: boolean; service: { name: string; price: number; durationMin: number }; fileDate: string };

const W = 1080, H = 1920, INK = "#F3F4F6";

/** Draws the story locally (canvas) — nothing is uploaded anywhere. */
function draw(c: HTMLCanvasElement, p: Props, logo: HTMLImageElement | null) {
  const x = c.getContext("2d")!;
  c.width = W; c.height = H;
  const bg = x.createRadialGradient(W / 2, 0, 50, W / 2, H * 0.3, H);
  bg.addColorStop(0, "#1b1e23"); bg.addColorStop(0.55, "#0a0b0d"); bg.addColorStop(1, "#050506");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "alphabetic";
  const font = (w: number, s: number, f = "Heebo, Arial, sans-serif") => `${w} ${s}px ${f}`;
  // brand: the same silver logo as the customer site
  if (logo?.complete && logo.naturalWidth) { const h = 270, w = (logo.naturalWidth / logo.naturalHeight) * h; x.drawImage(logo, (W - w) / 2, 70, w, h); }
  else { x.fillStyle = INK; x.font = font(300, 92, "Georgia, serif"); x.direction = "ltr"; x.fillText("il.cutzz", W / 2, 260); x.direction = "ltr"; }
  x.fillStyle = "rgba(226,230,236,.6)"; x.font = font(400, 30); x.fillText("BARBERSHOP · ASHKELON", W / 2, 375);
  x.direction = "rtl";
  // badge — only when there really is something to book
  if (p.times.length) {
  x.fillStyle = "rgba(74,222,128,.14)"; roundRect(x, W / 2 - 170, 425, 340, 70, 35); x.fill();
  x.fillStyle = "#4ade80"; x.beginPath(); x.arc(W / 2 + 120, 460, 11, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#bff5d2"; x.font = font(600, 34); x.fillText(p.tomorrow ? "פנוי מחר" : "פתוח לקביעה", W / 2 - 15, 472);
  }
  // title
  x.fillStyle = INK; x.font = font(300, 108); x.fillText((p.times.length ? "תורים פנויים " : "קביעת תור ") + (p.times.length ? (p.tomorrow ? "מחר" : "היום") : "אונליין"), W / 2, 630);
  x.fillStyle = "#C8CDD4"; x.font = font(400, 44); x.fillText(p.dateLabel, W / 2, 705);
  // times
  // up to 12 times, spread over the whole day (not only the first morning hours)
  const n = p.times.length, list = n <= 12 ? p.times : Array.from({ length: 12 }, (_, i) => p.times[Math.round((i * (n - 1)) / 11)]), extra = p.times.length - list.length;
  if (!list.length) {
    x.fillStyle = "rgba(226,230,236,.8)"; x.font = font(500, 52);
    x.fillText(p.closed ? (p.tomorrow ? "מחר סגור" : "היום סגור") : (p.tomorrow ? "מחר מלא" : "היום מלא"), W / 2, 900);
    x.font = font(400, 40); x.fillStyle = "rgba(226,230,236,.6)"; x.fillText("לתורים הקרובים בקישור", W / 2, 970);
  } else {
    const cols = 3, cw = 280, ch = 120, gap = 26, rows = Math.ceil(list.length / cols);
    const top = 790 + (4 - rows) * 40, left = (W - (cols * cw + (cols - 1) * gap)) / 2;
    list.forEach((tm, i) => {
      const r = Math.floor(i / cols), col = i % cols;
      const bx = W - left - (col + 1) * cw - col * gap, by = top + r * (ch + gap);
      x.fillStyle = "rgba(255,255,255,.05)"; roundRect(x, bx, by, cw, ch, 36); x.fill();
      x.strokeStyle = "rgba(200,205,212,.4)"; x.lineWidth = 3; roundRect(x, bx, by, cw, ch, 36); x.stroke();
      x.fillStyle = INK; x.font = font(500, 64); x.direction = "ltr"; x.fillText(tm, bx + cw / 2, by + ch / 2 + 22); x.direction = "rtl";
    });
    if (extra > 0) { x.fillStyle = "rgba(226,230,236,.6)"; x.font = font(400, 38); x.fillText(`ועוד ${extra} שעות פנויות`, W / 2, top + rows * (ch + gap) + 40); }
  }
  // service line
  x.fillStyle = "rgba(226,230,236,.75)"; x.font = font(400, 40);
  x.fillText(`${p.service.name} · ₪${p.service.price} · ${p.service.durationMin} דק׳`, W / 2, 1500);
  // CTA
  const g = x.createLinearGradient(0, 1570, 0, 1710); // brushed titanium, like the site buttons
  g.addColorStop(0, "#fbfcfd"); g.addColorStop(0.38, "#dde1e6"); g.addColorStop(0.52, "#b4bac3"); g.addColorStop(0.7, "#cfd4da"); g.addColorStop(1, "#f1f3f5");
  x.fillStyle = g; roundRect(x, 140, 1570, W - 280, 140, 70); x.fill();
  x.fillStyle = "#0a0b0d"; x.font = font(600, 56); x.fillText("קובעים בקישור ↑", W / 2, 1660);
  x.fillStyle = "rgba(226,230,236,.55)"; x.font = font(400, 34); x.direction = "ltr"; x.fillText("ilcutzz.com · Yericho 12/2, Ashkelon", W / 2, 1800);
}

function roundRect(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) {
  x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
}

export function StoryMaker(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const logo = new Image();
    const go = () => { if (ref.current) draw(ref.current, p, logo); };
    logo.onload = go; logo.src = "/brand/lockup-silver.png";
    go();
    if (document.fonts?.ready) document.fonts.ready.then(go).catch(() => {});
  }, [p]);
  const name = `il-cutzz-story-${p.fileDate}.png`;
  async function blob() { return new Promise<Blob | null>((r) => ref.current?.toBlob(r, "image/png")); }
  async function share() {
    const b = await blob(); if (!b) return;
    const file = new File([b], name, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] })) { try { await nav.share({ files: [file] }); return; } catch { /* cancelled */ } }
    download(b);
  }
  function download(b?: Blob | null) {
    const go = (bb: Blob) => { const u = URL.createObjectURL(bb); const a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); setMsg("הורד ✓"); };
    if (b) go(b); else blob().then((bb) => bb && go(bb));
  }
  return (
    <div className="flex flex-col gap-3">
      <canvas ref={ref} aria-label="תצוגה מקדימה של הסטורי" className="w-full rounded-2xl border border-white/10" style={{ aspectRatio: "9 / 16" }} />
      <div className="flex gap-2">
        <button type="button" onClick={share} className="h-11 flex-1 rounded-full bg-gold font-semibold text-black">שיתוף לסטורי</button>
        <button type="button" onClick={() => download()} className="h-11 flex-1 rounded-full border border-white/20">הורדה</button>
      </div>
      {msg ? <p className="text-center text-xs text-muted">{msg}</p> : null}
    </div>
  );
}
