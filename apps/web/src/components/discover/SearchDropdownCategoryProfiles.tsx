import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { i18n as I18n } from "i18next";
import { BadgeCheck, ChevronRight, Loader2, MapPin, Navigation, Star } from "lucide-react";
import { initialsGradient } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { parseNearMeQuery } from "@/hooks/useDebouncedListingSearch";
import { haversineDistanceKm } from "@/lib/geo";
import {
  browserLocationPromptAllowed,
  readCachedBrowserLocation,
  writeCachedBrowserLocation,
} from "@/lib/location";
import {
  availabilityStatus,
  hasAnyAvailableDay,
  parseAvailability,
} from "@/lib/availability";
import { matchedCategoryIds } from "@/lib/categorySearchTerms";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { storageImageUrl } from "@/lib/imageTransform";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import { OTHER_HELP_SUBCATEGORIES, SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { personInitials } from "@/lib/personInitials";
import { supabase } from "@/lib/supabase";

type CategoryMatch = {
  categoryId: string;
  otherSub: string | null;
};

type HelperCard = {
  id: string;
  fullName: string;
  photoUrl: string | null;
  city: string | null;
  rating: number;
  ratingCount: number;
  verified: boolean;
  availability: unknown;
  distanceKm: number | null;
};

const LOCALES = ["en", "he", "fr", "ru"] as const;
const OTHER_SUB_IDS = new Set(OTHER_HELP_SUBCATEGORIES.map((item) => item.id));

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function scoreLabel(query: string, label: string): number {
  const q = normalize(query);
  const text = normalize(label);
  if (!q || !text || q.length < 3) return 0;
  if (q === text) return 100;
  const words = text.split(" ").filter(Boolean);
  if (words.some((word) => word === q && q.length >= 4)) return 92;
  if (text.startsWith(q)) return 80 + Math.min(q.length, 12);
  if (q.startsWith(text) && text.length >= 4) return 78;
  if (words.some((word) => word.startsWith(q) && q.length >= 4)) return 70;
  return 0;
}

function labelsFor(i18n: I18n, key: string, english: string): string[] {
  const labels = new Set<string>([english]);
  for (const lng of LOCALES) {
    const value = i18n.t(key, { lng, defaultValue: "" });
    if (typeof value === "string" && value.trim() && value !== key) labels.add(value);
  }
  return [...labels];
}

export function matchSearchCategory(query: string, i18n: I18n): CategoryMatch | null {
  const trimmed = query.trim();
  if (trimmed.length < 3) return null;
  const candidates: { match: CategoryMatch; score: number }[] = [];
  for (const category of SERVICE_CATEGORIES) {
    if (category.id === "other_help") continue;
    const labels = labelsFor(i18n, `feed.categories.${category.id}`, category.label);
    const score = Math.max(...labels.map((label) => scoreLabel(trimmed, label)));
    if (score > 0) candidates.push({ match: { categoryId: category.id, otherSub: null }, score });
  }
  for (const sub of OTHER_HELP_SUBCATEGORIES) {
    const labels = labelsFor(i18n, `otherHelpSubcategories.${sub.id}`, sub.label);
    const score = Math.max(...labels.map((label) => scoreLabel(trimmed, label)));
    if (score > 0) {
      candidates.push({ match: { categoryId: "other_help", otherSub: sub.id }, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (best && best.score >= 70) {
    const next = candidates[1];
    if (!next || best.score === 100 || best.score - next.score >= 8) {
      return best.match;
    }
  }
  const aliasMatches = matchedCategoryIds(trimmed);
  if (aliasMatches.length > 0) {
    const first = aliasMatches[0]!;
    if (OTHER_SUB_IDS.has(first)) {
      return { categoryId: "other_help", otherSub: first };
    }
    return { categoryId: first, otherSub: null };
  }
  return null;
}

function profileMatchesCategory(
  categories: string[],
  categoryId: string,
  otherSub: string | null,
): boolean {
  const keys = new Set<string>();
  for (const raw of categories) {
    const value = raw.trim().toLowerCase();
    if (!value) continue;
    keys.add(value);
    const hint = catalogKeyFromHint(value);
    if (hint) keys.add(hint);
  }
  if (otherSub) return keys.has(otherSub);
  if (categoryId === "other_help") {
    if (keys.has("other_help")) return true;
    return [...keys].some((key) => OTHER_SUB_IDS.has(key));
  }
  return keys.has(categoryId);
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = next[index];
    next[index] = next[swap]!;
    next[swap] = current!;
  }
  return next;
}

function mapRow(row: {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  city: string | null;
  categories: string[] | null;
  average_rating: number | null;
  total_ratings: number | null;
  is_verified: boolean | null;
  is_admin?: boolean | null;
  availability: unknown;
  location_lat?: number | null;
  location_lng?: number | null;
}, viewerCoords: { lat: number; lng: number } | null): HelperCard & { categories: string[]; isAdmin: boolean } {
  const rating = Number(row.average_rating);
  const lat = typeof row.location_lat === "number" ? row.location_lat : Number(row.location_lat);
  const lng = typeof row.location_lng === "number" ? row.location_lng : Number(row.location_lng);
  const distanceKm =
    viewerCoords && Number.isFinite(lat) && Number.isFinite(lng)
      ? haversineDistanceKm(viewerCoords.lat, viewerCoords.lng, lat, lng)
      : null;
  return {
    id: row.id,
    fullName: row.full_name?.trim() || "",
    photoUrl: row.photo_url,
    city: row.city?.trim() || null,
    isAdmin: Boolean(row.is_admin),
    categories: Array.isArray(row.categories) ? row.categories : [],
    rating: Number.isFinite(rating) ? rating : 0,
    ratingCount: Number(row.total_ratings) || 0,
    verified: row.is_verified === true,
    availability: row.availability ?? null,
    distanceKm,
  };
}

function helperAvailabilityBadge(
  raw: unknown,
  t: (key: string, opts?: Record<string, unknown>) => string,
  language: string,
): { label: string; dotClass: string; pillClass: string; rank: number } | null {
  const parsed = parseAvailability(raw);
  if (!parsed || (!hasAnyAvailableDay(parsed) && !parsed.flexible)) return null;
  const status = availabilityStatus(parsed);
  if (status.kind === "open") {
    return {
      label: t("publicProfileFeatures.availableNowUntil", { time: status.end }),
      dotClass: "bg-emerald-500",
      pillClass:
        "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
      rank: 2,
    };
  }
  if (status.kind === "next") {
    const dayIndex = parsed.weeklySchedule.findIndex((d) => d.day === status.day);
    const shortDay =
      dayIndex >= 0
        ? new Intl.DateTimeFormat(language, { weekday: "short" }).format(
            new Date(2024, 0, 7 + dayIndex),
          )
        : status.day.slice(0, 3);
    const when =
      status.offset === 0
        ? t("publicProfileFeatures.today")
        : status.offset === 1
          ? t("publicProfileFeatures.tomorrow")
          : shortDay;
    return {
      label: t("publicProfileFeatures.availableAt", { when, time: status.start }),
      dotClass: "bg-amber-500",
      pillClass:
        "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
      rank: 1,
    };
  }
  if (status.kind === "arrangement") {
    return {
      label: t("publicProfileFeatures.byArrangement"),
      dotClass: "bg-zinc-400",
      pillClass:
        "bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200/80 dark:bg-white/10 dark:text-zinc-300 dark:ring-white/15",
      rank: 0,
    };
  }
  return null;
}

function availabilityRank(raw: unknown): number {
  const parsed = parseAvailability(raw);
  if (!parsed || (!hasAnyAvailableDay(parsed) && !parsed.flexible)) return -1;
  const status = availabilityStatus(parsed);
  if (status.kind === "open") return 2;
  if (status.kind === "next") return 1;
  if (status.kind === "arrangement") return 0;
  return -1;
}

export function SearchDropdownCategoryProfiles({
  query,
  onOpen,
  onProfilesCountChange,
}: {
  query: string;
  onOpen?: () => void;
  onProfilesCountChange?: (count: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const nearMe = useMemo(() => parseNearMeQuery(query), [query]);
  const match = useMemo(
    () => matchSearchCategory(nearMe.text || query, i18n),
    [nearMe.text, query, i18n],
  );
  const [browserCoords, setBrowserCoords] = useState<{ lat: number; lng: number } | null>(() =>
    readCachedBrowserLocation(),
  );
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);

  const viewerCoords = useMemo<{ lat: number; lng: number } | null>(() => {
    if (browserCoords) return browserCoords;
    const lat = Number(profile?.location_lat);
    const lng = Number(profile?.location_lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
    return null;
  }, [browserCoords, profile?.location_lat, profile?.location_lng]);

  const requestBrowserLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError(true);
      return;
    }
    setLocating(true);
    setLocationError(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const next = { lat: coords.latitude, lng: coords.longitude };
        writeCachedBrowserLocation(next.lat, next.lng);
        setBrowserCoords(next);
        setLocating(false);
        window.dispatchEvent(new Event("tebnu:location-updated"));
      },
      () => {
        setLocating(false);
        setLocationError(true);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const { data, isLoading } = useQuery({
    queryKey: [
      "searchDropdownCategoryProfiles",
      match?.categoryId,
      match?.otherSub,
      user?.id ?? null,
      nearMe.nearMe,
      viewerCoords ? `${viewerCoords.lat.toFixed(2)},${viewerCoords.lng.toFixed(2)}` : null,
    ],
    enabled: Boolean(match),
    staleTime: 60_000,
    queryFn: async (): Promise<{ headingMode: "top" | "fresh" | "nearby"; profiles: HelperCard[] }> => {
      if (!match) return { headingMode: "top", profiles: [] };
      const key = match.otherSub ?? match.categoryId;
      const select =
        "id, full_name, photo_url, city, categories, average_rating, total_ratings, is_verified, is_admin, availability, location_lat, location_lng";
      const fetchLimit = nearMe.nearMe ? 32 : 12;
      const reviewedQuery = supabase
        .from("profiles")
        .select(select)
        .eq("role", "freelancer")
        .or("is_admin.eq.false,is_admin.is.null")
        .contains("categories", [key])
        .gt("total_ratings", 0)
        .order("average_rating", { ascending: false })
        .limit(fetchLimit);
      const freshQuery = supabase
        .from("profiles")
        .select(select)
        .eq("role", "freelancer")
        .contains("categories", [key])
        .or("total_ratings.is.null,total_ratings.eq.0")
        .limit(nearMe.nearMe ? 32 : 24);
      const [reviewedRes, freshRes] = await Promise.all([reviewedQuery, freshQuery]);
      if (reviewedRes.error) throw reviewedRes.error;
      if (freshRes.error) throw freshRes.error;

      const keep = (row: ReturnType<typeof mapRow>) =>
        row.fullName.length > 0 &&
        !row.isAdmin &&
        row.id !== user?.id &&
        profileMatchesCategory(row.categories, match.categoryId, match.otherSub);

      if (nearMe.nearMe) {
        const combined = new Map<string, ReturnType<typeof mapRow>>();
        for (const row of [...(reviewedRes.data ?? []), ...(freshRes.data ?? [])]) {
          const mapped = mapRow(row, viewerCoords);
          if (keep(mapped) && !combined.has(mapped.id)) {
            combined.set(mapped.id, mapped);
          }
        }
        const sorted = [...combined.values()].sort((a, b) => {
          const ad = a.distanceKm ?? Number.POSITIVE_INFINITY;
          const bd = b.distanceKm ?? Number.POSITIVE_INFINITY;
          if (ad !== bd) return ad - bd;
          return (
            availabilityRank(b.availability) - availabilityRank(a.availability) ||
            b.rating - a.rating ||
            b.ratingCount - a.ratingCount
          );
        });
        return {
          headingMode: "nearby",
          profiles: sorted
            .slice(0, 8)
            .map(({ categories: _categories, ...profile }) => profile),
        };
      }

      const reviewed = (reviewedRes.data ?? []).map((r) => mapRow(r, viewerCoords)).filter(keep);
      const topRated = reviewed.filter((p) => p.rating >= 4.0);
      if (topRated.length > 0) {
        return {
          headingMode: "top",
          profiles: topRated
            .sort(
              (a, b) =>
                availabilityRank(b.availability) - availabilityRank(a.availability) ||
                b.rating - a.rating ||
                b.ratingCount - a.ratingCount,
            )
            .slice(0, 4)
            .map(({ categories: _categories, ...profile }) => profile),
        };
      }

      const fresh = (freshRes.data ?? []).map((r) => mapRow(r, viewerCoords)).filter(keep);
      const combinedPool = new Map<string, ReturnType<typeof mapRow>>();
      for (const p of [...fresh, ...reviewed]) {
        if (!combinedPool.has(p.id)) combinedPool.set(p.id, p);
      }
      const pool = [...combinedPool.values()];
      const verified = shuffle(pool.filter((profile) => profile.verified));
      const others = shuffle(pool.filter((profile) => !profile.verified));
      return {
        headingMode: "fresh",
        profiles: [...verified, ...others]
          .sort(
            (a, b) =>
              availabilityRank(b.availability) - availabilityRank(a.availability) ||
              b.rating - a.rating,
          )
          .slice(0, 3)
          .map(({ categories: _categories, ...profile }) => profile),
      };
    },
  });

  const profiles = data?.profiles ?? [];
  useEffect(() => {
    onProfilesCountChange?.(match ? profiles.length : 0);
  }, [match, profiles.length, onProfilesCountChange]);

  if (!match) return null;
  const title = feedCategoryLabel(t, match.categoryId, match.otherSub);
  const heading =
    data?.headingMode === "nearby" || nearMe.nearMe
      ? t("discoverHome.search.closestHelpers", {
          title,
          defaultValue: "Closest {{title}} helpers",
        })
      : data?.headingMode === "fresh"
        ? title
        : t(`categoryBrowse.top.${match.otherSub ?? match.categoryId}`, {
            defaultValue: t("categoryBrowse.top.fallback", { title }),
          });
  const showLocationPrompt =
    nearMe.nearMe &&
    !browserCoords &&
    browserLocationPromptAllowed() &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.geolocation);
  if (!isLoading && profiles.length === 0 && !showLocationPrompt) return null;

  return (
    <div className="mb-2 border-b border-zinc-100 pb-3 dark:border-white/10">
      {showLocationPrompt ? (
        <div className="mb-2.5 flex items-center justify-between gap-2.5 rounded-2xl border border-orange-200/80 bg-orange-50/90 px-3 py-2 text-xs shadow-2xs dark:border-orange-500/30 dark:bg-orange-500/10">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-orange-500 shadow-2xs dark:bg-zinc-900">
              <Navigation className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span className="truncate font-medium text-zinc-800 dark:text-zinc-100">
              {locationError
                ? t("discoverHome.search.locationDenied", {
                    defaultValue: "Location access denied — enable it in browser settings",
                  })
                : t("discoverHome.search.allowLocationPrompt", {
                    defaultValue: "Allow location to see the closest helpers near you",
                  })}
            </span>
          </div>
          <button
            type="button"
            disabled={locating}
            onClick={requestBrowserLocation}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-3 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-orange-600 active:scale-95 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
            ) : (
              <MapPin className="h-3 w-3" aria-hidden />
            )}
            <span>
              {t("discoverHome.search.allowLocationBtn", { defaultValue: "Allow" })}
            </span>
          </button>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2 px-2 pb-2 md:px-3">
        <h3 className="text-xs font-semibold tracking-wide text-zinc-500 md:text-sm">
          {heading}
        </h3>
        <button
          type="button"
          onClick={() => {
            onOpen?.();
            navigate(
              `${CLIENT_HELPERS_PAGE_PATH}?category=${encodeURIComponent(match.categoryId)}`,
            );
          }}
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-orange-600 transition-colors hover:text-orange-700 dark:text-orange-400 dark:hover:text-orange-300"
        >
          <span>{t("common.showMore", { defaultValue: "Show more" })}</span>
          <ChevronRight className="h-3.5 w-3.5 rtl-flip-icon" aria-hidden />
        </button>
      </div>
      {isLoading ? (
        <div className="flex gap-2 overflow-hidden px-1">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="h-[9.5rem] w-[8.5rem] shrink-0 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800"
            />
          ))}
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {profiles.map((profile) => {
            const photo = storageImageUrl(profile.photoUrl, {
              width: 180,
              height: 135,
              quality: 55,
              resize: "cover",
            });
            const shortCity = profile.city?.split(",")[0]?.trim() || null;
            const city = feedLocationDisplayLabel(t, shortCity);
            const avail = helperAvailabilityBadge(profile.availability, t, i18n.language);
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => {
                  onOpen?.();
                  navigate(`/profile/${profile.id}`);
                }}
                className="flex w-[9.75rem] shrink-0 flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none transition hover:-translate-y-0.5 dark:bg-[#1d1f21] dark:shadow-none"
              >
                <span className="relative aspect-[4/3] w-full bg-zinc-200 dark:bg-zinc-800">
                  {photo ? (
                    <img
                      src={photo}
                      alt=""
                      loading="eager"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span
                      style={{ backgroundImage: initialsGradient(profile.fullName) }}
                      className="flex h-full w-full items-center justify-center text-2xl font-black text-white drop-shadow-xs"
                    >
                      {personInitials(profile.fullName)}
                    </span>
                  )}
                  {profile.verified ? (
                    <span className="absolute end-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-sky-600 shadow-sm ring-1 ring-black/5 backdrop-blur-sm dark:bg-zinc-900/90 dark:text-sky-400 dark:ring-white/15">
                      <BadgeCheck className="h-3 w-3 shrink-0 text-sky-500" aria-hidden />
                      <span>{t("feed.global.verified", { defaultValue: "Verified" })}</span>
                    </span>
                  ) : null}
                </span>
                <span className="flex min-w-0 flex-col px-2.5 py-2">
                  <span className="truncate text-[13px] font-bold text-zinc-900 dark:text-white">
                    {profile.fullName}
                  </span>
                  {profile.ratingCount > 0 ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                      <span className="tabular-nums">{profile.rating.toFixed(1)}</span>
                      <span className="font-medium text-zinc-500">({profile.ratingCount})</span>
                    </span>
                  ) : null}
                  {city || profile.distanceKm != null ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">
                        {[
                          city,
                          profile.distanceKm != null
                            ? profile.distanceKm < 1
                              ? t("discoverHome.search.under1Km", { defaultValue: "< 1 km" })
                              : t("discoverHome.search.kmAway", {
                                  km: Math.round(profile.distanceKm),
                                  defaultValue: "{{km}} km",
                                })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  ) : null}
                  {avail ? (
                    <span
                      title={avail.label}
                      className={`mt-1.5 inline-flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold leading-snug ${avail.pillClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${avail.dotClass}`}
                        aria-hidden
                      />
                      <span className="line-clamp-2">{avail.label}</span>
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
