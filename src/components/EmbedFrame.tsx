import type { Embed } from "@/lib/embeds";

/**
 * One third-party player. The address comes from parseEmbed (a fixed list of hosts), the
 * iframe is sandboxed, and it only loads when scrolled near, so a page full of embeds
 * doesn't pull in every provider's scripts up front.
 */
export default function EmbedFrame({ embed, title }: { embed: Embed; title: string }) {
  return (
    <div
      className="relative mx-auto w-full overflow-hidden rounded-2xl border border-border bg-bg-elevated"
      style={{
        aspectRatio: embed.ratio,
        height: embed.height,
        maxWidth: embed.portrait ? 360 : undefined,
      }}
    >
      <iframe
        src={embed.src}
        title={title}
        loading="lazy"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox allow-forms"
        className="absolute inset-0 h-full w-full border-0"
      />
    </div>
  );
}
