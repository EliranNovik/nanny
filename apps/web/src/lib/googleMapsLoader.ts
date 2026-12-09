import type { Library } from "@googlemaps/js-api-loader";

/**
 * Single identity + library list for every `useJsApiLoader` call.
 * `@googlemaps/js-api-loader` throws if options differ across the app after the first load.
 */
export const GOOGLE_MAPS_SCRIPT_ID = "app-google-maps";

export const GOOGLE_MAPS_LIBRARIES: Library[] = ["maps", "places"];

/** Rough Israel bounding box used to keep map search and clicks in-country. */
export const ISRAEL_LAT_LNG_BOUNDS = {
  north: 33.35,
  south: 29.45,
  west: 34.22,
  east: 35.92,
} as const;

export function isLatLngInIsrael(lat: number, lng: number): boolean {
  return (
    lat >= ISRAEL_LAT_LNG_BOUNDS.south &&
    lat <= ISRAEL_LAT_LNG_BOUNDS.north &&
    lng >= ISRAEL_LAT_LNG_BOUNDS.west &&
    lng <= ISRAEL_LAT_LNG_BOUNDS.east
  );
}

/** One-finger pan/zoom on embedded search maps (helpers + job match). */
export const GOOGLE_MAP_EMBED_OPTIONS = {
  gestureHandling: "greedy",
  fullscreenControl: false,
  streetViewControl: false,
  mapTypeControl: false,
  zoomControl: false,
  scaleControl: false,
  rotateControl: false,
  clickableIcons: false,
} as const;

/** Asymmetric fitBounds padding — extra right inset clears the vertical radius slider. */
export const MAP_SEARCH_CIRCLE_FIT_PADDING: google.maps.Padding = {
  top: 48,
  right: 108,
  bottom: 56,
  left: 28,
};
