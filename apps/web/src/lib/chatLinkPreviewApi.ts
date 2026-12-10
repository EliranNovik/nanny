import { getSupabaseSession } from "@/lib/supabase";
import {
  canonicalChatHref,
  extractFirstChatUrl,
  normalizeChatUrl,
} from "@/lib/linkifyMessageBody";

export type ChatLinkPreviewApiPayload = {
  ok: boolean;
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  /** Signed token for GET `/api/link-preview/image` (older clients may omit). */
  imageToken?: string | null;
  siteName: string | null;
  error?: string;
};

const CACHE_KEY = "chatLinkPreviews:v7";
const CACHE_LIMIT = 300;
const FETCH_TIMEOUT_MS = 4000;
const SOFT_FAIL_MS = 45_000;
const BOT_WALL =
  /cloudflare|captcha|just a moment|attention required|cf-browser|enable javascript|access denied/i;

const base = import.meta.env.DEV &&
  (!import.meta.env.VITE_API_BASE_URL?.trim() ||
    import.meta.env.VITE_API_BASE_URL.includes("localhost:4000") ||
    import.meta.env.VITE_API_BASE_URL.includes("127.0.0.1:4000"))
  ? ""
  : ((import.meta.env.VITE_API_BASE_URL || "http://localhost:4000") as string);

const memory = new Map<string, ChatLinkPreviewApiPayload>();
const inflight = new Map<string, Promise<ChatLinkPreviewApiPayload | null>>();
const softFailUntil = new Map<string, number>();
let cacheWriteTimer: number | null = null;

/** Same origin as the preview POST, so the thumbnail proxy works in dev and production. */
export function chatLinkPreviewImageUrl(token: string): string {
  return `${base}/api/link-preview/image?token=${encodeURIComponent(token)}`;
}

export function chatLinkPreviewKey(url: string): string {
  return canonicalChatHref(normalizeChatUrl(url));
}

function previewHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function youtubeVideoIdFromChatUrl(pageUrl: string): string | null {
  try {
    const u = new URL(pageUrl);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      const id = u.pathname.split("/").filter(Boolean)[0] || "";
      return /^[\w-]{6,}$/.test(id) ? id : null;
    }
    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube.com")
    ) {
      const fromQuery = u.searchParams.get("v") || "";
      if (/^[\w-]{6,}$/.test(fromQuery)) return fromQuery;
      const fromPath = u.pathname.match(
        /\/(?:embed|shorts|live|v)\/([\w-]{6,})/,
      );
      return fromPath?.[1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function chatLinkPreviewDefaultAspect(url: string): number {
  return youtubeVideoIdFromChatUrl(url) ? 4 / 3 : 1.6;
}

function isBotWall(preview: Pick<ChatLinkPreviewApiPayload, "title" | "description">) {
  return BOT_WALL.test(`${preview.title || ""} ${preview.description || ""}`);
}

export function chatLinkPreviewHasRealTitle(
  preview: Pick<ChatLinkPreviewApiPayload, "url" | "title"> | null | undefined,
): boolean {
  const title = (preview?.title || "").trim();
  if (!preview || !title || BOT_WALL.test(title)) return false;
  const host = previewHost(preview.url).toLowerCase();
  const lower = title.toLowerCase();
  if (lower === host || lower === `www.${host}` || lower === "youtube") return false;
  return true;
}

export function chatLinkPreviewHasRealImage(
  image: string | null | undefined,
): boolean {
  if (!image || !/^https?:\/\//i.test(image)) return false;
  return !/google\.com\/s2\/favicons|gstatic\.com\/favicon|\/favicon\.ico(?:$|\?)/i.test(
    image,
  );
}

export function isRichChatLinkPreview(
  preview: ChatLinkPreviewApiPayload | null | undefined,
): boolean {
  if (!preview || isBotWall(preview)) return false;
  return (
    chatLinkPreviewHasRealTitle(preview) ||
    chatLinkPreviewHasRealImage(preview.image)
  );
}

/** A preview we will not fetch again. YouTube needs the oEmbed title, not only the thumbnail. */
export function isSettledChatLinkPreview(
  preview: ChatLinkPreviewApiPayload | null | undefined,
): boolean {
  if (!isRichChatLinkPreview(preview) || !preview) return false;
  if (youtubeVideoIdFromChatUrl(preview.url)) {
    return (
      chatLinkPreviewHasRealTitle(preview) &&
      chatLinkPreviewHasRealImage(preview.image)
    );
  }
  return true;
}

function titleScore(preview: ChatLinkPreviewApiPayload | null | undefined): number {
  if (!preview) return 0;
  if (chatLinkPreviewHasRealTitle(preview)) return 3;
  const title = (preview.title || "").trim().toLowerCase();
  if (title === "youtube") return 1;
  return 0;
}

export function keepRicherChatLinkPreview(
  current: ChatLinkPreviewApiPayload | null | undefined,
  next: ChatLinkPreviewApiPayload | null | undefined,
): ChatLinkPreviewApiPayload | null {
  if (!next) return current ?? null;
  if (!current) return next;
  if (isBotWall(next) && !isBotWall(current)) return current;
  const useNextTitle = titleScore(next) >= titleScore(current);
  const useNextImage = chatLinkPreviewHasRealImage(next.image)
    ? true
    : !chatLinkPreviewHasRealImage(current.image);
  return {
    ok: true,
    url: next.url || current.url,
    title: useNextTitle ? next.title : current.title,
    description:
      next.description && !BOT_WALL.test(next.description)
        ? next.description
        : current.description,
    image: useNextImage ? next.image : current.image,
    imageToken: useNextImage
      ? (next.imageToken ?? null)
      : (current.imageToken ?? next.imageToken ?? null),
    siteName: next.siteName || current.siteName,
  };
}

/** First paint: Tebnu is fully hardcoded, YouTube has its poster, everything else is favicon + host. */
export function instantChatLinkStub(url: string): ChatLinkPreviewApiPayload {
  const key = chatLinkPreviewKey(url);
  let host = key;
  try {
    host = new URL(key).hostname.replace(/^www\./, "");
  } catch {
    host = key;
  }
  if (host === "tebnu.com" || host.endsWith(".tebnu.com")) {
    return {
      ok: true,
      url: key,
      title: "Tebnu – Your Helper for Home & Life",
      description:
        "Find trusted local helpers, discover community support, or offer your skills.",
      image: "https://www.tebnu.com/images/landing-hero-og-v3.jpg",
      imageToken: null,
      siteName: "tebnu.com",
    };
  }
  const youtubeId = youtubeVideoIdFromChatUrl(key);
  if (youtubeId) {
    return {
      ok: true,
      url: key,
      title: null,
      description: null,
      image: `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`,
      imageToken: null,
      siteName: "YouTube",
    };
  }
  return {
    ok: true,
    url: key,
    title: host,
    description: null,
    image: null,
    imageToken: null,
    siteName: host,
  };
}

function persistMemory() {
  if (typeof window === "undefined") return;
  if (cacheWriteTimer !== null) window.clearTimeout(cacheWriteTimer);
  cacheWriteTimer = window.setTimeout(() => {
    try {
      const rich = [...memory.entries()].filter(([, preview]) =>
        isSettledChatLinkPreview(preview),
      );
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify(rich.slice(-CACHE_LIMIT)),
      );
    } catch {
      // Cache persistence is optional.
    }
  }, 800);
}

function remember(key: string, preview: ChatLinkPreviewApiPayload | null) {
  if (!preview || !isRichChatLinkPreview(preview)) return;
  const previous = memory.get(key);
  const merged = keepRicherChatLinkPreview(previous, preview) ?? preview;
  memory.set(key, merged);
  if (isSettledChatLinkPreview(merged)) {
    softFailUntil.delete(key);
    persistMemory();
  }
}

function warmPreviewImage(preview: ChatLinkPreviewApiPayload | null) {
  if (!preview || typeof window === "undefined") return;
  const src = preview.imageToken
    ? chatLinkPreviewImageUrl(preview.imageToken)
    : preview.image;
  if (!src || !chatLinkPreviewHasRealImage(src)) return;
  const img = new Image();
  img.decoding = "async";
  img.src = src;
}

if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]") as Array<
      [string, ChatLinkPreviewApiPayload | null]
    >;
    saved.slice(-CACHE_LIMIT).forEach(([url, preview]) => {
      if (!preview || !isSettledChatLinkPreview(preview)) return;
      memory.set(chatLinkPreviewKey(url), preview);
    });
  } catch {
    // Ignore malformed or unavailable storage.
  }
}

