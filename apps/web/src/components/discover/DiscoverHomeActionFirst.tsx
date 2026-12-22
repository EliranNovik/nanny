import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  CalendarDays,
  ChevronRight,
  Clock,
  Plus,
  Radio,
  Search,
  UsersRound,
  Zap,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { X } from "lucide-react";
import { Footer } from "@/components/Footer";
import { cn } from "@/lib/utils";
import { MobileSnapBottomSheet } from "@/components/ui/MobileSnapBottomSheet";
import {
  mobileBottomSheetSlideAnimationClass,
  mobileTallBottomSheetDialogClass,
  mobileSheetSafePaddingBottom,
} from "@/lib/mobileModalLayout";
import { useAuth } from "@/context/AuthContext";
import { useKycGate } from "@/context/KycGateContext";
import { trackEvent } from "@/lib/analytics";
import {
  freelancerLiveCountdownTarget,
  isFreelancerInActive24hLiveWindow,
} from "@/lib/freelancerLiveWindow";
import { supabase } from "@/lib/supabase";
import {
  navigateToHelpersBrowse,
  navigateToWorkBrowseRequests,
} from "@/lib/discoverBrowseNavigate";
import type { DiscoverHomeCategoryFilter, DiscoverHomeListingSort } from "@/lib/discoverHomeCategoryFilter";
import { discoverCategoryBrowsePath, isOtherHelpSubcategoryId, EMPTY_LISTING_FILTERS } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeListingFilters } from "@/lib/discoverHomeCategoryFilter";
import { DISCOVER_PRIMARY_HERO_IMAGES } from "@/components/discover/discoverHomeHeroImages";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { recordFirstMeaningfulAction } from "@/lib/sessionConversionAnalytics";
import { matchesCommunityRequestsIncoming } from "@/lib/communityRequestsNotificationFilter";
import { useDiscoverLiveAvatars } from "@/hooks/data/useDiscoverFeed";
import { useFreelancerRequests } from "@/hooks/data/useFreelancerRequests";
import { useDiscoverOpenHelpRequests } from "@/hooks/data/useDiscoverOpenHelpRequests";
import { registerDiscoverHomeQuickMoreOpener } from "@/lib/discoverHomeQuickMoreBridge";
import { useDiscoverHomeOverlayLock } from "@/hooks/useDiscoverHomeOverlayLock";
import { writeDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import {
  ALL_HELP_CATEGORY_ID,
  DISCOVER_HOME_CATEGORIES,
  isServiceCategoryId,
} from "@/lib/serviceCategories";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { LiveTimer } from "@/components/LiveTimer";
import { ExplorePendingResponses } from "@/components/discover/ExplorePendingResponses";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import { DiscoverHomeMyLiveHelpJobs } from "@/components/discover/DiscoverHomeMyLiveHelpJobs";
import { UserSearch } from "@/components/UserSearch";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";

type HomeMode = "hire" | "work";

type Props = {
  homeMode: HomeMode;
  workPrimaryPath: string;
  createRequestPath: string;
};

/** Same stack + padding for both hire/work heroes; flex-1 + shared min-heights keeps both modes aligned in the desktop grid row. */
const heroInnerClassName =
  "relative flex min-h-[10rem] flex-1 flex-col sm:min-h-[11rem] md:min-h-[240px]";

const heroStackClassName =
  "relative z-10 flex min-h-0 flex-1 flex-col justify-end px-5 pb-4 pt-5 sm:px-6 sm:pb-4 sm:pt-5 md:w-[min(62%,38rem)] md:px-10 md:pb-[5.75rem] md:pt-8";

const heroTopBlockClassName = "flex max-w-2xl flex-col gap-3.5 md:gap-4";

const heroTitleBlockClassName = "max-w-[min(100%,28rem)] space-y-2.5 pr-1 sm:max-w-[34rem] md:space-y-3";

const heroHeadlineClassName =
  "text-[1.85rem] font-semibold leading-[1.12] tracking-[-0.025em] text-inherit text-balance sm:text-[2.35rem] md:text-[3rem] lg:text-[3.35rem]";

const heroSubClassName =
  "max-w-[28rem] text-[14px] font-normal leading-relaxed opacity-75 sm:text-[15px] md:text-[16px]";

function DiscoverHeroBrandMark({
  className,
  logoClassName,
}: {
  className?: string;
  logoClassName?: string;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/95 py-1 pe-3.5 ps-1 text-zinc-950 shadow-[0_10px_24px_-14px_rgba(0,0,0,0.55)] backdrop-blur-md dark:border-white/12 dark:bg-zinc-950/80 dark:text-white dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.85)]",
        className,
      )}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt=""
        className={cn(
          "h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm dark:ring-white/15",
          logoClassName,
        )}
      />
      <span className="pe-0.5 text-[15px] font-semibold lowercase leading-none tracking-[-0.045em]">
        tebnu
      </span>
    </span>
  );
}

