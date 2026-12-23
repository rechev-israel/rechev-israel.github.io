/** Lesson video: YouTube / Vimeo open in a privacy-friendly player, direct files in a normal player, anything else as a link. */
export function LessonVideo({ url, label }: { url: string; label: string }) {
  const yt = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(url)?.[1], vm = /vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/.exec(url);
  const src = yt ? `https://www.youtube-nocookie.com/embed/${yt}` : vm ? `https://player.vimeo.com/video/${vm[1]}${vm[2] ? `?h=${vm[2]}` : ""}` : "";
  if (src) return <div className="aspect-video w-full overflow-hidden rounded-xl bg-black"><iframe src={src} title={label} className="h-full w-full" loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>;
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return <video src={url} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-black" />;
  return <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm text-gold underline">{label}</a>;
}
