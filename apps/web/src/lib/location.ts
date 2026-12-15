// Location utility functions for GPS and reverse geocoding

/** Admin accounts never trigger the browser location permission prompt. */
let skipBrowserLocationPrompt = false;

export function setSkipBrowserLocationPrompt(skip: boolean) {
  skipBrowserLocationPrompt = skip;
}

export function browserLocationPromptAllowed(): boolean {
  return !skipBrowserLocationPrompt;
}

const GEO_CACHE_KEY = "tebnu_browser_geo_cache_v1";
const GEO_DECLINED_KEY = "tebnu_browser_geo_declined_v1";
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function readCachedBrowserLocation(): { lat: number; lng: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: unknown; lng?: unknown; at?: unknown };
    if (
      typeof parsed.lat !== "number" ||
      typeof parsed.lng !== "number" ||
      !Number.isFinite(parsed.lat) ||
      !Number.isFinite(parsed.lng)
    ) {
      return null;
    }
    if (typeof parsed.at === "number" && Date.now() - parsed.at > GEO_CACHE_TTL_MS) {
      return null;
    }
    return { lat: parsed.lat, lng: parsed.lng };
  } catch {
    return null;
  }
}

export function writeCachedBrowserLocation(lat: number, lng: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GEO_CACHE_KEY,
      JSON.stringify({ lat, lng, at: Date.now() }),
    );
    window.localStorage.removeItem(GEO_DECLINED_KEY);
  } catch {
    // ignore storage errors
  }
}

export function wasBrowserLocationDeclined(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(GEO_DECLINED_KEY);
    if (!raw) return false;
    const at = Number(raw);
    return Number.isFinite(at) && Date.now() - at < GEO_CACHE_TTL_MS;
  } catch {
    return false;
  }
}

export function markBrowserLocationDeclined(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GEO_DECLINED_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export interface LocationData {
  city: string;
  lat?: number;
  lng?: number;
}

/**
 * Get user's current location using GPS
 */
export async function getCurrentLocation(): Promise<{
  lat: number;
  lng: number;
}> {
  return new Promise((resolve, reject) => {
    if (!browserLocationPromptAllowed()) {
      reject(new Error("Location isn't used on admin accounts."));
      return;
    }

    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => {
        let message = "Failed to get location";
        switch (error.code) {
          case error.PERMISSION_DENIED:
            message =
              "Location access denied. Please enable location permissions in your browser settings.";
            break;
          case error.POSITION_UNAVAILABLE:
            message = "Location information unavailable.";
            break;
          case error.TIMEOUT:
            message = "Location request timed out.";
            break;
        }
        reject(new Error(message));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  });
}

/**
 * Reverse geocode coordinates to get city name
 * Uses OpenStreetMap Nominatim API (free, no API key required)
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<string> {
  try {
    // Use Nominatim API for reverse geocoding
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`,
      {
        headers: {
          "User-Agent": "NannyApp/1.0", // Required by Nominatim
        },
      },
    );

    if (!response.ok) {
      throw new Error("Failed to fetch location data");
    }

    const data = await response.json();

    // Extract city name from address components
    const address = data.address || {};

    // Try different possible city fields (varies by country)
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county ||
      address.state_district ||
      address.state ||
      "Unknown";

    return city;
  } catch (error) {
    console.error("Reverse geocoding error:", error);
    throw new Error("Failed to determine city from location");
  }
}

/**
 * Get city name from GPS coordinates
 */
export async function getCityFromLocation(): Promise<string> {
  const location = await getCurrentLocation();
  return await reverseGeocode(location.lat, location.lng);
}

/**
 * GPS + reverse geocode: city label for display and coordinates for map/radius features.
 */
export async function getLocationDataFromGps(): Promise<{
  city: string;
  lat: number;
  lng: number;
}> {
  const { lat, lng } = await getCurrentLocation();
  const city = await reverseGeocode(lat, lng);
  return { city, lat, lng };
}
