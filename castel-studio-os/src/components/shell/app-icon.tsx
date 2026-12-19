import { readFileSync } from "node:fs";
import { join } from "node:path";

// Shared artwork for generated PNG icons (next/og ImageResponse): the il.cutzz logo from the customer website.
const load = (f: string) => `data:image/png;base64,${readFileSync(join(process.cwd(), "public", "brand", f)).toString("base64")}`;

export function AppIconArt({ size, maskable = false }: { size: number; maskable?: boolean }) {
  return (
    <div style={{ width: size, height: size, background: "#050506", display: "flex" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={load(maskable ? "app-maskable-512.png" : "app-512.png")} width={size} height={size} />
    </div>
  );
}
