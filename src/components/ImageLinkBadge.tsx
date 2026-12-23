/** Marks an image as clickable, including on touch screens where there is no hover. */
export default function ImageLinkBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`rounded-full bg-bg/80 px-4 py-2 font-mono text-[11px] uppercase tracking-widest text-fg backdrop-blur-sm transition-colors group-hover:bg-accent group-hover:text-bg ${className}`}
    >
      Open <span aria-hidden>↗</span>
    </span>
  );
}
