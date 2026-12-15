export const ANDROID_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.tebnu.app";

export const IOS_TESTFLIGHT_URL =
  "https://apps.apple.com/il/app/tebnu/id6811976369";

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

function firstUuid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.trim().match(UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

export function groupInviteAppSchemeUrl(groupId: string): string {
  return `tebnu://groups/${encodeURIComponent(groupId)}/invite`;
}

/** Offer, community, and event posts all open the offer-detail screen. */
export function offerPostAppSchemeUrl(postId: string): string {
  const id = firstUuid(postId) ?? postId.trim();
  return `tebnu://offers/${encodeURIComponent(id)}`;
}

/**
 * Open-help-request screen in the app.
 * HTTPS `/requests/{id}` is rewritten in-app; custom-scheme links are not.
 */
export function jobRequestAppSchemeUrl(jobId: string): string {
  const id = firstUuid(jobId) ?? jobId.trim();
  return `tebnu://jobs/${encodeURIComponent(id)}/open`;
}

export type MobileStorePlatform = "ios" | "android" | "other";

export function detectMobileStorePlatform(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
): MobileStorePlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "other";
}

export function storeUrlForPlatform(platform: MobileStorePlatform): string {
  return platform === "ios" ? IOS_TESTFLIGHT_URL : ANDROID_PLAY_STORE_URL;
}

export function isInAppBrowser(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return /FBAN|FBAV|Instagram|Line\/|Twitter|WhatsApp|Messenger/i.test(
    userAgent,
  );
}

const SHARE_CRAWLER_UA =
  /bot|crawler|spider|facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|applebot|Googlebot/i;

export function isShareCrawler(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return SHARE_CRAWLER_UA.test(userAgent);
}

/** Map a public HTTPS path to the custom scheme the app actually opens. */
export function tebnuAppUrlFromHttpsPath(pathname: string): string {
  const path = pathname.trim().split("?")[0].replace(/\/+$/, "") || "/";

  const offerMatch = path.match(/^\/(?:offers|posts)\/([^/]+)/i);
  if (offerMatch) return offerPostAppSchemeUrl(decodeURIComponent(offerMatch[1]));

  const requestMatch = path.match(/^\/(?:requests|open-requests)\/([^/]+)/i);
  if (requestMatch) return jobRequestAppSchemeUrl(decodeURIComponent(requestMatch[1]));

  return `tebnu://${path.replace(/^\/+/, "")}`;
}

export function tryOpenTebnuApp(appUrl: string): () => void {
  if (typeof window === "undefined") return () => {};
  if (isShareCrawler()) return () => {};
  if (detectMobileStorePlatform() === "other") return () => {};
  // Safari/Chrome already get universal links from AASA / assetlinks.
  // In-app browsers (WhatsApp, Instagram, …) often ignore those, so try the scheme.
  if (!isInAppBrowser()) return () => {};

  const iframe = document.createElement("iframe");
  iframe.style.display = "none";
  iframe.src = appUrl;
  document.body.appendChild(iframe);
  window.location.href = appUrl;
  return () => {
    iframe.remove();
  };
}

/**
 * If this HTTPS page loaded inside a mobile in-app browser (WhatsApp, Instagram, …),
 * universal links often never fire. Try the Tebnu app scheme so an installed app
 * opens instead of the web page. No store bounce — stay on web if the app is missing.
 */
export function tryOpenTebnuAppFromHttpsPath(pathname: string): () => void {
  return tryOpenTebnuApp(tebnuAppUrlFromHttpsPath(pathname));
}
