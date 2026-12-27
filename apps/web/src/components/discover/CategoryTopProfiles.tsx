import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Crown, Loader2, Medal, MessageCircle, Trophy } from "lucide-react";
import { ListingImageCornerBadges } from "@/components/discover/ListingImageSaveButton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { openCommunityContact } from "@/lib/communityContact";
import { supabase } from "@/lib/supabase";
import { storageImageUrl } from "@/lib/imageTransform";
import { cn } from "@/lib/utils";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { OTHER_HELP_SUBCATEGORIES } from "@/lib/serviceCategories";
import { respondsWithinCardLabel } from "@/lib/liveCanStart";
import { personInitials } from "@/lib/personInitials";

type CategoryProfile = {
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
  answersWithin: string | null;
  liveHelpWeekCount: number | null;
  liveHelpTier: "medal" | "trophy" | "crown" | null;
};

function liveHelpTierFromCount(count: number | null): "medal" | "trophy" | "crown" | null {
  if (count == null || count <= 0) return null;
  if (count === 1) return "medal";
  if (count > 10) return "crown";
  if (count > 5) return "trophy";
  return null;
}

const OTHER_SUB_IDS = new Set(OTHER_HELP_SUBCATEGORIES.map((item) => item.id));

const profileCardClass =
  "flex w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 cursor-pointer snap-start flex-col self-stretch overflow-hidden rounded-[20px] bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none transition hover:-translate-y-0.5 hover:shadow-[0_2px_6px_rgba(15,23,42,0.07),0_18px_40px_-8px_rgba(15,23,42,0.22)] dark:bg-[#1d1f21] dark:shadow-none max-md:w-[17.5rem]";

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

