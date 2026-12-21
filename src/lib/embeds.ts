export type Embed = {
  provider: string;
  /** The iframe address — always rebuilt here on a known host, never the pasted text. */
  src: string;
  /** CSS aspect-ratio ("16 / 9"), or undefined when the player has a fixed height instead. */
  ratio?: string;
  height?: number;
  /** Upright video (Shorts): drawn narrower so it doesn't tower over the page. */
  portrait?: boolean;
};

export const SUPPORTED_EMBEDS = "YouTube, Vimeo, Spotify, SoundCloud, Loom or Figma";

const YT_ID = /^[\w-]{11}$/;

/** "90", "1m30s", "1h2m3s" → seconds. */
function seconds(raw: string | null): number | undefined {
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) return Number(raw) || undefined;
  const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return undefined;
  const total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return total || undefined;
}

/**
 * Turns whatever was pasted — a normal page link, a share link, or a whole `<iframe>` embed
 * snippet — into a safe embed, or null if it isn't a link we know how to embed.
 */
export function parseEmbed(input: string): Embed | null {
  let text = (input ?? "").trim();
  if (!text) return null;

  const iframeSrc = text.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  if (iframeSrc) text = iframeSrc[1].replace(/&amp;/g, "&");

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;

  // ---- YouTube ----
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
    let id: string | undefined;
    let portrait = false;
    if (host === "youtu.be") id = parts[0];
    else if (parts[0] === "watch") id = q.get("v") ?? undefined;
    else if (parts[0] === "shorts") {
      id = parts[1];
      portrait = true;
    } else if (parts[0] === "embed" || parts[0] === "live" || parts[0] === "v") id = parts[1];

    if (id && YT_ID.test(id)) {
      const start = seconds(q.get("t") ?? q.get("start"));
      const params = new URLSearchParams({ rel: "0", modestbranding: "1" });
      if (start) params.set("start", String(start));
      return {
        provider: "YouTube",
        src: `https://www.youtube-nocookie.com/embed/${id}?${params}`,
        ratio: portrait ? "9 / 16" : "16 / 9",
        portrait,
      };
    }
    const list = q.get("list");
    if ((parts[0] === "playlist" || parts[0] === "embed") && list && /^[\w-]+$/.test(list)) {
      return {
        provider: "YouTube",
        src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`,
        ratio: "16 / 9",
      };
    }
    return null;
  }

  // ---- Vimeo ----
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const idIndex = parts.findIndex((p) => /^\d{5,}$/.test(p));
    if (idIndex === -1) return null;
    const id = parts[idIndex];
    // Unlisted videos carry a privacy hash: /ID/HASH or ?h=HASH.
    const hash = [q.get("h"), parts[idIndex + 1]].find((h) => h && /^[a-f0-9]{6,}$/i.test(h));
    const params = new URLSearchParams({ dnt: "1" });
    if (hash) params.set("h", hash);
    return {
      provider: "Vimeo",
      src: `https://player.vimeo.com/video/${id}?${params}`,
      ratio: "16 / 9",
    };
  }

  // ---- Spotify ----
  if (host === "open.spotify.com") {
    const rest = parts[0]?.startsWith("intl-") ? parts.slice(1) : parts;
    if (rest[0] === "embed") rest.shift();
    const [kind, id] = rest;
    if (
      ["track", "album", "playlist", "episode", "show", "artist"].includes(kind ?? "") &&
      id &&
      /^[A-Za-z0-9]{10,30}$/.test(id)
    ) {
      return {
        provider: "Spotify",
        src: `https://open.spotify.com/embed/${kind}/${id}`,
        height: kind === "track" || kind === "episode" ? 152 : 352,
      };
    }
    return null;
  }

  // ---- SoundCloud ----
  if (host === "soundcloud.com" || host === "w.soundcloud.com") {
    let target = `https://soundcloud.com${url.pathname}`;
    if (host === "w.soundcloud.com") {
      const inner = q.get("url");
      try {
        const u = new URL(inner ?? "");
        if (u.hostname.replace(/^www\./, "") !== "soundcloud.com" && u.hostname !== "api.soundcloud.com") return null;
        target = inner!;
      } catch {
        return null;
      }
    } else if (parts.length < 2) {
      return null;
    }
    const isSet = target.includes("/sets/") || target.includes("/playlists/");
    const params = new URLSearchParams({
      url: target,
      color: "#d7ff3f",
      visual: isSet ? "true" : "false",
      hide_related: "true",
    });
    return {
      provider: "SoundCloud",
      src: `https://w.soundcloud.com/player/?${params}`,
      height: isSet ? 300 : 166,
    };
  }

  // ---- Loom ----
  if (host === "loom.com") {
    const id = parts[0] === "share" || parts[0] === "embed" ? parts[1] : undefined;
    if (id && /^[a-f0-9]{32}$/i.test(id)) {
      return { provider: "Loom", src: `https://www.loom.com/embed/${id}`, ratio: "16 / 9" };
    }
    return null;
  }

  // ---- Figma ----
  if (host === "figma.com" || host === "embed.figma.com") {
    const kind = parts[0];
    if (
      ["file", "design", "proto", "board", "slides", "deck"].includes(kind ?? "") &&
      parts[1] &&
      /^[A-Za-z0-9]+$/.test(parts[1])
    ) {
      const params = new URLSearchParams(url.search);
      params.set("embed-host", "share");
      const name = parts[2] ? `/${encodeURIComponent(parts[2])}` : "";
      return {
        provider: "Figma",
        src: `https://embed.figma.com/${kind}/${parts[1]}${name}?${params}`,
        ratio: "16 / 10",
      };
    }
    return null;
  }

  return null;
}
