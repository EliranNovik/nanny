import { supabase } from "@/lib/supabase";
import { isLatLngInIsrael } from "@/lib/googleMapsLoader";
import { listingCityPart } from "@/lib/localizedListingCopy";

export type RecentJobAddress = {
  address: string;
  lat: number;
  lng: number;
};

function finiteCoord(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function displayAddress(address: string, citiesOnly: boolean): string {
  const trimmed = address.trim();
  if (!trimmed) return "";
  if (!citiesOnly) return trimmed;
  return listingCityPart(trimmed) || trimmed;
}

function consider(
  map: Map<string, RecentJobAddress>,
  address: unknown,
  lat: unknown,
  lng: unknown,
  citiesOnly: boolean,
) {
  if (typeof address !== "string") return;
  const shown = displayAddress(address, citiesOnly);
  if (!shown) return;
  const latN = finiteCoord(lat);
  const lngN = finiteCoord(lng);
  if (latN == null || lngN == null) return;
  if (!isLatLngInIsrael(latN, lngN)) return;
  const key = shown.toLowerCase().replace(/\s+/g, " ");
  if (!key || map.has(key)) return;
  map.set(key, { address: shown, lat: latN, lng: lngN });
}

function collectFromRecord(
  map: Map<string, RecentJobAddress>,
  record: Record<string, unknown> | null | undefined,
  citiesOnly: boolean,
) {
  if (!record) return;
  consider(
    map,
    record.from_address ?? record.fromAddress,
    record.from_lat ?? record.fromLat,
    record.from_lng ?? record.fromLng,
    citiesOnly,
  );
  consider(
    map,
    record.to_address ?? record.toAddress,
    record.to_lat ?? record.toLat,
    record.to_lng ?? record.toLng,
    citiesOnly,
  );
  consider(
    map,
    record.location ?? record.address,
    record.location_lat ?? record.lat,
    record.location_lng ?? record.lng,
    citiesOnly,
  );
  const nested = record.service_details;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    collectFromRecord(map, nested as Record<string, unknown>, citiesOnly);
  }
}

export async function fetchRecentJobAddresses(options?: {
  citiesOnly?: boolean;
}): Promise<RecentJobAddress[]> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return [];

  const citiesOnly = options?.citiesOnly ?? false;
  const found = new Map<string, RecentJobAddress>();

  const [requests, posts] = await Promise.all([
    Promise.resolve(
      supabase
        .from("job_requests")
        .select("location_city, location_lat, location_lng, service_details, created_at")
        .or(`client_id.eq.${userId},selected_freelancer_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .limit(50),
    ).catch(() => ({ data: null, error: null })),
    Promise.resolve(
      supabase
        .from("profile_posts")
        .select("post_metadata, created_at")
        .eq("author_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ).catch(() => ({ data: null, error: null })),
  ]);

  for (const row of requests.data ?? []) {
    consider(
      found,
      row.location_city,
      row.location_lat,
      row.location_lng,
      citiesOnly,
    );
    const details = row.service_details;
    if (details && typeof details === "object" && !Array.isArray(details)) {
      collectFromRecord(found, details as Record<string, unknown>, citiesOnly);
    }
  }

  for (const row of posts.data ?? []) {
    const meta = row.post_metadata;
    if (meta && typeof meta === "object" && !Array.isArray(meta)) {
      collectFromRecord(found, meta as Record<string, unknown>, citiesOnly);
    }
  }

  return Array.from(found.values()).slice(0, 8);
}
