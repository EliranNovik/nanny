import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BadgeCheck, Check, ChevronRight, Crown, Languages, Loader2, MapPin, Medal, MessageCircle, SlidersHorizontal, Star, Trophy } from "lucide-react";
import { LandingSignupDialog } from "@/components/landing/LandingSignupPopup";
import { AvailabilityCard, type PublicAvailability } from "@/components/profile/PublicProfileAppFeatures";
import { initialsGradient } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { parseAvailability } from "@/lib/availability";
import { openCommunityContact } from "@/lib/communityContact";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { storageImageUrl } from "@/lib/imageTransform";
import { respondsWithinCardLabel } from "@/lib/liveCanStart";
import { personInitials } from "@/lib/personInitials";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import {
  isServiceCategoryId,
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type HelperProfile = {
  id: string;
  fullName: string;
  photoUrl: string | null;
  city: string | null;
  bio: string | null;
  categories: string[];
  languages: string[];
  rating: number;
  ratingCount: number;
  verified: boolean;
  presence: "online" | "offline";
  availability: PublicAvailability | null;
  rateMin: number | null;
  rateMax: number | null;
  showRates: boolean;
  answersWithin: string | null;
  liveHelpWeekCount: number | null;
  liveHelpTier: "medal" | "trophy" | "crown" | null;
};

function liveHelpTierFromCount(count: number | null): HelperProfile["liveHelpTier"] {
  if (count == null || count <= 0) return null;
  if (count === 1) return "medal";
  if (count > 10) return "crown";
  if (count > 5) return "trophy";
  return null;
}

const CATEGORY_BADGE_CLASS: Record<string, string> = {
  cleaning: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200",
  cooking: "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200",
  pickup_delivery: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  nanny: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
  home_maintenance: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  other_help: "bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200",
  beauty_personal_care: "bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-200",
  heavy_lifting_moving: "bg-stone-200 text-stone-800 dark:bg-stone-500/25 dark:text-stone-200",
  coaching_lessons: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200",
  shopping_errands: "bg-lime-100 text-lime-800 dark:bg-lime-500/20 dark:text-lime-200",
  pet_help: "bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200",
  elderly_help: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200",
  paperwork_bureaucracy: "bg-slate-200 text-slate-800 dark:bg-slate-500/25 dark:text-slate-200",
  event_help: "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/20 dark:text-fuchsia-200",
  technical_help: "bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200",
  digital_creative: "bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-200",
  religious_community: "bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-200",
};

function profileCategoryIds(categories: string[]): string[] {
  const ids: string[] = [];
  for (const raw of categories) {
    const hint =
      catalogKeyFromHint(raw) ?? raw.trim().toLowerCase().replace(/\s+/g, "_");
    if (!hint || hint === "all_help") continue;
    if (!ids.includes(hint)) ids.push(hint);
  }
  return ids;
}

/** Drop the generic Other help parent and keep the real subcategory (or main category). */
function badgeCategoryIds(categories: string[]): string[] {
  return profileCategoryIds(categories)
    .filter((id) => id !== "other_help")
    .slice(0, 2);
}

const HELPER_FILTER_CATEGORIES = [
  ...SERVICE_CATEGORIES.filter((category) => category.id !== "other_help").map(
    (category) => category.id,
  ),
  ...OTHER_HELP_SUBCATEGORIES.map((category) => category.id),
];

function categoryBadgeClass(id: string): string {
  return (
    CATEGORY_BADGE_CLASS[id] ??
    "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
  );
}

const helperRowClass =
  "group relative flex w-full flex-col items-start gap-2.5 px-1 py-4 text-left transition-colors hover:bg-zinc-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:hover:bg-white/[0.04]";

const helperThumbClass =
  "relative h-[96px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800";

export function SearchHelperProfilesPanel({ searchQuery = "" }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile: me } = useAuth();
  const { addToast } = useToast();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [signupOpen, setSignupOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["searchHelperProfiles", "all"],
    staleTime: 60_000,
    queryFn: async (): Promise<HelperProfile[]> => {
      const pageSize = 1000;
      const rows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("profiles")
          .select(
            "id, full_name, photo_url, city, bio, categories, languages, average_rating, total_ratings, is_verified, availability",
          )
          .eq("role", "freelancer")
          .order("average_rating", { ascending: false, nullsFirst: false })
          .order("id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = data ?? [];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      const ranked = rows
        .map((row) => {
          const rating = Number(row.average_rating);
          return {
            id: row.id as string,
            fullName: (row.full_name as string | null)?.trim() || "",
            photoUrl: (row.photo_url as string | null) ?? null,
            city: (row.city as string | null)?.trim() || null,
            bio: (row.bio as string | null)?.replace(/\s+/g, " ").trim() || null,
            categories: Array.isArray(row.categories) ? (row.categories as string[]) : [],
            languages: Array.isArray(row.languages) ? (row.languages as string[]) : [],
            rating: Number.isFinite(rating) ? rating : 0,
            ratingCount: Number(row.total_ratings) || 0,
            verified: row.is_verified === true,
            presence: "offline" as const,
            availability: parseAvailability(row.availability),
            rateMin: null,
            rateMax: null,
            showRates: false,
            answersWithin: null,
            liveHelpWeekCount: null,
            liveHelpTier: null,
          };
        })
        .filter((profile) => profile.fullName.length > 0);
      const ids = ranked.map((profile) => profile.id);
      if (ids.length === 0) return ranked;
      const chunkSize = 150;
      const idChunks: string[][] = [];
      for (let index = 0; index < ids.length; index += chunkSize) {
        idChunks.push(ids.slice(index, index + chunkSize));
      }
      const [statChunks, weekChunks, presenceChunks] = await Promise.all([
        Promise.all(
          idChunks.map((chunk) =>
            supabase.rpc("get_helper_chat_response_stats", { p_helper_ids: chunk }),
          ),
        ),
        Promise.all(
          idChunks.map((chunk) =>
            supabase.rpc("get_helpers_live_help_week_counts", { p_helper_ids: chunk }),
          ),
        ),
        Promise.all(
          idChunks.map((chunk) =>
            supabase
              .from("freelancer_profiles")
              .select("user_id, available_now, live_until, hourly_rate_min, hourly_rate_max, show_rates")
              .in("user_id", chunk),
          ),
        ),
      ]);
      const statRpc = {
        error: statChunks.find((chunk) => chunk.error)?.error ?? null,
        data: statChunks.flatMap((chunk) => (Array.isArray(chunk.data) ? chunk.data : [])),
      };
      const weekRpc = {
        error: weekChunks.find((chunk) => chunk.error)?.error ?? null,
        data: weekChunks.flatMap((chunk) => (Array.isArray(chunk.data) ? chunk.data : [])),
      };
      const presenceRes = {
        error: presenceChunks.find((chunk) => chunk.error)?.error ?? null,
        data: presenceChunks.flatMap((chunk) => chunk.data ?? []),
      };
      const replyById = new Map<string, string>();
      if (!statRpc.error && Array.isArray(statRpc.data)) {
        for (const row of statRpc.data as {
          helper_id?: string;
          avg_seconds?: number | null;
          sample_count?: number | null;
        }[]) {
          if (!row.helper_id) continue;
          const label = respondsWithinCardLabel(row.avg_seconds, row.sample_count);
          if (label) replyById.set(row.helper_id, label);
        }
      }
      const weekById = new Map<string, number>();
      if (!weekRpc.error && Array.isArray(weekRpc.data)) {
        for (const row of weekRpc.data as {
          helper_id?: string | null;
          live_help_week_count?: number | string | null;
        }[]) {
          if (!row.helper_id || row.live_help_week_count == null) continue;
          const count = Number(row.live_help_week_count);
          if (Number.isFinite(count) && count > 0) {
            weekById.set(String(row.helper_id), Math.floor(count));
          }
        }
      }
      const presenceById = new Map<string, "online" | "offline">();
      const rateById = new Map<string, { min: number | null; max: number | null; show: boolean }>();
      if (!presenceRes.error) {
        for (const row of presenceRes.data ?? []) {
          if (!row.user_id) continue;
          const liveUntil = row.live_until ? new Date(row.live_until).getTime() : 0;
          const online = row.available_now === true || liveUntil > Date.now();
          presenceById.set(row.user_id, online ? "online" : "offline");
          const min = row.hourly_rate_min == null ? null : Number(row.hourly_rate_min);
          const max = row.hourly_rate_max == null ? null : Number(row.hourly_rate_max);
          rateById.set(row.user_id, {
            min: Number.isFinite(min) ? min : null,
            max: Number.isFinite(max) ? max : null,
            show: row.show_rates === true,
          });
        }
      }
      return ranked.map((profile) => {
        const liveHelpWeekCount = weekById.get(profile.id) ?? null;
        const rate = rateById.get(profile.id);
        return {
          ...profile,
          presence: presenceById.get(profile.id) ?? "offline",
          rateMin: rate?.min ?? null,
          rateMax: rate?.max ?? null,
          showRates: rate?.show ?? false,
          answersWithin: replyById.get(profile.id) ?? null,
          liveHelpWeekCount,
          liveHelpTier: liveHelpTierFromCount(liveHelpWeekCount),
        };
      });
    },
  });

  useEffect(() => {
    if (!filterOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [filterOpen]);

  const categoryLabel = (id: string) =>
    isServiceCategoryId(id)
      ? feedCategoryLabel(t, id)
      : t(`otherHelpSubcategories.${id}`, { defaultValue: feedCategoryLabel(t, id) });

  const visibleProfiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = profiles
      .filter((profile) => profile.id !== user?.id)
      .filter((profile) => {
        if (!categoryFilter) return true;
        return profileCategoryIds(profile.categories).includes(categoryFilter);
      })
      .filter((profile) => {
        if (!query) return true;
        const categories = profile.categories
          .map((id) => feedCategoryLabel(t, id).toLowerCase())
          .join(" ");
        const haystack = [
          profile.fullName,
          profile.bio,
          profile.city,
          categories,
          profile.languages.join(" "),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      });
    return matched;
  }, [categoryFilter, profiles, searchQuery, t, user?.id]);

  const openFindHelpers = () => {
    const category = categoryFilter
      ? `?category=${encodeURIComponent(categoryFilter)}`
      : "";
    navigate(`/client/helpers${category}`);
  };

  const openHire = () => {
    if (!user || !me) {
      setSignupOpen(true);
      return;
    }
    navigate("/client/create?postType=request_help");
  };

  const openChat = async (targetUserId: string) => {
    if (!user || !me) {
      setSignupOpen(true);
      return;
    }
    setOpeningId(targetUserId);
    try {
      await openCommunityContact({
        supabase,
        user,
        myRole: me.role,
        targetUserId,
        targetRole: null,
        navigate,
        addToast,
      });
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <>
    <aside
      className="hidden h-full min-h-0 w-[22rem] shrink-0 flex-col overflow-hidden border-s border-zinc-200/80 bg-white dark:border-white/10 dark:bg-[#09090b] lg:flex xl:w-[24rem]"
      aria-label={t("categoryBrowse.helpers")}
    >
      <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 pb-2 pt-5">
        <h2 className="text-[18px] font-black tracking-tight text-zinc-900 dark:text-white">
          {t("categoryBrowse.helpers")}
        </h2>
        <div className="relative" ref={filterRef}>
          <button
            type="button"
            aria-expanded={filterOpen}
            aria-haspopup="menu"
            aria-label={t("findHelpersPage.filter")}
            onClick={() => setFilterOpen((open) => !open)}
            className={cn(
              "inline-flex h-8 max-w-[10.5rem] items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition-colors",
              categoryFilter
                ? "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200 dark:bg-orange-500/15 dark:text-orange-200 dark:ring-orange-400/30"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
            <span className="truncate">
              {categoryFilter ? categoryLabel(categoryFilter) : t("findHelpersPage.filter")}
            </span>
          </button>
          {filterOpen ? (
            <div
              role="menu"
              aria-label={t("findHelpersPage.filterCategories")}
              className="absolute end-0 top-full z-30 mt-1.5 max-h-80 w-56 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl shadow-zinc-900/10 [scrollbar-width:thin] dark:border-white/10 dark:bg-zinc-900 dark:shadow-black/40"
            >
              <button
                type="button"
                role="menuitemradio"
                aria-checked={categoryFilter == null}
                onClick={() => {
                  setCategoryFilter(null);
                  setFilterOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold",
                  categoryFilter == null
                    ? "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-200"
                    : "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10",
                )}
              >
                <Check
                  className={cn("h-3.5 w-3.5 shrink-0", categoryFilter == null ? "opacity-100" : "opacity-0")}
                  aria-hidden
                />
                {t("findHelpersPage.pills.all")}
              </button>
              {HELPER_FILTER_CATEGORIES.map((id) => {
                const selected = categoryFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setCategoryFilter(id);
                      setFilterOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold",
                      selected
                        ? "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-200"
                        : "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10",
                    )}
                  >
                    <Check className={cn("h-3.5 w-3.5 shrink-0", selected ? "opacity-100" : "opacity-0")} aria-hidden />
                    <span className="truncate">{categoryLabel(id)}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3.5 pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoading ? (
          <div className="space-y-1.5">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex flex-col items-start gap-2.5 rounded-2xl p-1.5">
                <div className={cn(helperThumbClass, "animate-pulse")} />
                <div className="flex w-full flex-col gap-2">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/70" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/60" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleProfiles.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-zinc-500">
            {t("categoryBrowse.noHelpersMatch")}
          </p>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-white/10">
            {visibleProfiles.map((profile) => {
              const photo = storageImageUrl(profile.photoUrl, {
                width: 160,
                height: 160,
                quality: 80,
                resize: "cover",
              });
              const categoryBadges = badgeCategoryIds(profile.categories).map((id) => ({
                id,
                label: isServiceCategoryId(id)
                  ? feedCategoryLabel(t, id)
                  : t(`otherHelpSubcategories.${id}`, {
                      defaultValue: feedCategoryLabel(t, id),
                    }),
              }));
              const city = feedLocationDisplayLabel(t, profile.city);
              const budget =
                profile.showRates && (profile.rateMin != null || profile.rateMax != null)
                  ? profile.rateMin == null ||
                    profile.rateMax == null ||
                    profile.rateMin === profile.rateMax
                    ? t("publicProfileFeatures.rateSingle", {
                        rate: profile.rateMin ?? profile.rateMax,
                      })
                    : t("publicProfileFeatures.rateRange", {
                        min: profile.rateMin,
                        max: profile.rateMax,
                      })
                  : null;
              return (
                <div
                  key={profile.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/profile/${profile.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") navigate(`/profile/${profile.id}`);
                  }}
                  className={helperRowClass}
                >
                  {profile.verified ? (
                    <span className="pointer-events-none absolute top-2 end-2 inline-flex items-center gap-0.5 text-[11px] font-bold leading-none text-sky-500">
                      <BadgeCheck className="h-4 w-4" fill="#0ea5e9" color="#ffffff" aria-hidden />
                      {t("feed.global.verified")}
                    </span>
                  ) : null}
                  <span className="flex w-full items-center gap-3">
                    <span className={helperThumbClass}>
                      {photo ? (
                        <img src={photo} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span
                          className="flex h-full w-full items-center justify-center text-lg font-black text-white"
                          style={{ backgroundImage: initialsGradient(profile.fullName || profile.id) }}
                        >
                          {personInitials(profile.fullName)}
                        </span>
                      )}
                      {profile.presence === "online" ? (
                        <span
                          className="pointer-events-none absolute bottom-1.5 end-1.5 z-10 flex h-3.5 w-3.5 items-center justify-center"
                          role="status"
                          aria-label={t("categoryBrowse.online")}
                        >
                          <span className="absolute -inset-1 rounded-full bg-emerald-400/35 blur-[3px]" />
                          <span className="absolute inset-[-3px] animate-ping rounded-full bg-emerald-400/45 motion-reduce:animate-none" />
                          <span className="relative h-2.5 w-2.5 rounded-full border-[1.5px] border-white bg-emerald-500 shadow-[0_0_8px_2px_rgba(16,185,129,0.85)] dark:border-zinc-950" />
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className={cn("flex items-center gap-1", profile.verified && "pe-20")}>
                        <span className="truncate text-[15px] font-bold leading-snug text-zinc-900 dark:text-white">
                          {profile.fullName}
                        </span>
                      </span>
                      {profile.rating > 0 ? (
                        <span className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-zinc-700 dark:text-zinc-200">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
                          <span className="tabular-nums">{profile.rating.toFixed(1)}</span>
                          {profile.ratingCount > 0 ? (
                            <span className="font-medium text-zinc-500">({profile.ratingCount})</span>
                          ) : null}
                        </span>
                      ) : null}
                      {city ? (
                        <span className="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-zinc-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span className="truncate">{city}</span>
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="flex w-full min-w-0 flex-col items-start text-left">
                  {categoryBadges.length > 0 ? (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {categoryBadges.map((item) => (
                        <span
                          key={item.id}
                          className={cn(
                            "max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            categoryBadgeClass(item.id),
                          )}
                        >
                          {item.label}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  <AvailabilityCard value={profile.availability} compact />
                  {budget ? (
                    <span className="mt-2 text-[14px] font-bold tabular-nums text-orange-600 dark:text-orange-300">
                      {budget}
                    </span>
                  ) : null}
                  {profile.answersWithin ? (
                    <span className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-zinc-700 dark:text-zinc-200">
                      <MessageCircle className="h-3.5 w-3.5 shrink-0 text-purple-500" strokeWidth={2.4} aria-hidden />
                      <span className="text-zinc-500">{t("categoryBrowse.answersWithin")}</span>
                      <span>{profile.answersWithin}</span>
                    </span>
                  ) : null}
                  {profile.liveHelpWeekCount != null ? (
                    <span
                      className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-zinc-700 dark:text-zinc-200"
                      title={
                        profile.liveHelpTier === "crown"
                          ? t("categoryBrowse.tierCrown")
                          : profile.liveHelpTier === "trophy"
                            ? t("categoryBrowse.tierTrophy")
                            : profile.liveHelpTier === "medal"
                              ? t("categoryBrowse.tierMedal")
                              : t("categoryBrowse.liveHelpBookingsTitle")
                      }
                    >
                      {profile.liveHelpTier === "crown" ? (
                        <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                      ) : profile.liveHelpTier === "trophy" ? (
                        <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                      ) : profile.liveHelpTier === "medal" ? (
                        <Medal className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                      ) : null}
                      <span className="tabular-nums">{profile.liveHelpWeekCount}</span>
                      <span className="font-medium text-zinc-500">
                        {t("categoryBrowse.liveHelp")} · {t("categoryBrowse.thisWeek")}
                      </span>
                    </span>
                  ) : null}
                  {profile.bio ? (
                    <p className="mt-2 line-clamp-2 text-[13px] font-medium leading-snug text-zinc-700 dark:text-zinc-300">
                      {profile.bio}
                    </p>
                  ) : null}
                  {profile.languages.length > 0 ? (
                    <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-zinc-500">
                      <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{profile.languages.slice(0, 3).join(" · ")}</span>
                    </p>
                  ) : null}
                  <span className="mt-3 flex w-full gap-2">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void openChat(profile.id);
                      }}
                      disabled={openingId === profile.id}
                      className="inline-flex h-9 min-w-0 flex-[1.35] items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600 px-3 text-[13px] font-bold text-white shadow-sm transition hover:from-orange-500 hover:via-orange-600 hover:to-orange-700 active:from-orange-600 active:to-orange-700 disabled:opacity-60"
                    >
                      {openingId === profile.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <MessageCircle className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                      )}
                      {t("categoryBrowse.message")}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openHire();
                      }}
                      className="inline-flex h-9 min-w-0 flex-1 items-center justify-center rounded-full border border-orange-500 bg-white px-2.5 text-[13px] font-bold text-orange-600 transition hover:bg-orange-50 active:bg-orange-100 dark:bg-transparent dark:text-orange-300 dark:hover:bg-orange-500/10"
                    >
                      {t("categoryBrowse.hire")}
                    </button>
                  </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-zinc-200/80 px-3.5 py-3 dark:border-white/10">
        <button
          type="button"
          onClick={openFindHelpers}
          className="inline-flex h-10 w-full items-center justify-center gap-0.5 rounded-full bg-orange-50 text-sm font-bold text-orange-700 transition hover:bg-orange-100 active:scale-[0.98] dark:bg-orange-500/15 dark:text-orange-300"
        >
          {t("common.showMore")}
          <ChevronRight className="h-4 w-4 rtl-flip-icon" aria-hidden />
        </button>
      </div>
    </aside>
    <LandingSignupDialog
      open={signupOpen}
      idPrefix="search-message-"
      onOpenChange={setSignupOpen}
    />
    </>
  );
}
