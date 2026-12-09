import { useMemo, useRef, useState, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { BadgeCheck, ChevronLeft, ChevronRight, MoreHorizontal, Share2, Star } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { useToast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase";
import { queryKeys } from "@/hooks/data/keys";
import { ListingImageSaveButton } from "@/components/discover/ListingImageSaveButton";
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
import { matchesListingFilters, EMPTY_LISTING_FILTERS } from "@/lib/discoverHomeCategoryFilter";
import { cn } from "@/lib/utils";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";

const HOME_LISTING_GRID_CLASS =
  "grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 min-[1440px]:grid-cols-5";
const NEARBY_OFFER_KM = 45;

function HomeListingCardSkeleton({
  tone,
  stacked = false,
}: {
  tone: "orange" | "emerald";
  stacked?: boolean;
}) {
  const accent = tone === "orange" ? "bg-orange-100 dark:bg-orange-500/15" : "bg-emerald-100 dark:bg-emerald-500/15";
  const button = tone === "orange" ? "bg-orange-200/80 dark:bg-orange-500/25" : "bg-emerald-200/80 dark:bg-emerald-500/25";
  return (
    <div
      className={cn(
        "flex items-stretch gap-3 overflow-hidden rounded-[20px] bg-white pe-3 shadow-[0_5px_20px_rgba(15,23,42,0.08)] dark:bg-[#1d1f21]",
        stacked
          ? "h-auto flex-col pe-0"
          : "h-[10rem] md:h-auto md:flex-col md:pe-0",
      )}
    >
      <div
        className={cn(
          "shrink-0 animate-pulse bg-zinc-200 dark:bg-zinc-800",
          stacked
            ? "aspect-[4/3] w-full"
            : "w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto",
        )}
      />
      <div className="min-w-0 flex-1 space-y-2 py-1 md:px-4 md:pb-4 md:pt-3.5">
        <div className={cn("h-6 w-24 animate-pulse rounded-full", accent)} />
        <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-700/80" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/60" />
        {tone === "emerald" ? (
          <div className="hidden gap-2 pt-1 md:flex">
            <div className={cn("h-10 flex-[2] animate-pulse rounded-full", button)} />
            <div className="h-10 w-16 animate-pulse rounded-full bg-zinc-100 dark:bg-zinc-800" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function listingNameInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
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
}) {
  const { t, i18n } = useTranslation();
  const postMediaUrl = trimUrl(offer.imageUrl);
  const authorPhotoUrl = trimUrl(offer.authorPhotoUrl);
  const listingImageUrl =
    postMediaUrl ||
    categoryIllustrationSrc(offer.categoryId, offer.customCategory);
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
  const listingTitle = (
    localizedListingTitle(t, {
      kind: "offer",
      categoryLabel,
      location: localizedLocation,
    }) || offer.title
  )
    .replace(/\s+/g, " ")
    .trim();
  const freeText = listingUserNotes(
    offer.caption,
    offer.generatedBody,
    offer.generatedTitle,
  )
    .replace(/\s+/g, " ")
    .trim();
  const translation = useContentTranslation({
    contentKind: "profile_post",
    contentId: offer.id,
    title: null,
    body: freeText || null,
    enabled: Boolean(freeText),
    autoTranslate: true,
    precomputed: precomputedFromProfilePostOverlay(offer.translation_overlay),
  });
  const displayNotes = (translation.displayBody ?? freeText)
    .replace(/\s+/g, " ")
    .trim();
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
        "group flex h-[10rem] w-full cursor-pointer items-stretch gap-2.5 overflow-hidden rounded-[20px] p-0 pe-2 text-left md:h-auto md:flex-col md:gap-0 md:self-stretch md:pe-0",
        layout === "carousel" &&
          (isLanding
            ? "!h-auto !flex-col !gap-0 !pe-0 w-[16.75rem] shrink-0 snap-start sm:w-[18.5rem] md:!w-[20rem] lg:!w-[21.5rem]"
            : "!h-auto !flex-col !gap-0 !pe-0 w-[230px] shrink-0 snap-start md:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)]"),
        isLanding
          ? "bg-white shadow-[0_12px_32px_-18px_rgba(24,24,27,0.28)] outline-none transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-20px_rgba(24,24,27,0.35)] active:opacity-90 dark:bg-[#1d1f21] dark:shadow-none"
          : "bg-white shadow-[0_5px_20px_rgba(15,23,42,0.08)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_26px_rgba(15,23,42,0.12)] active:opacity-80 dark:bg-[#1d1f21] dark:shadow-none",
        "focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-800",
          layout === "carousel"
            ? "aspect-[4/3] w-full"
            : "w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto",
        )}
      >
        {postMediaUrl ? (
          <>
            <img
              src={listingImageUrl}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-md"
              loading="lazy"
              decoding="async"
            />
            <img
              src={listingImageUrl}
              alt=""
              className="relative z-[1] h-full w-full object-contain object-center"
              loading="lazy"
              decoding="async"
            />
          </>
        ) : (
          <img
            src={listingImageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 md:group-hover:scale-[1.04]"
            loading="lazy"
            decoding="async"
          />
        )}
        <ListingImageSaveButton
          saved={saved}
          busy={saveBusy}
          label={saved ? "Remove from saved" : "Save offer"}
          onToggle={onToggleSave}
        />
        {offer.budgetLabel ? (
          <span className="absolute bottom-2.5 end-2.5 z-[2] hidden md:inline-flex">
            <span className="inline-flex rounded-full bg-orange-600 px-3.5 py-1.5 text-[16px] font-bold leading-none text-white shadow-md">
              {offer.budgetLabel}
            </span>
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-col",
          layout === "carousel"
            ? "w-full justify-start px-3.5 pb-3.5 pt-2.5"
            : "w-0 flex-1 basis-0 justify-center md:h-auto md:w-full md:min-h-fit md:flex-none md:basis-auto md:justify-start md:px-4 md:pb-4 md:pt-2.5",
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
          {offer.authorVerified ? (
            <BadgeCheck
              className="h-3.5 w-3.5 shrink-0"
              fill="#0ea5e9"
              color="#ffffff"
              aria-label="Verified"
            />
          ) : null}
          {offer.authorRating != null && offer.authorRating > 0 ? (
            <span className="ms-auto inline-flex shrink-0 items-center gap-0.5 text-[12px] font-bold leading-none text-zinc-900 dark:text-zinc-100 md:text-[13px]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
              {offer.authorRating.toFixed(1)}
              <span className="font-semibold text-zinc-500">
                ({offer.authorRatingCount ?? 0})
              </span>
            </span>
          ) : null}
        </span>
        <p
          className={cn(
            "mt-0.5 w-full break-normal text-[15px] font-bold leading-snug text-zinc-900 [overflow-wrap:normal] [word-break:normal] dark:text-white md:text-[16px]",
            notesToShow ? "line-clamp-1 md:line-clamp-2" : "line-clamp-2",
            titleLayout.className,
          )}
          dir={titleLayout.dir}
        >
          {listingTitle}
        </p>
        {notesToShow ? (
          <p
            className={cn(
              "mt-0.5 line-clamp-2 w-full break-normal text-[13px] font-medium leading-snug text-zinc-700 [overflow-wrap:normal] [word-break:normal] dark:text-zinc-300 md:text-[14px]",
              notesLayout?.className,
            )}
            dir={notesLayout?.dir}
          >
            {notesToShow}
          </p>
        ) : null}
        {categoryLabel ? (
          <p className="mt-1 truncate text-[12px] font-semibold text-zinc-600 dark:text-zinc-400 md:mt-1.5 md:w-fit md:max-w-full md:rounded-full md:bg-zinc-100 md:px-2.5 md:py-1 md:font-semibold md:text-zinc-700 dark:md:bg-zinc-800 dark:md:text-zinc-300">
            {categoryLabel}
          </p>
        ) : null}
        <p className="mt-0.5 truncate text-[12px] font-medium text-zinc-500 dark:text-zinc-400 md:text-[13px]">
          {[locationLine, timeAgo].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div className="relative flex shrink-0 items-end self-end pb-2.5 pe-0.5 md:mx-4 md:mb-3.5 md:mt-2 md:items-center md:justify-end md:self-stretch md:p-0">
        <button
          type="button"
          aria-label="Offer options"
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
              Share
            </button>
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
  variant = "default",
  showCarouselNav = true,
  hideWhenEmpty = false,
  fallbackToAllWhenEmpty = false,
  carouselRef: carouselRefProp,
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
  variant?: "default" | "landing";
  showCarouselNav?: boolean;
  hideWhenEmpty?: boolean;
  fallbackToAllWhenEmpty?: boolean;
  carouselRef?: RefObject<HTMLDivElement>;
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
  const localCarouselRef = useRef<HTMLDivElement>(null);
  const carouselRef = carouselRefProp ?? localCarouselRef;
  const isAdmin = profile?.is_admin === true;
  const offerLimit = isAdmin ? 200 : categoryFilter === "all" ? 24 : 80;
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

  const offerDistanceKm = (offer: DiscoverOfferForYou) => {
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

  const nearbyMatchedCount = offers.filter((offer) => {
    if (
      !offerMatchesCategoryFilter(
        offer.categoryId,
        offer.customCategory,
        categoryFilter,
        otherSubFilter,
      )
    ) {
      return false;
    }
    const km = offerDistanceKm(offer);
    return km != null && km <= NEARBY_OFFER_KM;
  }).length;

  const needFallback =
    fallbackToAllWhenEmpty &&
    !isLoading &&
    (offers.length === 0 || nearbyMatchedCount < 2);
  const { data: fallbackOffers = [], isLoading: fallbackLoading } = useQuery({
    queryKey: queryKeys.discoverOffersForYou(excludeUserId, 24, "all", null, viewerLocale),
    queryFn: () => fetchDiscoverOffersForYou(excludeUserId, 24, "all", null, viewerLocale),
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
    if (nearbyMatchedCount >= 2) return matched;
    const seen = new Set(matched.map((offer) => offer.id));
    const extras = fallbackOffers.filter((offer) => !seen.has(offer.id));
    return [...matched, ...extras];
  }, [
    offers,
    fallbackOffers,
    categoryFilter,
    otherSubFilter,
    fallbackToAllWhenEmpty,
    nearbyMatchedCount,
  ]);

  const filteredOffers = useMemo(() => {
    const lat = viewerLocation?.lat;
    const lng = viewerLocation?.lng;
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
      return matchesListingFilters(
        {
          createdAt: offer.createdAt,
          when: null,
          categoryId: offer.categoryId,
          customCategory: offer.customCategory,
          rating: offer.authorRating,
          distanceKm,
        },
        listingFilters,
      );
    });
  }, [listingFilters, viewerLocation, visibleOffers]);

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
  }, [filteredOffers, listingSort, t, viewerLocation]);

  const openOffer = (postId: string) => {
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

  const isLanding = variant === "landing";
  const scrollCarousel = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (el) el.scrollBy({ left: direction * (el.clientWidth * 0.78), behavior: "smooth" });
  };

  if (isLoading || (needFallback && fallbackLoading)) {
    const skeletonCount = layout === "carousel" ? 4 : 5;
    return (
      <section className={cn("w-full", className)} aria-label={t("discover.offersForYou")}>
        {hideHeading ? null : (
          <div className="mb-5 h-7 w-48 animate-pulse rounded bg-orange-100 dark:bg-orange-500/15" />
        )}
        <div
          className={
            layout === "carousel"
              ? "flex gap-5 overflow-hidden"
              : HOME_LISTING_GRID_CLASS
          }
        >
          {Array.from({ length: skeletonCount }, (_, i) => (
            <div
              key={i}
              className={isLanding ? "w-[16.75rem] shrink-0 sm:w-[17.5rem]" : undefined}
            >
              <HomeListingCardSkeleton tone="orange" stacked={isLanding} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (sortedOffers.length === 0) {
    if (hideWhenEmpty) return null;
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
      {hideHeading ? (
        showCarouselNav && layout === "carousel" && sortedOffers.length > 0 ? (
          <div className="mb-4 flex justify-end md:hidden">{carouselArrows}</div>
        ) : null
      ) : (
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-[24px] font-black tracking-tight text-orange-700 dark:text-orange-400 sm:text-2xl">
          {t("discover.offersForYou")}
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

      {sortedOffers.length === 0 ? (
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
      ) : (
        <div className={cn(layout === "carousel" && isLanding && "relative")}>
        <div
          ref={layout === "carousel" ? carouselRef : undefined}
          className={
            layout === "carousel"
              ? cn(
                  "flex overflow-x-auto pb-3 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                  isLanding
                    ? "w-full snap-x snap-proximity gap-5 px-5 scroll-ps-5 sm:px-8 sm:scroll-ps-8 lg:px-12 lg:scroll-ps-12"
                    : "snap-x snap-mandatory gap-4",
                )
              : "grid grid-cols-1 items-stretch gap-5 md:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 min-[1440px]:grid-cols-5"
          }
        >
          {sortedOffers.map((offer) => (
            <DiscoverNearbyOfferCard
              key={offer.id}
              offer={offer}
              layout={layout}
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
            />
          ))}
        </div>
        </div>
      )}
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