/** Soften only the photo's inner edge. The picture itself stays full color. */
function heroPhotoMaskStyle(rtl: boolean): CSSProperties {
  const dir = rtl ? "to left" : "to right";
  const mask = `linear-gradient(${dir}, transparent 0%, #000 18%, #000 100%)`;
  return {
    WebkitMaskImage: mask,
    maskImage: mask,
  };
}

export function DiscoverHomeActionFirst({
  homeMode,
  workPrimaryPath,
  createRequestPath,
}: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const urlCategory = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const raw = params.get("category");
    if (!raw || !isServiceCategoryId(raw)) return null;
    const sub = params.get("sub");
    return {
      category: raw as DiscoverHomeCategoryFilter,
      sub: raw === "other_help" && isOtherHelpSubcategoryId(sub) ? sub : null,
    };
  }, [location.search]);
  const [pickedCategory, setPickedCategory] = useState<{
    search: string;
    category: DiscoverHomeCategoryFilter;
    sub: string | null;
  } | null>(null);
  const categoryFilter =
    pickedCategory && pickedCategory.search === location.search
      ? pickedCategory.category
      : (urlCategory?.category ?? "all");
  const otherSubFilter =
    pickedCategory && pickedCategory.search === location.search
      ? pickedCategory.sub
      : (urlCategory?.sub ?? null);
  const [listingSort, setListingSort] = useState<DiscoverHomeListingSort>("newest");
  const [listingFilters, setListingFilters] = useState<DiscoverHomeListingFilters>(EMPTY_LISTING_FILTERS);
  const { user, profile } = useAuth();
  const { guardKycAction } = useKycGate();
  const isHire = homeMode === "hire";
  const isRtl = i18n.dir() === "rtl";
  const { data: liveAvatarsPayload } = useDiscoverLiveAvatars(user?.id);
  const categoryAvatars = liveAvatarsPayload?.byCategory ?? {};
  const { data: frData } = useFreelancerRequests(user?.id);

  const pendingSubRef = useRef<string | null | undefined>(undefined);

  const openCategoryPage = useCallback((id: DiscoverHomeCategoryFilter) => {
    if (id === "all") return;
    const sub =
      id === "other_help"
        ? pendingSubRef.current !== undefined
          ? pendingSubRef.current
          : null
        : null;
    pendingSubRef.current = undefined;
    navigate(discoverCategoryBrowsePath(id, isHire ? "hire" : "work", sub));
  }, [isHire, navigate]);

  const setOtherSubFilter = useCallback((sub: string | null) => {
    pendingSubRef.current = sub;
    setPickedCategory((prev) => ({
      search: window.location.search,
      category:
        prev && prev.search === window.location.search ? prev.category : "other_help",
      sub,
    }));
  }, []);

  useEffect(() => {
    if (!urlCategory) return;
    const scroll = window.setTimeout(() => {
      const target = Array.from(
        document.querySelectorAll<HTMLElement>("[data-discover-results]"),
      ).find((el) => el.offsetParent !== null);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(scroll);
  }, [urlCategory]);

  const [pendingWorkRequestsOpen, setPendingWorkRequestsOpen] = useState(false);
  const [quickMoreOpen, setQuickMoreOpen] = useState(false);
  const [quickMoreSheetExpanded, setQuickMoreSheetExpanded] = useState(true);
  const fetchOpenHelpPool =
    !isHire && !!user?.id && profile?.role !== "freelancer";
  const { data: openHelpRows = [] } = useDiscoverOpenHelpRequests(
    fetchOpenHelpPool,
    user?.id,
  );
  /** Prefer auth user id if profile row is still hydrating (common on `/client/home`). */
  const viewerId = profile?.id ?? user?.id ?? null;
  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile]);
  const [freelancerLiveMeta, setFreelancerLiveMeta] = useState<{
    live_until: string | null;
    available_now: boolean | null;
  }>({ live_until: null, available_now: null });

  const loadFreelancerLiveMeta = useCallback(async () => {
    if (!viewerId || isHire) return;
    const { data, error } = await supabase
      .from("freelancer_profiles")
      .select("live_until, available_now")
      .eq("user_id", viewerId)
      .maybeSingle();
    if (error) {
      console.warn("[DiscoverHomeActionFirst] live_until:", error);
      setFreelancerLiveMeta({ live_until: null, available_now: null });
      return;
    }
    setFreelancerLiveMeta({
      live_until: data?.live_until ?? null,
      available_now: data?.available_now ?? null,
    });
  }, [viewerId, isHire]);

  useEffect(() => {
    void loadFreelancerLiveMeta();
  }, [loadFreelancerLiveMeta]);

  useEffect(() => {
    registerDiscoverHomeQuickMoreOpener(() => setQuickMoreOpen(true));
    return () => registerDiscoverHomeQuickMoreOpener(null);
  }, []);

  useEffect(() => {
    if (quickMoreOpen) setQuickMoreSheetExpanded(true);
  }, [quickMoreOpen]);

  useDiscoverHomeOverlayLock(quickMoreOpen || pendingWorkRequestsOpen);

  /** Clients + freelancers both persist 24h go-live on `freelancer_profiles` — refetch when returning to the tab. */
  useEffect(() => {
    if (isHire) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void loadFreelancerLiveMeta();
    };
    window.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [isHire, loadFreelancerLiveMeta]);

  /** Helpers list / Discover helpers use the strict 24h go-live window — match dock + hero FAB. */
  const isInActive24hGoLiveWindow =
    !isHire &&
    isFreelancerInActive24hLiveWindow({ live_until: freelancerLiveMeta.live_until });

  /** Total live helper slots across Discover home categories (same pool as the strip). */
  const hireLiveHelperCount = useMemo(() => {
    let n = 0;
    for (const cat of DISCOVER_HOME_CATEGORIES) {
      if (cat.id === ALL_HELP_CATEGORY_ID) continue;
      if (!isServiceCategoryId(cat.id)) continue;
      const avs = categoryAvatars[cat.id];
      if (Array.isArray(avs)) n += avs.length;
    }
    return n;
  }, [categoryAvatars]);

  /** Live requests: freelancer inbox count or client open-help RPC rows (same rules as the strip). */
  const workLivePostCount = useMemo(() => {
    if (!user?.id) return 0;
    if (profile?.role === "freelancer") {
      return (frData?.inboundNotifications ?? []).filter((n) =>
        matchesCommunityRequestsIncoming(n, {
          excludeClientId: user.id,
        }),
      ).length;
    }
    return openHelpRows.length;
  }, [frData, openHelpRows, profile?.role, user?.id]);



  const myRequestsCount = useMemo(() => {
    return (frData?.myOpenRequests ?? []).length;
  }, [frData]);

  const pendingWorkRequestsCount = useMemo(() => {
    return (frData?.inboundNotifications ?? []).filter((n) =>
      Boolean(n.isConfirmed),
    ).length;
  }, [frData]);

  /**
   * Mobile: the More-actions sheet is the only quick-action surface; the
   * standalone "Find requests" FAB is gone — the action lives inside this sheet
   * (opened from the 3-dot button on the "You're live" strip).
   */
  function renderQuickActionDockMobile() {
    const badgeRow =
      "ml-auto flex h-8 min-w-[2rem] items-center justify-center rounded-full px-2 text-[15px] font-black tabular-nums text-white bg-orange-500 shadow-md";

    const quickMoreBody = (
      <div className={cn("flex flex-col gap-1 bg-background p-2", mobileSheetSafePaddingBottom)}>
            {isHire ? (
              <>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                  onClick={() => {
                    setQuickMoreOpen(false);
                    trackEvent("discover_actions_post_request", {
                      mode: homeMode,
                      source: "quick_more",
                    });
                    writeDiscoverHomeIntent("hire");
                    guardKycAction("start_request", () => {
                      navigate(createRequestPath);
                      recordFirstMeaningfulAction("home_primary_create_request");
                    });
                  }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                    <Zap className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold text-foreground">
                      {t("nav.startRequest")}
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      Get help from people near you
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                  onClick={() => {
                    setQuickMoreOpen(false);
                    trackEvent("discover_actions_browse_helpers", { mode: homeMode });
                    navigateToHelpersBrowse(navigate);
                  }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                    <Search className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold text-foreground">Find helpers</span>
                    <span className="text-[13px] text-muted-foreground">Browse who’s available</span>
                  </span>
                  {hireLiveHelperCount > 0 ? (
                    <span className={badgeRow}>
                      {hireLiveHelperCount > 99 ? "99+" : hireLiveHelperCount}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                  onClick={() => {
                    setQuickMoreOpen(false);
                    navigate("/my-requests");
                  }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
                    <ClipboardList className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold text-foreground">My requests</span>
                    <span className="text-[13px] text-muted-foreground">Your open requests</span>
                  </span>
                  {myRequestsCount > 0 ? (
                    <span className={badgeRow}>{myRequestsCount > 9 ? "9+" : myRequestsCount}</span>
                  ) : null}
                </button>
              </>
            ) : (
              <>
                {isInActive24hGoLiveWindow ? (
                  <div className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <span className="relative flex h-5 w-5 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
                        <span className="relative inline-flex h-5 w-5 rounded-full bg-emerald-500" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-extrabold text-foreground">
                        You&apos;re live
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        Visible to people nearby
                        {freelancerLiveCountdownTarget(freelancerLiveMeta) ? (
                          <>
                            {" · "}
                            <LiveTimer
                              countdownTo={freelancerLiveCountdownTarget(freelancerLiveMeta)!}
                              render={({ time }) => <span>{time}</span>}
                            />
                          </>
                        ) : null}
                      </span>
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                    onClick={() => {
                      setQuickMoreOpen(false);
                      trackEvent("discover_actions_go_live", {
                        mode: homeMode,
                        source: "quick_more",
                      });
                      writeDiscoverHomeIntent("work");
                      guardKycAction("go_live", () => {
                        navigate(workPrimaryPath);
                        recordFirstMeaningfulAction("home_primary_work");
                      });
                    }}
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <Radio className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-extrabold text-foreground">
                        {t("nav.goLive")}
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        Be seen by people near you
                      </span>
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                  onClick={() => {
                    setQuickMoreOpen(false);
                    trackEvent("discover_actions_browse_requests", { mode: homeMode });
                    navigateToWorkBrowseRequests(navigate, profile);
                  }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <UsersRound className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold text-foreground">Find requests</span>
                    <span className="text-[13px] text-muted-foreground">Live requests near you</span>
                  </span>
                  {workLivePostCount > 0 ? (
                    <span className={badgeRow}>
                      {workLivePostCount > 99 ? "99+" : workLivePostCount}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-muted/80 active:bg-muted"
                  onClick={() => {
                    setQuickMoreOpen(false);
                    setPendingWorkRequestsOpen(true);
                  }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <Clock className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold text-foreground">Pending</span>
                    <span className="text-[13px] text-muted-foreground">Responses to confirm</span>
                  </span>
                  {pendingWorkRequestsCount > 0 ? (
                    <span className={badgeRow}>
                      {pendingWorkRequestsCount > 9 ? "9+" : pendingWorkRequestsCount}
                    </span>
                  ) : null}
                </button>
              </>
            )}
          </div>
    );

    const quickMoreSheet = quickMoreOpen ? (
      <MobileSnapBottomSheet
        expanded={quickMoreSheetExpanded}
        onExpandedChange={(next) => {
          setQuickMoreSheetExpanded(next);
          if (!next) setQuickMoreOpen(false);
        }}
        onDismiss={() => setQuickMoreOpen(false)}
        hidePeek
        heightMode="content"
        maxHeight="min(85dvh, 640px)"
        ariaLabel={t("discover.moreActions", { defaultValue: "More discover actions" })}
        className="z-[140]"
      >
        <p className="sr-only">More actions</p>
        {quickMoreBody}
      </MobileSnapBottomSheet>
    ) : null;

    // The "Find requests" entry lives exclusively inside the More-actions sheet on
    // mobile; the standalone floating FAB is intentionally removed (avoids a
    // duplicate CTA next to the "You're live" strip).
    return <>{quickMoreSheet}</>;
  }

  function renderDesktopWorkLiveBadge() {
    if (isHire) return null;
    if (!isInActive24hGoLiveWindow) return null;
    const liveUntil = freelancerLiveCountdownTarget(freelancerLiveMeta);
    return (
      <div className="pointer-events-none absolute end-24 top-[4.75rem] z-[21] hidden md:block">
        <div className="inline-flex items-center gap-2 rounded-md border border-black/10 bg-white/70 px-2.5 py-1.5 text-[11px] font-medium tracking-wide text-zinc-800 backdrop-blur-md dark:border-white/15 dark:bg-black/35 dark:text-white">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
            <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/70 motion-reduce:animate-none" />
            <span className="relative block h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span>Live</span>
          {liveUntil ? (
            <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
              <LiveTimer
                countdownTo={liveUntil}
                render={({ time }) => <span>{time}</span>}
              />
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  function renderDesktopHeroQuickActions() {
    const buttonBase =
      "group/btn flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-[13.5px] font-semibold tracking-tight transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.42)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";
    const primary = isHire
      ? "border-transparent bg-white text-orange-700 shadow-sm hover:bg-orange-50 hover:text-orange-600"
      : "border-transparent bg-white text-emerald-800 shadow-sm hover:bg-emerald-50 hover:text-emerald-700";
    const secondary =
      "border-zinc-200/80 bg-white text-zinc-900 shadow-sm hover:border-white hover:bg-white/95";
    if (isHire) {
      return (
        <div className="pointer-events-auto absolute bottom-5 start-6 end-6 z-[50] hidden items-center md:flex">
          <div className="flex w-full max-w-[48rem] items-center rounded-2xl bg-white p-1.5 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.35)] ring-1 ring-black/5 dark:bg-zinc-900 dark:ring-white/10">
            <UserSearch
              size="lg"
              guideId="search"
              placeholder={t("discoverHome.searchPlaceholder")}
              className="relative z-[30] min-w-0 flex-1"
              inputClassName="!h-10 !border-0 !bg-transparent !shadow-none !ring-0 focus:!ring-0 text-zinc-900 dark:text-white"
              endSlot={
                <HomeListingSortButton
                  value={listingSort}
                  onChange={setListingSort}
                  filters={listingFilters}
                  onFiltersChange={setListingFilters}
                  tone="orange"
                />
              }
            />
            <div className="mx-1.5 h-7 w-px shrink-0 bg-zinc-200 dark:bg-white/15" aria-hidden />
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-guide="post-request"
                onClick={() => {
                  trackEvent("discover_hero_quick_post_request", { mode: "hire" });
                  guardKycAction("start_request", () => navigate(createRequestPath));
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-orange-700 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                <span className="whitespace-nowrap">{t("discoverHome.actions.postRequest")}</span>
              </button>
              <button
                type="button"
                data-guide="find-helpers"
                onClick={() => {
                  trackEvent("discover_hero_quick_find_helpers", { mode: "hire" });
                  navigate("/client/helpers");
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 text-[13px] font-semibold text-zinc-900 transition hover:bg-zinc-200 active:scale-[0.98] dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <Search className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" strokeWidth={2.25} />
                <span className="whitespace-nowrap">{t("discoverHome.actions.findHelpers")}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-auto absolute bottom-5 start-6 z-[22] hidden w-[min(420px,46%)] grid-cols-2 gap-2.5 md:grid">
        <button
          type="button"
          onClick={() => {
            trackEvent("discover_hero_quick_go_live", { mode: "work" });
            guardKycAction("go_live", () => navigate(workPrimaryPath));
          }}
          className={cn(buttonBase, primary)}
        >
          <Radio className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover/btn:scale-110" strokeWidth={2.25} />
          {isInActive24hGoLiveWindow
            ? t("discoverHome.actions.live")
            : t("discoverHome.actions.goLive")}
        </button>
        <button
          type="button"
          data-guide="post-offer"
          onClick={() => {
            trackEvent("discover_hero_quick_post_offer", { mode: "work" });
            guardKycAction("share_post", () =>
              navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`),
            );
          }}
          className={cn(buttonBase, secondary, "hover:text-emerald-800")}
        >
          <Plus className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover/btn:scale-110" strokeWidth={2.25} />
          {t("discoverHome.actions.postOffer")}
        </button>
      </div>
    );
  }

  /** Desktop hero overlay: live help jobs, bottom-aligned with action buttons. */
  function renderHeroMyContentSummary() {
    return (
      <div
        className={cn(
          "pointer-events-auto absolute z-[24] hidden w-[min(18.5rem,38%)] flex-col justify-end gap-2 md:flex",
          "bottom-5 end-6",
        )}
      >
        <DiscoverHomeMyLiveHelpJobs mode={isHire ? "hire" : "work"} variant="hero" />
      </div>
    );
  }

  function renderExplorePromoBanner() {
    const promotesEvents = isHire;
    return (
      <button
        type="button"
        onClick={() => navigate(GLOBAL_POSTS_PATH)}
        className={cn(
          "group relative mt-4 flex min-h-[132px] w-full items-center overflow-hidden rounded-[24px] px-5 py-5 text-left text-white shadow-[0_10px_30px_rgba(15,23,42,0.16)] transition-transform hover:-translate-y-0.5 active:scale-[0.99] md:mr-auto md:max-w-[860px]",
          promotesEvents ? "bg-violet-700" : "bg-teal-800",
        )}
      >
        <img
          src={
            promotesEvents
              ? "/images/tebnu-events-banner.jpg"
              : "/images/tebnu-community-banner.jpg"
          }
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[52%] object-cover object-center transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          decoding="async"
        />
        <span className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/20 to-transparent" />
        <span
          className={cn(
            "absolute inset-y-0 left-0 w-[68%]",
            promotesEvents
              ? "bg-gradient-to-r from-violet-800 via-violet-700/95 to-violet-700/10"
              : "bg-gradient-to-r from-teal-900 via-teal-800/95 to-teal-800/10",
          )}
        />
        <span className="relative z-10 min-w-0 max-w-[58%] flex-1">
          <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/25">
            {promotesEvents ? (
              <CalendarDays className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            ) : (
              <UsersRound className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            )}
          </span>
          <span className="block text-lg font-black leading-tight">
            {promotesEvents ? "Events happening near you" : "Discover your community"}
          </span>
          <span className="mt-1 block text-sm font-semibold text-white/85">
            {promotesEvents
              ? "Meet people and join something new"
              : "See stories and posts from people nearby"}
          </span>
        </span>
        <ChevronRight className="absolute bottom-4 right-4 z-10 h-6 w-6 transition-transform group-hover:translate-x-1 rtl-flip-icon" />
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-3 max-md:min-h-0 max-md:flex-1 md:gap-5",
      )}
    >
      {renderQuickActionDockMobile()}
      <div className={cn("flex flex-1 md:hidden flex-col gap-0", "pb-24")}>
        {isHire ? (
          <div className="px-4 pt-3">
            <UserSearch
              size="lg"
              guideId="search"
              placeholder={t("discoverHome.searchPlaceholder")}
              className="mx-0 w-full max-w-none"
              inputClassName="h-12 border border-black/[0.04] bg-zinc-100 text-[15px] shadow-none focus:bg-zinc-100 dark:border-white/10 dark:bg-zinc-900 dark:focus:bg-zinc-900"
            />
          </div>
        ) : null}
        {isHire ? (
          <div className="flex flex-col px-0 pb-6">
            <div className="w-full px-4 pt-4 pb-1">
              <DiscoverHomeMyLiveHelpJobs mode="hire" />
            </div>
            <DiscoverHomeCategoryFilterRow
              variant="hire"
              layout="pills"
              selected={categoryFilter}
              onSelect={openCategoryPage}
              otherSubFilter={otherSubFilter}
              onOtherSubFilterChange={setOtherSubFilter}
              className="px-4 pt-3 pb-3"
            />
            <div data-discover-results="" className="w-full scroll-mt-24 px-4 pt-1 pb-2">
              <DiscoverHomeOffersForYou
                categoryFilter="all"
                viewerLocation={viewerLocation}
                listingSort={listingSort}
                onListingSortChange={setListingSort}
                listingFilters={listingFilters}
                onListingFiltersChange={setListingFilters}
                groupByCategory
                showSortButton={false}
              />
              {renderExplorePromoBanner()}
            </div>
          </div>
        ) : (
          <>
            <div className="w-full px-4 pt-3 pb-1">
              <DiscoverHomeMyLiveHelpJobs mode="work" />
            </div>
            <div data-guide="find-requests" className="px-4 pt-3 pb-5">
            <DiscoverHomeCategoryFilterRow
              variant="work"
              selected={categoryFilter}
              onSelect={openCategoryPage}
              otherSubFilter={otherSubFilter}
              onOtherSubFilterChange={setOtherSubFilter}
            />
            </div>
            <div data-discover-results="" className="scroll-mt-24">
              <DiscoverHomePostedHelpRequests
                enabled
                categoryFilter="all"
                viewerLocation={viewerLocation}
                listingSort={listingSort}
                listingFilters={listingFilters}
                className="w-full px-4 pt-3 pb-2"
                groupByCategory
              />
            </div>
            <div className="px-4">{renderExplorePromoBanner()}</div>
          </>
        )}
      </div>

      {/* ===== DESKTOP ONLY LAYOUT ===== */}
      <div
        className={cn(
          "hidden md:flex md:flex-col md:gap-5 md:overflow-visible",
        )}
      >
        <div className="flex w-full shrink-0 flex-col gap-4 md:gap-5 lg:gap-6">
          <div className={cn("flex min-h-0 min-w-0 flex-col gap-4 md:h-full", !isHire && "hidden")}>
            <section
              className={cn(
                "relative mx-auto flex min-h-0 w-full max-w-full flex-1 flex-col rounded-2xl text-left text-white shadow-sm ring-1 ring-white/15 md:mx-auto md:max-w-[66rem] group md:min-h-0",
                "bg-orange-700 transition-all duration-500",
              )}
            >
              {renderDesktopHeroQuickActions()}
              <div className={cn(heroInnerClassName, "min-h-0 md:h-full")}>
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                  <img
                    src={DISCOVER_PRIMARY_HERO_IMAGES.hire}
                    alt=""
                    className="pointer-events-none absolute inset-y-0 end-0 h-full w-[58%] object-cover object-[center_15%] transition-transform duration-700 group-hover:scale-[1.02]"
                    style={heroPhotoMaskStyle(isRtl)}
                    decoding="async"
                    {...{ fetchpriority: "high" }}
                  />
                </div>
                <DiscoverHeroBrandMark className="absolute end-5 top-5 z-[26]" />
                <div className={heroStackClassName}>
                  <div
                    className={cn(
                      heroTopBlockClassName,
                      isRtl && "ml-auto items-end text-right",
                    )}
                  >
                    <div className="min-w-0">
                      <div className={cn(heroTitleBlockClassName, "pr-0")}>
                        <h2 className={heroHeadlineClassName}>
                          {t("discoverHome.heroHire.title")}
                        </h2>
                        <p className={heroSubClassName}>
                          {t("discoverHome.heroHire.sub")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                {renderHeroMyContentSummary()}
              </div>
            </section>
          </div>
          
            <section
            className={cn(
              "relative mx-auto flex min-h-0 w-full max-w-full flex-col overflow-hidden rounded-2xl text-left text-white shadow-sm ring-1 ring-white/15 md:mx-auto md:max-w-[66rem] group md:h-full md:min-h-0",
              "bg-emerald-800 transition-all duration-500",
              isHire && "hidden"
            )}
          >
              {renderDesktopWorkLiveBadge()}
              {renderDesktopHeroQuickActions()}
              <div className={cn(heroInnerClassName, "min-h-0 md:h-full")}>
                <img
                  src={DISCOVER_PRIMARY_HERO_IMAGES.work}
                  alt=""
                  className="pointer-events-none absolute inset-y-0 end-0 h-full w-[58%] object-cover object-[center_15%] transition-transform duration-700 group-hover:scale-[1.02]"
                  style={heroPhotoMaskStyle(isRtl)}
                  decoding="async"
                  {...{ fetchpriority: "high" }}
                />
                <DiscoverHeroBrandMark className="absolute end-5 top-5 z-[26]" />
                <div className={heroStackClassName}>
                  <div
                    className={cn(
                      heroTopBlockClassName,
                      isRtl && "ml-auto items-end text-right",
                    )}
                  >
                    <div className="min-w-0">
                      <div className={cn(heroTitleBlockClassName, "pr-0")}>
                        <h2 className={heroHeadlineClassName}>
                          {t("discoverHome.heroWork.title")}
                        </h2>
                        <p className={heroSubClassName}>
                          {t("discoverHome.heroWork.sub")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                {renderHeroMyContentSummary()}
              </div>
            </section>
        </div>

        <div className={cn("flex items-start gap-6 pt-2", !isHire && "hidden")}>
          <div className="min-w-0 flex-1 px-0.5 pt-3">
            <div data-discover-results="" className="scroll-mt-24">
              <DiscoverHomeOffersForYou
                categoryFilter="all"
                viewerLocation={viewerLocation}
                listingSort={listingSort}
                onListingSortChange={setListingSort}
                listingFilters={listingFilters}
                onListingFiltersChange={setListingFilters}
                showSortButton={false}
                groupByCategory
              />
            </div>
            {renderExplorePromoBanner()}
          </div>
        </div>

        <div className={cn("flex items-start gap-6 pt-2", isHire && "hidden")}>
          <div className="min-w-0 flex-1">
            <div data-guide="find-requests" className="min-w-0 px-0.5 pt-2">
              <DiscoverHomePostedHelpRequests
                enabled
                categoryFilter="all"
                viewerLocation={viewerLocation}
                listingSort={listingSort}
                listingFilters={listingFilters}
                className="px-1 pt-2 pb-1"
                groupByCategory
              />
            </div>
            <div className="px-1">{renderExplorePromoBanner()}</div>
          </div>
        </div>
        <div className="mt-6 overflow-hidden rounded-2xl">
          <Footer />
        </div>
      </div>

      {/* Pending Work Requests Modal */}
      <Dialog open={pendingWorkRequestsOpen} onOpenChange={setPendingWorkRequestsOpen}>
        <DialogContent
          aria-describedby={undefined}
          className={cn(
          "flex flex-col gap-0 overflow-hidden border-0 p-0 shadow-2xl",
          mobileTallBottomSheetDialogClass,
          mobileBottomSheetSlideAnimationClass,
          "md:max-h-[min(90vh,48rem)] md:max-w-4xl md:rounded-2xl"
        )}>
          <DialogHeader className="shrink-0 border-b border-border/30 bg-background/95 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-xl font-black tracking-tight">Pending responses</DialogTitle>
              <DialogClose className="rounded-full p-2 text-muted-foreground hover:bg-muted active:scale-95">
                <X className="h-6 w-6" strokeWidth={2.5} />
              </DialogClose>
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-zinc-950 p-4">
            <ExplorePendingResponses variant="modal" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
