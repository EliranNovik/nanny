import { supabase } from "@/lib/supabase";

const STORAGE_PREFIX = "tebnu_my_listings_seen_v1";
const LOOKBACK_MS = 14 * 24 * 60 * 60 * 1000;
export const MY_LISTINGS_SEEN_EVENT = "my-listings-seen";

export type MyListingsKind = "requests" | "offers";

function storageKey(userId: string, kind: MyListingsKind) {
  return `${STORAGE_PREFIX}_${kind}_${userId}`;
}

export function readMyListingsSeenAt(userId: string, kind: MyListingsKind): number {
  try {
    const raw = localStorage.getItem(storageKey(userId, kind));
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function markMyListingsSeen(userId: string, kind: MyListingsKind) {
  try {
    localStorage.setItem(storageKey(userId, kind), String(Date.now()));
    window.dispatchEvent(new Event(MY_LISTINGS_SEEN_EVENT));
  } catch {
    /* ignore quota */
  }
}

function sinceIso(userId: string, kind: MyListingsKind): string {
  const seen = readMyListingsSeenAt(userId, kind);
  const floor = Date.now() - LOOKBACK_MS;
  return new Date(Math.max(seen, floor)).toISOString();
}

export type MyListingsActivityDots = {
  requests: boolean;
  offers: boolean;
};

export async function fetchMyListingsActivityDots(
  userId: string,
): Promise<MyListingsActivityDots> {
  const requestSince = sinceIso(userId, "requests");
  const offerSince = sinceIso(userId, "offers");

  const [jobsRes, offersRes] = await Promise.all([
    supabase
      .from("job_requests")
      .select("id")
      .eq("client_id", userId)
      .in("status", [
        "ready",
        "notifying",
        "confirmations_closed",
        "locked",
        "active",
      ]),
    supabase
      .from("profile_posts")
      .select("id")
      .eq("author_id", userId)
      .eq("post_type_id", "offer_service")
      .limit(60),
  ]);

  const jobIds = (jobsRes.data ?? []).map((row) => row.id as string);
  const offerIds = (offersRes.data ?? []).map((row) => row.id as string);

  let requests = false;
  let offers = false;

  const probes: Array<Promise<void>> = [];

  if (jobIds.length > 0) {
    probes.push(
      (async () => {
        const [{ count: acceptedCount }, { count: commentCount }] = await Promise.all([
          supabase
            .from("job_confirmations")
            .select("id", { count: "exact", head: true })
            .in("job_id", jobIds)
            .eq("status", "available")
            .gt("created_at", requestSince),
          supabase
            .from("job_request_comments")
            .select("id", { count: "exact", head: true })
            .in("job_request_id", jobIds)
            .neq("author_id", userId)
            .gt("created_at", requestSince),
        ]);
        requests = (acceptedCount ?? 0) > 0 || (commentCount ?? 0) > 0;
      })(),
    );
  }

  if (offerIds.length > 0) {
    probes.push(
      (async () => {
        const { count } = await supabase
          .from("profile_post_comments")
          .select("id", { count: "exact", head: true })
          .in("post_id", offerIds)
          .neq("author_id", userId)
          .gt("created_at", offerSince);
        offers = (count ?? 0) > 0;
      })(),
    );
  }

  await Promise.all(probes);
  return { requests, offers };
}
