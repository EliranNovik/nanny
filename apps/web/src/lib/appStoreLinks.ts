export const ANDROID_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.tebnu.app";

export const IOS_TESTFLIGHT_URL = "https://testflight.apple.com/join/PesFrQ2m";

export function groupInviteAppSchemeUrl(groupId: string): string {
  return `tebnu://groups/${encodeURIComponent(groupId)}/invite`;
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
