/**
 * Shown instantly on every tap between pages while the server prepares the real page,
 * so the app never looks frozen (Next.js prefetches this for every visible link).
 */
export default function Loading() {
  const bar = "rounded-lg bg-surface-2 animate-pulse";
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-5">
      <span className="sr-only">טוען…</span>
      <div className="space-y-2"><div className={`${bar} h-8 w-48`} /><div className={`${bar} h-4 w-72 max-w-full`} /></div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className={`${bar} h-24`} />)}</div>
      <div className={`${bar} h-64`} />
      <div className={`${bar} h-40`} />
    </div>
  );
}
