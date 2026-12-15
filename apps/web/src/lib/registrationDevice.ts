type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
};

export type RegistrationDevice = "ios" | "android" | "web";

/** Detect whether the user is registering inside the native iOS/Android app or Web. */
export function detectRegistrationDevice(): RegistrationDevice {
  if (typeof window === "undefined") return "web";
  const cap = (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor;
  const platform = cap?.getPlatform?.()?.toLowerCase();
  if (platform === "ios") return "ios";
  if (platform === "android") return "android";
  if (cap?.isNativePlatform?.()) {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    if (/Android/i.test(ua)) return "android";
  }
  return "web";
}
