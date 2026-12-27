import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ChevronLeft, ChevronRight, Flag, MoreHorizontal, Share2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { useToast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase";
import { queryKeys } from "@/hooks/data/keys";
import { warmProfilePostDetail } from "@/lib/warmProfilePostDetail";
import { storageImageUrl } from "@/lib/imageTransform";
import { CategorySparseActions } from "@/components/discover/CategorySparseActions";
import { ListingImageCornerBadges, ListingImageSaveButton } from "@/components/discover/ListingImageSaveButton";
import {
  fetchDiscoverOffersForYou,
  offerMatchesCategoryFilter,
  type DiscoverOfferForYou,
} from "@/lib/fetchDiscoverOffersForYou";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import { precomputedFromProfilePostOverlay } from "@/lib/profilePostTranslations";
import { bidirectionalTextProps } from "@/lib/textDirection";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import {
  buildProfilePostSharePayloadSync,
  copyTextToClipboard,
  isolatedOfferPostPath,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { haversineDistanceKm } from "@/lib/geo";
import { feedCategoryLabel, feedLocationDisplayLabel, type ViewerLocation } from "@/lib/globalFeedPostUi";
import {
  listingCityPart,
  listingUserNotes,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import type { DiscoverHomeCategoryFilter, DiscoverHomeListingSort, DiscoverHomeListingFilters } from "@/lib/discoverHomeCategoryFilter";
import {
  discoverCategoryBrowsePath,
  discoverHomeCategoryGroups,
} from "@/lib/discoverHomeCategoryFilter";
import { matchesListingFilters, EMPTY_LISTING_FILTERS } from "@/lib/discoverHomeCategoryFilter";
import { cn } from "@/lib/utils";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { personInitials } from "@/lib/personInitials";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";
import { ReportPostDialog } from "@/components/profile/ReportPostDialog";

const HOME_LISTING_GRID_CLASS =
  "grid grid-cols-1 items-stretch gap-4 md:grid-cols-3 xl:grid-cols-4 md:gap-x-4 md:gap-y-5";

function HomeListingCardSkeleton({
  tone,
  stacked = false,
  stackOnMobile = false,
  carousel = false,
}: {
  tone: "orange" | "emerald";
  stacked?: boolean;
  stackOnMobile?: boolean;
  carousel?: boolean;
}) {
  const accent = tone === "orange" ? "bg-orange-100 dark:bg-orange-500/15" : "bg-emerald-100 dark:bg-emerald-500/15";
  const categoryRow = carousel && stackOnMobile && !stacked;
  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] dark:bg-[#1d1f21] dark:shadow-none",
        stacked
          ? "h-auto w-[18.5rem] shrink-0 snap-start flex-col sm:w-[20rem] md:w-[22rem] lg:w-[24rem]"
          : categoryRow
            ? "h-[10rem] w-full flex-row gap-2.5 pe-2 md:h-auto md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] md:shrink-0 md:snap-start md:flex-col md:gap-0 md:pe-0"
            : carousel
              ? "h-auto w-[19rem] shrink-0 snap-start flex-col md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)]"
              : "h-[10rem] w-full flex-row gap-2.5 pe-2 md:h-auto md:flex-col md:gap-0 md:pe-0",
      )}
    >
      <div
        className={cn(
          "shrink-0 animate-pulse bg-zinc-200 dark:bg-zinc-800",
          stacked || (carousel && !stackOnMobile)
            ? "aspect-[4/3] w-full"
            : "w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <div className="h-6 w-6 shrink-0 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-700 md:h-7 md:w-7" />
          <div className="h-3 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className={cn("h-4 w-14 animate-pulse rounded-full", accent)} />
        </div>
        <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
        <div className="h-3.5 w-3/5 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-700/80" />
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/60" />
          <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-100 dark:bg-zinc-800" />
        </div>
      </div>
    </div>
  );
}

function listingNameInitials(name: string): string {
  return personInitials(name);
}

const MAX_CARD_NOTES = 140;

function cardNotes(text: string): string {
  const decoded = decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
  if (decoded.length <= MAX_CARD_NOTES) return decoded;
  return `${decoded.slice(0, MAX_CARD_NOTES).trim()}…`;
}

function trimUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function DiscoverNearbyOfferCard({
  offer,
  layout,
  isLanding,
  viewerLocation,
  saved,
  saveBusy,
  onToggleSave,
  menuOpen,
  onToggleMenu,
  onOpen,
  onShare,
  onReport,
  canReport,
  stackOnMobile = false,
  priority = false,
}: {
  offer: DiscoverOfferForYou;
  layout: "grid" | "carousel";
  isLanding: boolean;
  viewerLocation: ViewerLocation | null;
  saved: boolean;
  saveBusy: boolean;
  onToggleSave: () => void;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onOpen: () => void;
  onShare: () => void;
  onReport: () => void;
  canReport: boolean;
  /** Category page: row cards in a vertical list on phones, carousel from md up. */
  stackOnMobile?: boolean;
  priority?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const postMediaUrl = trimUrl(offer.imageUrl);
  const authorPhotoUrl = trimUrl(offer.authorPhotoUrl);
  const categoryArt = categoryIllustrationSrc(
    offer.categoryId,
    offer.customCategory,
  );
  const resizedMediaUrl = postMediaUrl
    ? storageImageUrl(postMediaUrl, {
        width: 480,
        height: 360,
        quality: 72,
        resize: "cover",
      }) || postMediaUrl
    : null;
  const listingImageUrl = resizedMediaUrl || categoryArt;
  const viewerLat = viewerLocation?.lat;
  const viewerLng = viewerLocation?.lng;
  const hasCoords =
    offer.locationLat != null &&
    offer.locationLng != null &&
    typeof viewerLat === "number" &&
    typeof viewerLng === "number" &&
    Number.isFinite(viewerLat) &&
    Number.isFinite(viewerLng);
  const km = hasCoords
    ? haversineDistanceKm(viewerLat, viewerLng, offer.locationLat!, offer.locationLng!)
    : null;
  const localizedLocation = feedLocationDisplayLabel(
    t,
    listingCityPart(offer.locationLabel),
  );
  const categoryLabel = feedCategoryLabel(t, offer.categoryId, offer.customCategory);
  const listingTitle = decodeHtmlEntities(
    localizedListingTitle(t, {
      kind: "offer",
      categoryLabel,
      location: localizedLocation,
    }) || offer.title,
  )
    .replace(/\s+/g, " ")
    .trim();
  const freeText = cardNotes(
    listingUserNotes(
      offer.caption,
      offer.generatedBody,
      offer.generatedTitle,
    ),
  );
  const translation = useContentTranslation({
    contentKind: "profile_post",
    contentId: offer.id,
    title: null,
    body: freeText || null,
    enabled: Boolean(freeText),
    autoTranslate: true,
    precomputed: precomputedFromProfilePostOverlay(offer.translation_overlay),
  });
  const displayNotes = cardNotes(translation.displayBody ?? freeText);
  const notesToShow =
    displayNotes &&
    displayNotes.toLocaleLowerCase() !== listingTitle.toLocaleLowerCase()
      ? displayNotes
      : "";
  const titleLayout = bidirectionalTextProps(listingTitle);
  const notesLayout = notesToShow ? bidirectionalTextProps(notesToShow) : null;
  const locationLine = localizedLocation
    ? km != null
      ? t("discover.offerLocationFromYou", {
          location: localizedLocation,
          km: km.toFixed(1),
        })
      : localizedLocation
    : null;
  const timeAgo = formatDistanceToNow(new Date(offer.createdAt), {
    addSuffix: true,
    locale: dateFnsLocaleFor(i18n.language),
  });

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "group flex h-[10rem] w-full cursor-pointer items-stretch gap-2.5 overflow-hidden rounded-[20px] p-0 pe-2 text-left md:h-full md:flex-col md:gap-0 md:self-stretch md:pe-0",
        layout === "carousel" &&
          (stackOnMobile
            ? "md:!h-auto md:!flex-col md:!gap-0 md:!pe-0 md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] md:shrink-0 md:snap-start"
            : isLanding
            ? "!h-auto !flex-col !gap-0 !pe-0 w-[18.5rem] shrink-0 snap-start sm:w-[20rem] md:!w-[22rem] lg:!w-[24rem]"
            : "!h-auto !flex-col !gap-0 !pe-0 w-[19rem] shrink-0 snap-start md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)]"),
        isLanding
          ? "bg-white shadow-[0_12px_32px_-18px_rgba(24,24,27,0.28)] outline-none transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-20px_rgba(24,24,27,0.35)] active:opacity-90 dark:bg-[#1d1f21] dark:shadow-none"
          : "bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-[0_2px_6px_rgba(15,23,42,0.07),0_18px_40px_-8px_rgba(15,23,42,0.22)] active:opacity-80 dark:bg-[#1d1f21] dark:shadow-none",
        "focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-800",
          layout === "carousel" && !stackOnMobile
            ? "aspect-[4/3] w-full"
            : "w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto",
        )}
      >
        {!postMediaUrl ? (
          <img
            src={categoryArt}
            alt=""
            aria-hidden
            width={480}
            height={360}
            className="absolute inset-0 h-full w-full object-cover object-center"
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            {...(priority ? { fetchpriority: "high" } : {})}
          />
        ) : (
          <img
            src={listingImageUrl}
            alt=""
            width={480}
            height={360}
            className="relative z-[1] h-full w-full object-cover object-center"
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            {...(priority ? { fetchpriority: "high" } : {})}
          />
        )}
        <ListingImageSaveButton
          saved={saved}
          busy={saveBusy}
          label={saved ? t("categoryBrowse.removeSaved") : t("categoryBrowse.saveOffer")}
          onToggle={onToggleSave}
        />
        <ListingImageCornerBadges
          verifiedLabel={offer.authorVerified ? t("feed.global.verified") : null}
          rating={offer.authorRating}
          ratingCount={offer.authorRatingCount}
        />
        {offer.budgetLabel ? (
          <span className="absolute bottom-2.5 end-2.5 z-[2] hidden md:inline-flex">
            <span className="inline-flex rounded-full bg-orange-700 px-3.5 py-1.5 text-[16px] font-bold leading-none text-white shadow-md">
              {offer.budgetLabel.endsWith("/hr")
                ? t("categoryBrowse.perHour", { amount: offer.budgetLabel.slice(0, -3) })
                : offer.budgetLabel}
            </span>
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-col",
          layout === "carousel" && !stackOnMobile
            ? "w-full justify-start px-3.5 pb-3.5 pt-2.5"
            : "w-0 flex-1 basis-0 justify-center md:h-auto md:w-full md:min-h-0 md:flex-1 md:basis-auto md:justify-start md:px-4 md:pb-3 md:pt-2.5",
        )}
      >
        <span className="mb-1 flex min-w-0 items-center gap-1.5">
          <Avatar className="h-6 w-6 md:h-7 md:w-7">
            <AvatarImage src={authorPhotoUrl ?? undefined} alt="" />
            <AvatarFallback className="text-[10px] font-bold">
              {listingNameInitials(offer.authorName)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate text-[12px] font-semibold text-zinc-800 dark:text-zinc-100 md:text-[13px]">
            {offer.authorName}
          </span>
          {categoryLabel ? (
            <span className="max-w-[46%] shrink-0 truncate rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {categoryLabel}
            </span>
          ) : null}
        </span>
        <p
          className={cn(
            "mt-0.5 line-clamp-2 w-full break-normal text-[15px] font-bold leading-tight text-zinc-900 [overflow-wrap:normal] [word-break:normal] dark:text-white md:text-[16px]",
            titleLayout.className,
          )}
          dir={titleLayout.dir}
        >
          {listingTitle}
        </p>
        <p
          className={cn(
            "mt-0.5 line-clamp-2 w-full break-normal text-[13px] font-medium leading-tight text-zinc-700 [overflow-wrap:normal] [word-break:normal] dark:text-zinc-300 md:text-[14px]",
            notesLayout?.className,
          )}
          dir={notesLayout?.dir}
        >
          {notesToShow}
        </p>
        <p className="mt-0.5 truncate text-[12px] font-medium text-zinc-500 dark:text-zinc-400 md:hidden">
          {[locationLine, timeAgo].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div className="relative mt-auto flex shrink-0 items-end self-end pb-2.5 pe-0.5 md:mx-4 md:mb-3.5 md:mt-auto md:w-[calc(100%-2rem)] md:items-center md:justify-between md:gap-2 md:self-stretch md:p-0 md:pb-3.5">
        <p className="hidden min-w-0 flex-1 truncate text-[12px] font-medium leading-none text-zinc-500 dark:text-zinc-400 md:block md:text-[13px]">
          {[locationLine, timeAgo].filter(Boolean).join(" · ")}
        </p>
        <button
          type="button"
          aria-label={t("categoryBrowse.offerOptions")}
          aria-expanded={menuOpen}
          onClick={(event) => {
            event.stopPropagation();
            onToggleMenu();
          }}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200/90 bg-zinc-50 text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.96] dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>
        {menuOpen ? (
          <div
            onClick={(event) => event.stopPropagation()}
            className="absolute bottom-full end-0 z-30 mb-1.5 w-44 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <button
              type="button"
              onClick={onShare}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              {t("categoryBrowse.share")}
            </button>
            {canReport ? (
              <button
                type="button"
                onClick={onReport}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
              >
                <Flag className="h-3.5 w-3.5 shrink-0" />
                {t("feed.report.menu")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DiscoverHomeOffersForYou({
  className,
  categoryFilter = "all",
  otherSubFilter = null,
  viewerLocation = null,
  listingSort = "newest",
  onListingSortChange,
  listingFilters = EMPTY_LISTING_FILTERS,
  onListingFiltersChange,
  showSortButton = true,
  layout = "grid",
  hideHeading = false,
  headingText,
  variant = "default",
  showCarouselNav = true,
  hideWhenEmpty = false,
  fallbackToAllWhenEmpty = false,
  preferredCategoryId = null,
  carouselRef: carouselRefProp,
  searchQuery = "",
  groupByCategory = false,
  sparseActions = null,
  stackOnMobile = false,
  carouselEndSlot = null,
  gridClassName = HOME_LISTING_GRID_CLASS,
  excludeOwn = false,
}: {
  className?: string;
  categoryFilter?: DiscoverHomeCategoryFilter;
  otherSubFilter?: string | null;
  viewerLocation?: ViewerLocation | null;
  listingSort?: DiscoverHomeListingSort;
  onListingSortChange?: (next: DiscoverHomeListingSort) => void;
  listingFilters?: DiscoverHomeListingFilters;
  onListingFiltersChange?: (next: DiscoverHomeListingFilters) => void;
  showSortButton?: boolean;
  layout?: "grid" | "carousel";
  hideHeading?: boolean;
  headingText?: string;
  variant?: "default" | "landing";
  showCarouselNav?: boolean;
  hideWhenEmpty?: boolean;
  fallbackToAllWhenEmpty?: boolean;
  preferredCategoryId?: string | null;
  carouselRef?: RefObject<HTMLDivElement>;
  searchQuery?: string;
  /** Home tab: one horizontal row per category, with a More button. */
  groupByCategory?: boolean;
  /** Category page: fill leftover row space with actions when there are fewer than four posts. */
  sparseActions?: { categoryId: string; otherSub: string | null } | null;
  /** Phones: vertical list of row cards. md and up stay a horizontal carousel. */
  stackOnMobile?: boolean;
  /** Rendered inside the carousel row when 2 or fewer cards are shown. */
  carouselEndSlot?: ReactNode;
  gridClassName?: string;
  excludeOwn?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { user, profile } = useAuth();
  const [savingOfferId, setSavingOfferId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [shareModal, setShareModal] = useState<ShareLinkModalData | null>(null);
  const [reportPostId, setReportPostId] = useState<string | null>(null);
  const localCarouselRef = useRef<HTMLDivElement>(null);
  const categoryRowRefs = useRef(new Map<string, HTMLDivElement>());
  const carouselRef = carouselRefProp ?? localCarouselRef;
  const isAdmin = profile?.is_admin === true;
  const offerLimit = isAdmin ? 200 : categoryFilter === "all" ? 48 : 80;
  const excludeUserId = isAdmin ? null : user?.id;

  const { data: savedOfferIds = new Set<string>() } = useQuery({
    queryKey: queryKeys.profilePostSaves(user?.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_post_favorites")
        .select("post_id")
        .eq("user_id", user!.id);
      if (error) throw error;
      return new Set((data ?? []).map((row) => row.post_id as string));
    },
  });

  const toggleOfferSave = async (offerId: string) => {
    if (!user?.id) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    const saved = savedOfferIds.has(offerId);
    setSavingOfferId(offerId);
    try {
      if (saved) {
        const { error } = await supabase
          .from("profile_post_favorites")
          .delete()
          .eq("user_id", user.id)
          .eq("post_id", offerId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("profile_post_favorites")
          .insert({ user_id: user.id, post_id: offerId });
        if (error) throw error;
      }
      queryClient.setQueryData<Set<string>>(queryKeys.profilePostSaves(user.id), (prev) => {
        const next = new Set(prev ?? []);
        if (saved) next.delete(offerId);
        else next.add(offerId);
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["community", "profilePostsFeed"] });
      addToast({
        title: saved ? "Removed from saved" : "Offer saved",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Could not save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setSavingOfferId(null);
    }
  };

  const viewerLocale = i18n.language;
  const { data: offers = [], isLoading } = useQuery({
    queryKey: queryKeys.discoverOffersForYou(
      excludeUserId,
      offerLimit,
      categoryFilter,
      otherSubFilter,
      viewerLocale,
    ),
    queryFn: () =>
      fetchDiscoverOffersForYou(
        excludeUserId,
        offerLimit,
        categoryFilter,
        otherSubFilter,
        viewerLocale,
      ),
    staleTime: 60_000,
  });

  const matchedCount = offers.filter((offer) =>
    offerMatchesCategoryFilter(
      offer.categoryId,
      offer.customCategory,
      categoryFilter,
      otherSubFilter,
    ),
  ).length;

  const needFallback =
    fallbackToAllWhenEmpty &&
    !isLoading &&
    matchedCount < 8;
  const { data: fallbackOffers = [] } = useQuery({
    queryKey: queryKeys.discoverOffersForYou(excludeUserId, 48, "all", null, viewerLocale),
    queryFn: () => fetchDiscoverOffersForYou(excludeUserId, 48, "all", null, viewerLocale),
    staleTime: 60_000,
    enabled: needFallback,
  });

  const visibleOffers = useMemo(() => {
    const matched = offers.filter((offer) =>
      offerMatchesCategoryFilter(
        offer.categoryId,
        offer.customCategory,
        categoryFilter,
        otherSubFilter,
      ),
    );
    if (!fallbackToAllWhenEmpty) return matched;
    if (matched.length >= 8) return matched;
    const seen = new Set(matched.map((offer) => offer.id));
    const extras = fallbackOffers.filter((offer) => !seen.has(offer.id));
    return [...matched, ...extras];
  }, [
    offers,
    fallbackOffers,
    categoryFilter,
    otherSubFilter,
    fallbackToAllWhenEmpty,
  ]);

  const filteredOffers = useMemo(() => {
    const lat = viewerLocation?.lat;
    const lng = viewerLocation?.lng;
    const query = searchQuery.trim().toLowerCase();
    return visibleOffers.filter((offer) => {
      const distanceKm =
        offer.locationLat != null &&
        offer.locationLng != null &&
        typeof lat === "number" &&
        typeof lng === "number" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
          ? haversineDistanceKm(lat, lng, offer.locationLat, offer.locationLng)
          : null;
      if (
        !matchesListingFilters(
          {
            createdAt: offer.createdAt,
            when: null,
            categoryId: offer.categoryId,
            customCategory: offer.customCategory,
            rating: offer.authorRating,
            distanceKm,
          },
          listingFilters,
        )
      ) {
        return false;
      }
      if (excludeOwn && user?.id && offer.authorId === user.id) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        offer.title,
        offer.caption,
        offer.authorName,
        offer.locationLabel,
        offer.categoryLabel,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [excludeOwn, listingFilters, searchQuery, user?.id, viewerLocation, visibleOffers]);

  const sortedOffers = useMemo(() => {
    const postedAt = (offer: (typeof visibleOffers)[number]) =>
      new Date(offer.createdAt).getTime();
    const distanceKm = (offer: (typeof visibleOffers)[number]) => {
      const lat = viewerLocation?.lat;
      const lng = viewerLocation?.lng;
      if (
        offer.locationLat == null ||
        offer.locationLng == null ||
        typeof lat !== "number" ||
        typeof lng !== "number" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        return null;
      }
      return haversineDistanceKm(lat, lng, offer.locationLat, offer.locationLng);
    };
    return [...filteredOffers].sort((a, b) => {
      if (preferredCategoryId) {
        const aMatch = offerMatchesCategoryFilter(
          a.categoryId,
          a.customCategory,
          preferredCategoryId,
        )
          ? 0
          : 1;
        const bMatch = offerMatchesCategoryFilter(
          b.categoryId,
          b.customCategory,
          preferredCategoryId,
        )
          ? 0
          : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
      }
      if (listingSort === "oldest") return postedAt(a) - postedAt(b);
      if (listingSort === "reviews") {
        const ratingDiff = (b.authorRating ?? -1) - (a.authorRating ?? -1);
        if (ratingDiff !== 0) return ratingDiff;
        return postedAt(b) - postedAt(a);
      }
      if (listingSort === "category") {
        return feedCategoryLabel(t, a.categoryId, a.customCategory).localeCompare(
          feedCategoryLabel(t, b.categoryId, b.customCategory),
        );
      }
      if (listingSort === "nearest") {
        const aKm = distanceKm(a);
        const bKm = distanceKm(b);
        if (aKm == null && bKm == null) return postedAt(b) - postedAt(a);
        if (aKm == null) return 1;
        if (bKm == null) return -1;
        return aKm - bKm;
      }
      return postedAt(b) - postedAt(a);
    });
  }, [filteredOffers, listingSort, preferredCategoryId, t, viewerLocation]);

  const categoryRows = useMemo(() => {
    if (!groupByCategory) return [];
    return discoverHomeCategoryGroups(sortedOffers, (offer, categoryId) =>
      offerMatchesCategoryFilter(offer.categoryId, offer.customCategory, categoryId),
    ).map((row) => ({ ...row, offers: row.items }));
  }, [groupByCategory, sortedOffers]);

  const openOffer = (postId: string) => {
    warmProfilePostDetail(queryClient, postId);
    navigate(isolatedOfferPostPath(postId));
  };

  const handleShareOffer = async (offer: (typeof sortedOffers)[number]) => {
    const payload = buildProfilePostSharePayloadSync({
      postId: offer.id,
      authorName: offer.authorName,
      caption: offer.caption,
      title: offer.title,
      body: offer.caption,
    });
    let sharedViaNative = false;
    if (isTouchMobileShareEnvironment()) {
      const native = await shareViaNativeSheet(payload);
      if (native === "cancelled") return;
      sharedViaNative = native === "shared";
    }
    if (!sharedViaNative) {
      const copied = await copyTextToClipboard(payload.url);
      setShareModal({
        ...payload,
        autoCopied: copied,
        preview: {
          imageUrl:
            offer.imageUrl ||
            categoryIllustrationSrc(offer.categoryId, offer.customCategory),
          eyebrow: t("share.offerEyebrow", { defaultValue: "Offer" }),
          title: offer.title,
          subtitle: offer.caption,
        },
      });
      if (copied) {
        addToast({
          title: "Link copied",
          description: "Paste anywhere to share this offer.",
          variant: "success",
        });
      }
    }
  };

  const renderOfferCard = (offer: (typeof sortedOffers)[number], priority = false) => (
    <DiscoverNearbyOfferCard
      key={offer.id}
      priority={priority}
      offer={offer}
      layout={groupByCategory ? "carousel" : layout}
      isLanding={isLanding}
      viewerLocation={viewerLocation}
      saved={savedOfferIds.has(offer.id)}
      saveBusy={savingOfferId === offer.id}
      onToggleSave={() => void toggleOfferSave(offer.id)}
      menuOpen={openMenuId === offer.id}
      onToggleMenu={() =>
        setOpenMenuId((current) => (current === offer.id ? null : offer.id))
      }
      onOpen={() => openOffer(offer.id)}
      onShare={() => {
        setOpenMenuId(null);
        void handleShareOffer(offer);
      }}
      canReport={user?.id !== offer.authorId}
      stackOnMobile={stackOnMobile}
      onReport={() => {
        setOpenMenuId(null);
        if (!user?.id) {
          openGuestAuthPrompt({ variant: "engage" });
          return;
        }
        setReportPostId(offer.id);
      }}
    />
  );

  const isLanding = variant === "landing";
  const scrollCarousel = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (el) el.scrollBy({ left: direction * (el.clientWidth * 0.78), behavior: "smooth" });
  };

  if (isLoading && offers.length === 0) {
    const skeletonCount = layout === "carousel" ? 4 : 5;
    return (
      <section className={cn("w-full", className)} aria-label={t("discover.offersForYou")}>
        {hideHeading || groupByCategory ? null : (
          <div className="mb-5 h-7 w-48 animate-pulse rounded bg-orange-100 dark:bg-orange-500/15" />
        )}
        <div
          className={
            layout === "carousel"
              ? stackOnMobile
                ? "flex flex-col gap-4 md:flex-row md:overflow-hidden"
                : "flex gap-4 overflow-hidden"
              : gridClassName
          }
        >
          {Array.from({ length: skeletonCount }, (_, i) => (
            <HomeListingCardSkeleton
              key={i}
              tone="orange"
              stacked={isLanding}
              carousel={layout === "carousel"}
              stackOnMobile={stackOnMobile}
            />
          ))}
        </div>
      </section>
    );
  }

  if (sortedOffers.length === 0) {
    if (hideWhenEmpty || sparseActions) return null;
    if (offers.length === 0 && fallbackOffers.length === 0) return null;
  }

  const carouselArrowButtonClass = isLanding
    ? "flex h-11 w-11 items-center justify-center rounded-full bg-zinc-950 text-white shadow-[0_14px_32px_-16px_rgba(24,24,27,0.7)] transition hover:scale-105 hover:bg-orange-600 active:scale-95"
    : "flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 active:scale-[0.96] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700";

  const carouselArrows = showCarouselNav && layout === "carousel" && sortedOffers.length > 0 ? (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label="Scroll left"
        onClick={() => scrollCarousel(-1)}
        className={carouselArrowButtonClass}
      >
        <ChevronLeft className="h-4 w-4 rtl-flip-icon" />
      </button>
      <button
        type="button"
        aria-label="Scroll right"
        onClick={() => scrollCarousel(1)}
        className={carouselArrowButtonClass}
      >
        <ChevronRight className="h-4 w-4 rtl-flip-icon" />
      </button>
    </div>
  ) : null;

  return (
    <section className={cn("w-full", className)} aria-label={t("discover.offersForYou")}>
      {groupByCategory ? null : hideHeading ? (
        showCarouselNav && layout === "carousel" && !stackOnMobile && sortedOffers.length > 0 ? (
          <div className="mb-4 flex justify-end md:hidden">{carouselArrows}</div>
        ) : null
      ) : (
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-[24px] font-black tracking-tight text-orange-700 dark:text-orange-400 sm:text-2xl">
          {headingText || t("discover.offersForYou")}
        </h2>
        <div className="flex items-center gap-2">
          {carouselArrows}
          {showSortButton && onListingSortChange ? (
            <HomeListingSortButton
              value={listingSort}
              onChange={onListingSortChange}
              filters={listingFilters}
              onFiltersChange={onListingFiltersChange}
              tone="orange"
            />
          ) : null}
        </div>
      </div>
      )}

      {(!groupByCategory && sortedOffers.length === 0) ||
      (groupByCategory && categoryRows.length === 0) ? (
        <div className="rounded-[18px] border border-dashed border-zinc-200/80 bg-zinc-50/60 px-4 py-8 text-center dark:border-zinc-700 dark:bg-zinc-800/60">
          <p className="text-[15px] font-semibold text-foreground sm:text-sm">
            {t("discover.noSortMatch", {
              sort: t(`discoverHome.filters.${categoryFilter}`),
            })}
          </p>
          <p className="mt-1 text-[15px] text-muted-foreground sm:text-sm">
            {t("discover.tryAnotherSort")}
          </p>
        </div>
      ) : groupByCategory ? (
        <div className="flex flex-col gap-7">
          {categoryRows.map((row, rowIdx) => (
            <div key={row.id}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="min-w-0 truncate text-[22px] font-black tracking-tight text-zinc-900 dark:text-white">
                  {feedCategoryLabel(t, row.browseCategoryId, row.browseSub) || row.label}
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        discoverCategoryBrowsePath(row.browseCategoryId, "hire", row.browseSub),
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-orange-50 px-3 py-1.5 text-sm font-bold text-orange-700 transition hover:bg-orange-100 active:scale-[0.98] dark:bg-orange-500/15 dark:text-orange-300"
                  >
                    {t("discoverHome.showMore", { defaultValue: "Show more" })}
                    <ChevronRight className="h-4 w-4 rtl-flip-icon" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll left"
                    onClick={() => {
                      const el = categoryRowRefs.current.get(row.id);
                      el?.scrollBy({ left: -el.clientWidth * 0.82, behavior: "smooth" });
                    }}
                    className="hidden h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 active:scale-[0.96] md:flex dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <ChevronLeft className="h-4 w-4 rtl-flip-icon" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll right"
                    onClick={() => {
                      const el = categoryRowRefs.current.get(row.id);
                      el?.scrollBy({ left: el.clientWidth * 0.82, behavior: "smooth" });
                    }}
                    className="hidden h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 active:scale-[0.96] md:flex dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <ChevronRight className="h-4 w-4 rtl-flip-icon" />
                  </button>
                </div>
              </div>
              <div
                ref={(node) => {
                  if (node) categoryRowRefs.current.set(row.id, node);
                  else categoryRowRefs.current.delete(row.id);
                }}
                className="flex items-stretch gap-4 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {row.offers.map((offer, idx) => renderOfferCard(offer, rowIdx === 0 && idx < 2))}
                {row.offers.length < 4 ? (
                  <CategorySparseActions
                    categoryId={row.browseCategoryId}
                    otherSub={row.browseSub}
                    kinds={(["request", "offer"] as const).slice(0, 4 - row.offers.length)}
                  />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={cn(layout === "carousel" && isLanding && "relative")}>
        <div
          ref={layout === "carousel" ? carouselRef : undefined}
          className={
            layout === "carousel"
              ? stackOnMobile
                ? "flex flex-col gap-4 md:snap-x md:snap-mandatory md:flex-row md:items-stretch md:overflow-x-auto md:pb-3 md:scroll-smooth md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden"
                : cn(
                  "flex overflow-x-auto pb-3 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                  isLanding
                    ? "w-full snap-x snap-proximity gap-5 px-5 scroll-ps-5 sm:px-8 sm:scroll-ps-8 lg:px-12 lg:scroll-ps-12"
                    : "snap-x snap-mandatory items-stretch gap-4",
                )
              : gridClassName
          }
        >
          {sortedOffers.map((offer, idx) => renderOfferCard(offer, idx < 2))}
          {layout === "carousel" && carouselEndSlot && sortedOffers.length <= 2
            ? carouselEndSlot
            : null}
          {sparseActions && sortedOffers.length < 4 ? (
            <CategorySparseActions
              categoryId={sparseActions.categoryId}
              otherSub={sparseActions.otherSub}
              kinds={["request"]}
              stackOnMobile={stackOnMobile}
            />
          ) : null}
        </div>
        </div>
      )}
      <ReportPostDialog
        open={reportPostId != null}
        onOpenChange={(open) => {
          if (!open) setReportPostId(null);
        }}
        reporterId={user?.id ?? null}
        postId={reportPostId}
      />
      <ShareLinkModal
        open={Boolean(shareModal)}
        onOpenChange={(open) => {
          if (!open) setShareModal(null);
        }}
        url={shareModal?.url ?? ""}
        title={shareModal?.title ?? ""}
        text={shareModal?.text ?? ""}
        autoCopied={shareModal?.autoCopied ?? false}
        preview={shareModal?.preview}
      />
    </section>
  );
}
