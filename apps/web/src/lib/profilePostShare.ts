import {
  debugProfilePostDeepLink,
  listProfilePostDomIds,
  scrollMetrics,
  warnProfilePostDeepLink,
} from "@/lib/profilePostDeepLinkDebug";
import { formatShareMessageText } from "@/lib/shareLandingMeta";

export const GLOBAL_POSTS_PATH = "/community/feed";
export const TEBNU_PUBLIC_ORIGIN = "https://www.tebnu.com";

export function publicShareOrigin(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return window.location.origin;
    }
  }
  return TEBNU_PUBLIC_ORIGIN;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText && typeof window !== "undefined" && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (e.g. Chrome permission / gesture edge cases).
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function isTouchMobileShareEnvironment(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  return Boolean(window.matchMedia?.("(pointer: coarse)")?.matches && navigator.maxTouchPoints > 0);
}

const DEFAULT_CAPTION_MAX = 140;

const PROFILE_POST_UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

/**
 * Extract a profile post UUID from a share id or legacy `?post=` value.
 * Messengers sometimes append caption text to the link — take the first UUID only.
 */
export function parseProfilePostShareId(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const match = raw.trim().match(PROFILE_POST_UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

/** In-app post details page (also the public share path). */
export function isolatedOfferPostPath(postId: string): string {
  const cleanId = parseProfilePostShareId(postId) ?? postId.trim();
  return `/offers/${encodeURIComponent(cleanId)}`;
}

/** Canonical public share path — same page as tapping the post in the feed. */
export function globalProfilePostSharePath(postId: string): string {
  return isolatedOfferPostPath(postId);
}

/** In-app path to open a profile post focused in the global feed. */
export function globalProfilePostFeedPath(postId: string): string {
  const cleanId = parseProfilePostShareId(postId) ?? postId.trim();
  return `${GLOBAL_POSTS_PATH}?post=${encodeURIComponent(cleanId)}`;
}

/** Canonical share URL for a profile post (matches mobile app). */
export function globalProfilePostShareUrl(postId: string): string {
  return `${publicShareOrigin()}${globalProfilePostSharePath(postId)}`;
}

/** Plain-text caption trimmed for share sheets and link previews. */
export function shortenPostCaption(
  caption: string | null | undefined,
  maxLen = DEFAULT_CAPTION_MAX,
): string {
  const trimmed = caption?.trim();
  if (!trimmed) return "";
  const normalized = trimmed.replace(/\s+/g, " ");
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export type ProfilePostShareInput = {
  postId: string;
  authorName?: string | null;
  caption?: string | null;
  title?: string | null;
  body?: string | null;
  mediaUrl?: string | null;
  mediaType?: "image" | "video" | null;
};

export type ProfilePostSharePayload = {
  url: string;
  title: string;
  text: string;
  files?: File[];
};

export function buildProfilePostSharePayloadSync(
  input: ProfilePostShareInput,
): ProfilePostSharePayload {
  const url = globalProfilePostShareUrl(input.postId);
  const authorName = input.authorName?.trim() || "Member";
  const title =
    input.title?.trim() ||
    shortenPostCaption(input.caption) ||
    `${authorName} on tebnu`;
  const body =
    input.body?.trim() ||
    shortenPostCaption(input.caption, 500) ||
    "";
  const text = formatShareMessageText({
    title,
    authorName,
    body,
    url,
  });

  return { url, title, text };
}

export async function buildProfilePostSharePayload(
  input: ProfilePostShareInput,
): Promise<ProfilePostSharePayload> {
  return buildProfilePostSharePayloadSync(input);
}

export type ShareProfilePostResult = "shared" | "copied" | "cancelled" | "failed";

/**
 * Native iOS/Android share sheets generate the link preview from `url`.
 * Keep the formatted message in `text`, but strip the URL so the sheet does
 * not fall back to the homepage / default Tebnu card.
 */
export function shareMessageTextWithoutUrl(text: string, url: string): string {
  const stripped = url.replace(/^https?:\/\//i, "").trim();
  const skip = new Set(
    [url.trim(), stripped, `*View on tebnu:* ${stripped}`, `*View on tebnu:* ${url.trim()}`].filter(
      Boolean,
    ),
  );
  return text
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (skip.has(trimmed)) return false;
      if (trimmed === "*View on tebnu:*") return false;
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function shareViaNativeSheet(payload: {
  title: string;
  text: string;
  url: string;
}): Promise<"shared" | "cancelled" | "unsupported"> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return "unsupported";
  }

  const data: ShareData = {
    title: payload.title,
    text: shareMessageTextWithoutUrl(payload.text, payload.url),
    url: payload.url,
  };

  try {
    await navigator.share(data);
    return "shared";
  } catch (e: unknown) {
    if ((e as { name?: string })?.name === "AbortError") return "cancelled";
    try {
      await navigator.share({ title: payload.title, url: payload.url });
      return "shared";
    } catch (retry: unknown) {
      if ((retry as { name?: string })?.name === "AbortError") return "cancelled";
      return "unsupported";
    }
  }
}

export async function shareProfilePost(
  input: ProfilePostShareInput,
): Promise<ShareProfilePostResult> {
  const payload = buildProfilePostSharePayloadSync(input);

  if (isTouchMobileShareEnvironment()) {
    const native = await shareViaNativeSheet(payload);
    if (native === "shared" || native === "cancelled") return native;
  }

  const copied = await copyTextToClipboard(payload.url);
  return copied ? "copied" : "failed";
}

type ScrollToPostOpts = {
  /** Extra top offset (e.g. compose box above the feed on community page). */
  topInset?: number;
  /** Use instant scroll (more reliable on iOS). */
  instant?: boolean;
};

function scrollRootsFor(el: HTMLElement): HTMLElement[] {
  const roots: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  let node: HTMLElement | null = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    const scrollable =
      (overflowY === "auto" ||
        overflowY === "scroll" ||
        overflowY === "overlay") &&
      node.scrollHeight > node.clientHeight + 1;
    if (scrollable && !seen.has(node)) {
      seen.add(node);
      roots.push(node);
    }
    node = node.parentElement;
  }

  for (const candidate of [
    document.scrollingElement,
    document.documentElement,
    document.body,
  ]) {
    if (candidate instanceof HTMLElement && !seen.has(candidate)) {
      seen.add(candidate);
      roots.push(candidate);
    }
  }

  return roots;
}

function isPostInView(el: HTMLElement, topInset: number, bottomInset: number) {
  const rect = el.getBoundingClientRect();
  return (
    rect.top >= topInset - 8 &&
    rect.top <= window.innerHeight - bottomInset - 48
  );
}

/** Scroll so a profile post card is visible. Returns true when the card is in view. */
export function scrollToProfilePost(
  postId: string,
  opts: ScrollToPostOpts = {},
): boolean {
  const el = document.getElementById(`profile-post-${postId}`);
  if (!el) {
    debugProfilePostDeepLink("scrollToProfilePost: element missing", {
      postId,
      domIds: listProfilePostDomIds(),
    });
    return false;
  }

  const topInset = opts.topInset ?? 12;
  const bottomInset = 88;
  const behavior: ScrollBehavior = opts.instant ? "auto" : "smooth";
  const before = scrollMetrics();
  const rectBefore = el.getBoundingClientRect();
  const roots = scrollRootsFor(el);

  debugProfilePostDeepLink("scrollToProfilePost: attempt", {
    postId,
    topInset,
    instant: opts.instant ?? false,
    behavior,
    rectBefore: {
      top: rectBefore.top,
      bottom: rectBefore.bottom,
      height: rectBefore.height,
    },
    scrollBefore: before,
    roots: roots.map((root) => ({
      tag: root.tagName,
      id: root.id || null,
      className: root.className?.slice?.(0, 80) ?? "",
      scrollTop: root.scrollTop,
      scrollHeight: root.scrollHeight,
      clientHeight: root.clientHeight,
    })),
  });

  for (const root of roots) {
    const rootTop =
      root === document.body || root === document.documentElement
        ? 0
        : root.getBoundingClientRect().top;
    const rect = el.getBoundingClientRect();
    const target = root.scrollTop + rect.top - rootTop - topInset;
    root.scrollTo({ top: Math.max(0, target), behavior });
  }

  const rectAfter = el.getBoundingClientRect();
  const visible = isPostInView(el, topInset, bottomInset);

  debugProfilePostDeepLink("scrollToProfilePost: result", {
    postId,
    visible,
    rectAfter: {
      top: rectAfter.top,
      bottom: rectAfter.bottom,
      height: rectAfter.height,
    },
    scrollAfter: scrollMetrics(),
  });

  if (!visible) {
    warnProfilePostDeepLink("scrollToProfilePost: not in view after scroll", {
      postId,
      topInset,
      bottomInset,
    });
  }

  return true;
}

/** Retry scroll until the post card is mounted and visible. */
export function scrollToProfilePostWhenReady(
  postId: string,
  opts?: {
    maxAttempts?: number;
    topInset?: number;
    onDone?: (found: boolean) => void;
  },
) {
  const maxAttempts = opts?.maxAttempts ?? 16;
  const topInset = opts?.topInset ?? 12;
  const delays = [0, 100, 250, 450, 700, 1000, 1300, 1600, 2000, 2500, 3000];
  let attempts = 0;
  let cancelled = false;
  const timeouts: number[] = [];

  debugProfilePostDeepLink("scrollToProfilePostWhenReady: start", {
    postId,
    topInset,
    maxAttempts,
    domIds: listProfilePostDomIds(),
    scroll: scrollMetrics(),
  });

  const tryScroll = () => {
    if (cancelled) {
      debugProfilePostDeepLink("scrollToProfilePostWhenReady: cancelled", {
        postId,
        attempts,
      });
      return;
    }
    attempts += 1;

    const el = document.getElementById(`profile-post-${postId}`);
    if (!el) {
      debugProfilePostDeepLink("scrollToProfilePostWhenReady: waiting for DOM", {
        postId,
        attempts,
        domIds: listProfilePostDomIds(),
      });
      if (attempts >= maxAttempts) {
        warnProfilePostDeepLink("scrollToProfilePostWhenReady: gave up (no DOM)", {
          postId,
          attempts,
          domIds: listProfilePostDomIds(),
        });
        opts?.onDone?.(false);
        return;
      }
      const delay = delays[attempts - 1] ?? 300 + attempts * 150;
      timeouts.push(window.setTimeout(tryScroll, delay));
      return;
    }

    const useInstant = attempts >= 3;
    const visible = scrollToProfilePost(postId, {
      topInset,
      instant: useInstant,
    });

    if (visible) {
      debugProfilePostDeepLink("scrollToProfilePostWhenReady: success", {
        postId,
        attempts,
        useInstant,
      });
      opts?.onDone?.(true);
      return;
    }

    if (attempts >= maxAttempts) {
      warnProfilePostDeepLink("scrollToProfilePostWhenReady: final instant scroll", {
        postId,
        attempts,
      });
      scrollToProfilePost(postId, { topInset, instant: true });
      opts?.onDone?.(Boolean(document.getElementById(`profile-post-${postId}`)));
      return;
    }

    debugProfilePostDeepLink("scrollToProfilePostWhenReady: retry", {
      postId,
      attempts,
      useInstant,
    });
    const delay = delays[attempts - 1] ?? 300 + attempts * 150;
    timeouts.push(window.setTimeout(tryScroll, delay));
  };

  requestAnimationFrame(() => {
    requestAnimationFrame(tryScroll);
  });

  return () => {
    cancelled = true;
    for (const id of timeouts) window.clearTimeout(id);
  };
}
