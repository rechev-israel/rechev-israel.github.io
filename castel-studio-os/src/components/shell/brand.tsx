/** The il.cutzz app logo (same artwork as the customer website). */
export function BrandMark({ size = 36 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/app-192.png" width={size} height={size} alt="" aria-hidden="true" className="rounded-[22%]" style={{ width: size, height: size }} />;
}

export function Wordmark({ sub }: { sub?: string }) {
  return (
    <div className="leading-tight">
      <div className="font-display text-[15px] font-bold tracking-[0.18em] gold-text">il.cutzz</div>
      {sub && <div className="text-[10px] uppercase tracking-[0.2em] text-muted">{sub}</div>}
    </div>
  );
}
