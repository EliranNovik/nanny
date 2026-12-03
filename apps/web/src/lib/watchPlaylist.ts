export type WatchVideo = {
  url: string;
  label: string;
};

type CompactVideo = { u?: string; p?: string; t?: string };
type WatchPayload = { v: CompactVideo[]; i?: number };

const ASSETS_MARKER = "/storage/v1/object/public/engagement-email-assets/";

const ALLOWED_HOST_RE =
  /(^|\.)supabase\.co$|(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)tebnu\.com$/i;

function isAllowedVideoUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (!ALLOWED_HOST_RE.test(u.hostname)) return false;
    if (u.hostname.includes("supabase.co")) {
      return u.pathname.includes("/engagement-email-assets/");
    }
    return true;
  } catch {
    return false;
  }
}

function expandItem(
  item: CompactVideo,
  assetHost?: string,
): WatchVideo | null {
  const title = item.t?.trim() || "Watch video";
  if (item.p?.trim()) {
    const host = assetHost || "https://vpdlhlxvhoiyoetugsfx.supabase.co";
    const path = item.p
      .trim()
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
    const url = `${host}${ASSETS_MARKER}${path}`;
    return isAllowedVideoUrl(url) ? { url, label: title } : null;
  }
  if (item.u?.trim()) {
    const url = item.u.trim();
    return isAllowedVideoUrl(url) ? { url, label: title } : null;
  }
  return null;
}

function inferAssetHost(items: CompactVideo[]): string | undefined {
  for (const item of items) {
    if (!item.u) continue;
    try {
      const u = new URL(item.u);
      if (u.pathname.includes(ASSETS_MARKER)) return u.origin;
    } catch {
      // continue
    }
  }
  return undefined;
}

function base64UrlToJson(encoded: string): unknown {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + "=".repeat(padLen);
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function jsonToBase64Url(value: unknown): string {
  const json = JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function encodeWatchPlaylist(
  videos: WatchVideo[],
  startIndex = 0,
): string {
  const cleaned = videos
    .map((v) => ({
      url: v.url.trim(),
      label: (v.label || "Watch video").trim() || "Watch video",
    }))
    .filter((v) => v.url);
  const index = Math.max(0, Math.min(startIndex, Math.max(cleaned.length - 1, 0)));
  const payload: WatchPayload = {
    v: cleaned.map((item) => {
      try {
        const u = new URL(item.url);
        const idx = u.pathname.indexOf(ASSETS_MARKER);
        if (idx !== -1) {
          return {
            p: decodeURIComponent(u.pathname.slice(idx + ASSETS_MARKER.length)),
            t: item.label === "Watch video" ? undefined : item.label,
          };
        }
      } catch {
        // fall through
      }
      return {
        u: item.url,
        t: item.label === "Watch video" ? undefined : item.label,
      };
    }),
    i: index,
  };
  return jsonToBase64Url(payload);
}

/** Opens /watch which resolves to the correct /stories/:slug from the library. */
export function watchCompatStoryHref(
  video: WatchVideo,
  peers: WatchVideo[] = [video],
): string {
  const list = peers.some((p) => p.url === video.url) ? peers : [video, ...peers];
  const startIndex = Math.max(
    0,
    list.findIndex((p) => p.url === video.url),
  );
  return `/watch?p=${encodeWatchPlaylist(list, startIndex)}`;
}

export function decodeWatchPlaylist(encoded: string): {
  videos: WatchVideo[];
  startIndex: number;
} | null {
  try {
    const parsed = base64UrlToJson(encoded) as WatchPayload;
    if (!parsed?.v || !Array.isArray(parsed.v) || !parsed.v.length) return null;
    const host = inferAssetHost(parsed.v);
    const videos = parsed.v
      .map((item) => expandItem(item, host))
      .filter((x): x is WatchVideo => Boolean(x));
    if (!videos.length) return null;
    const startIndex = Math.max(
      0,
      Math.min(Number(parsed.i) || 0, videos.length - 1),
    );
    return { videos, startIndex };
  } catch {
    return null;
  }
}

export function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").split("/")[0] || null;
    }
    if (u.hostname.includes("youtube.com")) {
      return (
        u.searchParams.get("v") ||
        u.pathname.match(/\/(?:embed|shorts)\/([^/]+)/)?.[1] ||
        null
      );
    }
  } catch {
    return null;
  }
  return null;
}

export function fileVideoPosterUrl(url: string): string | null {
  if (!/\.(mp4|webm|mov)(\?|$)/i.test(url)) return null;
  try {
    const u = new URL(url);
    u.search = "";
    u.hash = "";
    // Prefer full-frame companion (matches video aspect); `.jpg` is the legacy alias
    return `${u.toString()}.frame.jpg`;
  } catch {
    return `${url.split("?")[0].split("#")[0]}.frame.jpg`;
  }
}

export function fileVideoLegacyPosterUrl(url: string): string | null {
  if (!/\.(mp4|webm|mov)(\?|$)/i.test(url)) return null;
  try {
    const u = new URL(url);
    u.search = "";
    u.hash = "";
    return `${u.toString()}.jpg`;
  } catch {
    return `${url.split("?")[0].split("#")[0]}.jpg`;
  }
}

export function posterForWatchVideo(video: WatchVideo): string | null {
  const yt = youtubeIdFromUrl(video.url);
  if (yt) {
    // Shorts are portrait; standard watch URLs are landscape
    if (/\/shorts\//i.test(video.url)) {
      return `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
    }
    return `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
  }
  return fileVideoPosterUrl(video.url);
}