/** Sync read. Cards use this for the first frame. */
export function getCachedChatLinkPreview(
  url: string,
): ChatLinkPreviewApiPayload | null {
  return memory.get(chatLinkPreviewKey(url)) ?? null;
}

async function getAccessTokenSafely(): Promise<string | null> {
  try {
    const { data } = await getSupabaseSession();
    return data.session?.access_token ?? null;
  } catch (error) {
    console.warn("[chat-link-preview] Session unavailable:", error);
    return null;
  }
}

async function fetchChatLinkPreviewUncached(
  key: string,
): Promise<ChatLinkPreviewApiPayload | null> {
  const stub = instantChatLinkStub(key);
  if (isSettledChatLinkPreview(stub)) return stub;

  const token = await getAccessTokenSafely();
  if (!token) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/link-preview`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: key }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const preview = (await res.json()) as ChatLinkPreviewApiPayload;
    if (!preview?.url && !preview?.title && !preview?.image) return null;
    const normalized: ChatLinkPreviewApiPayload = {
      ...preview,
      url: preview.url || key,
    };
    return isRichChatLinkPreview(normalized) ? normalized : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Resolved preview. A settled cache hit never hits the network.
 * In-flight calls for the same URL share one request; the resolved value stays in memory.
 */
export async function fetchChatLinkPreview(
  url: string,
): Promise<ChatLinkPreviewApiPayload | null> {
  const key = chatLinkPreviewKey(url);
  const cached = memory.get(key) ?? null;
  if (cached && isSettledChatLinkPreview(cached)) {
    warmPreviewImage(cached);
    return cached;
  }
  const pending = inflight.get(key);
  if (pending) return pending;
  if ((softFailUntil.get(key) ?? 0) > Date.now()) {
    return cached;
  }

  const request = fetchChatLinkPreviewUncached(key)
    .then((result) => {
      const merged = keepRicherChatLinkPreview(memory.get(key), result);
      if (merged && isRichChatLinkPreview(merged)) remember(key, merged);
      if (!merged || !isSettledChatLinkPreview(merged)) {
        softFailUntil.set(key, Date.now() + SOFT_FAIL_MS);
      }
      const stored = memory.get(key) ?? merged;
      warmPreviewImage(stored);
      return stored;
    })
    .catch(() => {
      softFailUntil.set(key, Date.now() + SOFT_FAIL_MS);
      return memory.get(key) ?? null;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
}

/** Extract the first URL in each text, dedupe, and fill memory + disk ahead of the bubble. */
export function prefetchChatLinkPreviews(
  texts: Array<string | null | undefined>,
) {
  const seen = new Set<string>();
  for (const text of texts) {
    const url = extractFirstChatUrl(text);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    void fetchChatLinkPreview(url);
  }
}