export function CategoryTopProfiles({
  categoryId,
  otherSub = null,
}: {
  categoryId: string;
  otherSub?: string | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile: me } = useAuth();
  const { addToast } = useToast();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["categoryTopProfiles", categoryId, otherSub],
    staleTime: 60_000,
    queryFn: async (): Promise<CategoryProfile[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, full_name, photo_url, city, bio, categories, languages, average_rating, total_ratings, is_verified",
        )
        .gte("average_rating", 4)
        .order("average_rating", { ascending: false })
        .limit(60);
      if (error) throw error;
      const ranked = (data ?? [])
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
            answersWithin: null,
            liveHelpWeekCount: null,
            liveHelpTier: null,
          };
        })
        .filter(
          (profile) =>
            profile.rating >= 4 &&
            profileMatchesCategory(profile.categories, categoryId, otherSub),
        )
        .sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount)
        .slice(0, 8);
      const ids = ranked.map((profile) => profile.id);
      if (ids.length === 0) return ranked;
      const [statRpc, weekRpc] = await Promise.all([
        supabase.rpc("get_helper_chat_response_stats", { p_helper_ids: ids }),
        supabase.rpc("get_helpers_live_help_week_counts", { p_helper_ids: ids }),
      ]);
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
      return ranked.map((profile) => {
        const liveHelpWeekCount = weekById.get(profile.id) ?? null;
        return {
          ...profile,
          answersWithin: replyById.get(profile.id) ?? null,
          liveHelpWeekCount,
          liveHelpTier: liveHelpTierFromCount(liveHelpWeekCount),
        };
      });
    },
  });

  const heading = t(`categoryBrowse.top.${otherSub ?? categoryId}`, {
    defaultValue: t("categoryBrowse.top.fallback", {
      title: feedCategoryLabel(t, categoryId, otherSub),
    }),
  });
  const visibleProfiles = useMemo(
    () => profiles.filter((profile) => profile.id !== user?.id),
    [profiles, user?.id],
  );

  const openChat = async (targetUserId: string) => {
    if (!user || !me) {
      addToast({
        title: t("categoryBrowse.signInRequired"),
        description: t("categoryBrowse.signInToMessage"),
        variant: "default",
      });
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

  if (!isLoading && visibleProfiles.length === 0) return null;

  return (
    <section className="mb-8" aria-label={heading}>
      <h2 className="mb-3 text-[22px] font-black tracking-tight text-zinc-900 dark:text-white">
        {heading}
      </h2>
      {isLoading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] dark:bg-[#1d1f21] dark:shadow-none max-md:w-[17.5rem]">
              <div className="aspect-[4/3] w-full animate-pulse bg-zinc-200 dark:bg-zinc-800" />
              <div className="flex flex-col gap-2 px-3.5 py-3">
                <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/70" />
                <div className="h-3 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/60" />
                <div className="mt-2 h-9 w-full animate-pulse rounded-full bg-orange-200/80 dark:bg-orange-500/25" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-stretch snap-x snap-mandatory gap-4 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleProfiles.map((profile, idx) => {
            const photo = storageImageUrl(profile.photoUrl, {
              width: 360,
              height: 270,
              quality: 70,
              resize: "cover",
            });
            return (
              <div
                key={profile.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/profile/${profile.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") navigate(`/profile/${profile.id}`);
                }}
                className={profileCardClass}
              >
                <div className="relative aspect-[4/3] w-full bg-zinc-200 dark:bg-zinc-800">
                  {photo ? (
                    <img
                      src={photo}
                      alt=""
                      width={360}
                      height={270}
                      loading={idx < 2 ? "eager" : "lazy"}
                      decoding="async"
                      {...(idx === 0 ? { fetchpriority: "high" } : {})}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-3xl font-black text-zinc-500">
                      {personInitials(profile.fullName || t("categoryBrowse.member"))}
                    </span>
                  )}
                  <ListingImageCornerBadges
                    verifiedLabel={profile.verified ? t("feed.sidePanel.verified") : null}
                    rating={profile.rating}
                    ratingCount={profile.ratingCount}
                  />
                  {profile.answersWithin ? (
                    <span className="absolute bottom-2 start-2 z-[2] inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-xl bg-white/90 px-2 py-1.5 text-zinc-800 shadow-sm backdrop-blur-md">
                      <MessageCircle className="h-3.5 w-3.5 shrink-0 text-purple-500" strokeWidth={2.4} aria-hidden />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-[9px] font-semibold leading-none text-zinc-500">{t("categoryBrowse.answersWithin")}</span>
                        <span className="mt-0.5 truncate text-[12px] font-black leading-none">{profile.answersWithin}</span>
                      </span>
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col px-3.5 pb-3.5 pt-2.5">
                  <p className="truncate text-[15px] font-bold text-zinc-900 dark:text-white">
                    {profile.fullName || t("categoryBrowse.member")}
                  </p>
                  <p className="mt-0.5 h-4 truncate text-[12px] font-medium text-zinc-500">
                    {feedLocationDisplayLabel(t, profile.city)}
                  </p>
                  {profile.liveHelpWeekCount != null ? (
                    <span
                      className={cn(
                        "relative mt-2 inline-flex min-w-[4.75rem] flex-col items-stretch gap-0.5 self-start rounded-xl py-1.5 pl-2.5",
                        profile.liveHelpTier ? "pr-8" : "pr-2.5",
                        "bg-gradient-to-br from-violet-600/90 to-fuchsia-600/75 text-white shadow-md ring-1 ring-inset ring-white/20",
                      )}
                      title={t("categoryBrowse.liveHelpBookingsTitle")}
                      aria-label={t("categoryBrowse.liveHelpBookingsAria", {
                        count: profile.liveHelpWeekCount,
                      })}
                    >
                      {profile.liveHelpTier ? (
                        <span
                          className="pointer-events-none absolute right-1 top-1 inline-flex items-center justify-center rounded-full bg-black/28 p-1 shadow-md ring-1 ring-inset ring-white/25 backdrop-blur-md"
                          title={
                            profile.liveHelpTier === "crown"
                              ? t("categoryBrowse.tierCrown")
                              : profile.liveHelpTier === "trophy"
                                ? t("categoryBrowse.tierTrophy")
                                : t("categoryBrowse.tierMedal")
                          }
                        >
                          {profile.liveHelpTier === "medal" ? (
                            <Medal className="h-3.5 w-3.5 text-amber-200" strokeWidth={2.25} aria-hidden />
                          ) : profile.liveHelpTier === "trophy" ? (
                            <Trophy className="h-4 w-4 text-amber-200" strokeWidth={2.35} aria-hidden />
                          ) : (
                            <Crown className="h-4 w-4 text-amber-200" strokeWidth={2.25} aria-hidden />
                          )}
                        </span>
                      ) : null}
                      <span className="text-center text-[8px] font-black uppercase leading-none tracking-[0.12em]">
                        {t("categoryBrowse.liveHelp")}
                      </span>
                      <span className="text-center text-[16px] font-black tabular-nums leading-none">
                        {profile.liveHelpWeekCount}
                      </span>
                      <span className="text-center text-[8px] font-bold uppercase leading-none tracking-wide text-white/90">
                        {t("categoryBrowse.thisWeek")}
                      </span>
                    </span>
                  ) : null}
                  <p className="mt-1.5 line-clamp-2 min-h-[2.1rem] text-[13px] font-medium leading-snug text-zinc-700 dark:text-zinc-300">
                    {profile.bio ?? ""}
                  </p>
                  <p className="mt-2 min-h-5 shrink-0 truncate text-[12px] font-semibold leading-5 text-zinc-500">
                    {profile.languages.slice(0, 3).join(" · ")}
                  </p>
                  {user?.id === profile.id ? null : (
                    <div className="mt-auto flex items-center gap-2 pt-3">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void openChat(profile.id);
                      }}
                      disabled={openingId === profile.id}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-orange-500 px-3 text-[13px] font-bold text-white transition hover:bg-orange-400 active:bg-orange-600 disabled:opacity-60"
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
                        navigate(`/profile/${profile.id}`);
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-full border border-zinc-200 bg-white px-3 text-[13px] font-semibold text-zinc-800 transition hover:bg-zinc-100 dark:border-white/15 dark:bg-white/5 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      View profile
                    </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
