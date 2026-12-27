import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Flag,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Share2,
  Users,
} from "lucide-react";
import { CategorySparseActions } from "@/components/discover/CategorySparseActions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/toast";
import { acceptOpenHelpRequest } from "@/lib/acceptOpenHelpRequest";
import { globalCommunityFeedPath } from "@/lib/communityFeedNav";
import {
  buildJobRequestSharePayload,
  isolatedOpenRequestPath,
} from "@/lib/jobRequestShare";
import {
  copyTextToClipboard,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { toggleJobRequestFavorite } from "@/lib/jobRequestFavorites";
import { useJobRequestFavoriteIds } from "@/hooks/data/useJobRequestFavoriteIds";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { ListingImageCornerBadges, ListingImageSaveButton } from "@/components/discover/ListingImageSaveButton";
import {
  loadDismissedOpenHelpRequestIds,
  rememberDismissedOpenHelpRequest,
} from "@/lib/dismissedOpenHelpRequests";
import { supabase } from "@/lib/supabase";
import { queryKeys } from "@/hooks/data/keys";
import { fetchClientOpenJobRequestsForFeed } from "@/lib/fetchAcceptedJobRequestsForFeed";
import {
  useDiscoverOpenHelpRequests,
  type DiscoverOpenHelpRequestRow,
} from "@/hooks/data/useDiscoverOpenHelpRequests";
import {
  DiscoverOpenHelpRequestsSeeMoreButton,
} from "@/components/discover/DiscoverOpenHelpRequestCard";
import { haversineDistanceKm } from "@/lib/geo";
import { storageImageUrl } from "@/lib/imageTransform";
import {
  feedCategoryLabel,
  feedLocationDisplayLabel,
  type ViewerLocation,
} from "@/lib/globalFeedPostUi";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import { normalizeAppLocale } from "@/i18n";
import {
  listingCityPart,
  listingUserNotes,
  listingWhenLabel,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import {
  isRequestHelpVolunteering,
  requestHelpSuggestionTitle,
} from "@/lib/requestHelpSuggestionDisplay";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { bidirectionalTextProps } from "@/lib/textDirection";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";
import {
  discoverCategoryBrowsePath,
  discoverHomeCategoryGroups,
  filterOpenHelpRequestsByCategory,
  matchesListingFilters,
  EMPTY_LISTING_FILTERS,
  type DiscoverHomeCategoryFilter,
  type DiscoverHomeListingFilters,
  type DiscoverHomeListingSort,
} from "@/lib/discoverHomeCategoryFilter";
import {
  formatOpenHelpRequestBudget,
  formatOpenHelpRequestWhen,
  isOpenHelpRequestWhenExpired,
  openHelpRequestTitle,
} from "@/lib/openHelpRequestDisplay";
import {
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
} from "@/lib/discoverCategoryTileIcons";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import {
  canonicalJobServiceType,
  postServiceCategoryLabel,
} from "@/lib/serviceCategories";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";

const REPORT_REASON_IDS = [
  "spam",
  "harassment",
  "hate_speech",
  "nudity",
  "violence",
  "misinformation",
  "scam",
  "copyright",
  "other",
] as const;

function localizedOpenRequestWhen(
  t: (key: string) => string,
  language: string,
  row: DiscoverOpenHelpRequestRow,
): string | null {
  const timeframe = row.when_timeframe;
  if (!timeframe) return null;
  if (timeframe === "custom" && row.custom_when_at) {
    const parsed = new Date(row.custom_when_at);
    if (!Number.isNaN(parsed.getTime())) {
      return format(parsed, "PPPp", { locale: dateFnsLocaleFor(language) });
    }
  }
  if (
    timeframe === "now" ||
    timeframe === "today" ||
    timeframe === "tomorrow" ||
    timeframe === "this_week" ||
    timeframe === "not_sure" ||
    timeframe === "custom"
  ) {
    return t(`createJob.when.options.${timeframe}`);
  }
  return formatOpenHelpRequestWhen(row);
}

const MAX_VISIBLE = 8;

function listingNameInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function canActAsHelper(
  profile: { role?: string; is_available_for_jobs?: boolean } | null | undefined,
): boolean {
  if (!profile?.role) return false;
  if (profile.role === "freelancer") return true;
  if (profile.role === "client" && profile.is_available_for_jobs === true) return true;
  return false;
}

const HOME_LISTING_GRID_CLASS =
  "grid grid-cols-1 items-stretch gap-4 md:grid-cols-3 2xl:grid-cols-4 md:gap-x-4 md:gap-y-5";

function RequestCardSkeleton({
  stackOnMobile = false,
  carousel = false,
}: {
  stackOnMobile?: boolean;
  carousel?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] dark:bg-[#1d1f21] dark:shadow-none",
        carousel && stackOnMobile
          ? "h-[10rem] w-full flex-row gap-2.5 pe-2 md:h-auto md:w-[calc((100%-2rem)/3)] 2xl:w-[calc((100%-3rem)/4)] md:shrink-0 md:snap-start md:flex-col md:gap-0 md:pe-0"
          : carousel
            ? "h-auto w-[19rem] shrink-0 snap-start flex-col md:w-[calc((100%-2rem)/3)] 2xl:w-[calc((100%-3rem)/4)]"
            : "h-[10rem] w-full flex-row gap-2.5 pe-2 md:h-full md:flex-col md:gap-0 md:pe-0",
      )}
    >
      <div
        className={cn(
          "shrink-0 animate-pulse bg-zinc-200 dark:bg-zinc-800",
          carousel && !stackOnMobile
            ? "aspect-[4/3] w-full"
            : "w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <div className="h-6 w-6 shrink-0 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-700 md:h-7 md:w-7" />
          <div className="h-3 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className="h-4 w-14 animate-pulse rounded-full bg-emerald-100 dark:bg-emerald-500/15" />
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

export function DiscoverNearbyRequestCard({
  row,
  onOpen,
  accepted = false,
  accepting = false,
  onAccept,
  onIgnore,
  onReport,
  onShare,
  saved = false,
  saveBusy = false,
  onToggleSave,
  carouselCard = false,
  preview = false,
  stackOnMobile = false,
  acceptedCount = 0,
}: {
  row: DiscoverOpenHelpRequestRow;
  onOpen?: () => void;
  accepted?: boolean;
  accepting?: boolean;
  onAccept?: () => void;
  onIgnore?: () => void;
  onReport?: () => void;
  onShare?: () => void;
  saved?: boolean;
  saveBusy?: boolean;
  onToggleSave?: () => void;
  carouselCard?: boolean;
  /** Create-request live preview: same box as home, more of the description visible. */
  preview?: boolean;
  /** Category page: row cards in a vertical list on phones, carousel from md up. */
  stackOnMobile?: boolean;
  acceptedCount?: number;
}) {
  const { t, i18n } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);
  const authorPhoto = row.client_photo_url?.trim() || null;
  const categoryId = canonicalJobServiceType(
    row.service_type,
    row.service_details,
  );
  const detailsHint = helpCategoryIdFromServiceDetails(row.service_details);
  const categoryArt = categoryIllustrationSrc(
    categoryId,
    detailsHint,
    row.notes,
  );
  // Prefer request media, then category art (skip profile photo fallback).
  // Keep a list so a broken upload (video/HEIC/404) falls through instead of
  // leaving the grey empty box.
  const imageCandidates = [
    ...jobRequestImageUrls(
      (row.service_details as Record<string, unknown> | null | undefined) ?? null,
    ),
    categoryArt,
  ].filter((src, index, all): src is string => Boolean(src) && all.indexOf(src) === index);
  const [imageIndex, setImageIndex] = useState(0);
  // Reset when the request (or its media list) changes so a stale index
  // can't leave the hero blank after list refresh.
  useEffect(() => {
    setImageIndex(0);
  }, [row.id, imageCandidates.join("|")]);
  const image =
    imageIndex < imageCandidates.length ? imageCandidates[imageIndex]! : null;
  const category = feedCategoryLabel(t, categoryId, detailsHint);
  const generatedCopy = parseGeneratedPostCopy(row.ai_generated_copy);
  const freeText = listingUserNotes(
    null,
    generatedCopy?.short_text,
    generatedCopy?.title,
    row.notes,
  ).replace(/\s+/g, " ").trim();
  const isEnglish = normalizeAppLocale(i18n.language) === "en";
  const suggestionTitle = isEnglish
    ? requestHelpSuggestionTitle(categoryId, row.service_details)
    : null;
  const listingTitle = (
    localizedListingTitle(t, {
      kind: "request",
      categoryLabel: suggestionTitle || category,
      when: listingWhenLabel(t, row.when_timeframe, row.custom_when_at),
      location: feedLocationDisplayLabel(t, listingCityPart(row.location_city)),
    }) || openHelpRequestTitle(row, t)
  )
    .replace(/\s+/g, " ")
    .trim();
  const translation = useContentTranslation({
    contentKind: "job_request",
    contentId: row.id,
    title: null,
    body: freeText || null,
    enabled: !preview && Boolean(row.id && freeText),
    autoTranslate: !preview,
  });
  const title = preview
    ? freeText || listingTitle
    : listingTitle;
  const displayNotes = preview
    ? ""
    : (translation.displayBody ?? freeText)
        .replace(/\s+/g, " ")
        .trim();
  const notesToShow =
    displayNotes &&
    displayNotes.toLocaleLowerCase() !== title.toLocaleLowerCase()
      ? displayNotes
      : "";
  const titleLayout = bidirectionalTextProps(title);
  const notesLayout = notesToShow ? bidirectionalTextProps(notesToShow) : null;
  const whenLabel = localizedOpenRequestWhen(t, i18n.language, row);
  const author = row.client_display_name?.trim() || t("categoryBrowse.member");
  const locationLine = feedLocationDisplayLabel(t, listingCityPart(row.location_city));
  const timeAgo = preview
    ? t("createJob.preview.justNow", { defaultValue: "Just now" })
    : row.created_at
      ? formatDistanceToNow(new Date(row.created_at), {
          addSuffix: true,
          locale: dateFnsLocaleFor(i18n.language),
        })
      : "";
  const volunteering = isRequestHelpVolunteering(row.service_details, row.budget_rate_type);
  const budget = formatOpenHelpRequestBudget(row);
  const budgetLabel = volunteering
    ? t("categoryBrowse.volunteer")
    : budget
      ? row.budget_rate_type === "per_hour"
        ? t("categoryBrowse.perHour", { amount: budget })
        : budget
      : null;
  const clientRating =
    row.client_average_rating != null && Number(row.client_average_rating) > 0
      ? Number(row.client_average_rating)
      : null;

  const isCarousel = carouselCard || preview;
  const columnFromMd = Boolean(carouselCard && stackOnMobile && !preview);

  return (
    <div
      role={preview ? undefined : "button"}
      tabIndex={preview ? undefined : 0}
      onClick={preview ? undefined : onOpen}
      onKeyDown={
        preview
          ? undefined
          : (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen?.();
              }
            }
      }
      className={cn(
        "group relative flex w-full items-stretch overflow-visible rounded-[20px] bg-white p-0 text-left shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none dark:bg-[#1d1f21] dark:shadow-none",
        preview
          ? "h-auto flex-col gap-0 pe-0"
          : cn(
              "cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_2px_6px_rgba(15,23,42,0.07),0_18px_40px_-8px_rgba(15,23,42,0.22)] focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2",
              columnFromMd
                ? "h-[10rem] gap-2.5 pe-2 md:!h-auto md:!w-[calc((100%-2rem)/3)] xl:!w-[calc((100%-3rem)/4)] md:shrink-0 md:snap-start md:flex-col md:gap-0 md:pe-0"
                : isCarousel
                ? "h-auto flex-col gap-0 pe-0"
                : "h-[10rem] gap-2.5 pe-2 md:h-full md:flex-col md:gap-0 md:pe-0",
            ),
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-800",
          columnFromMd || !isCarousel
            ? "w-[9.25rem] self-stretch rounded-s-[20px] md:aspect-[4/3] md:w-full md:self-auto md:rounded-b-none md:rounded-t-[20px]"
            : "aspect-[4/3] w-full rounded-t-[20px]",
        )}
      >
        {!image || image === categoryArt ? (
          <img
            src={categoryArt}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover"
            loading="eager"
            decoding="async"
          />
        ) : (
          <img
            key={image}
            src={storageImageUrl(image, { width: 900, quality: 82, resize: "contain" })}
            alt=""
            className="absolute inset-0 z-[1] h-full w-full object-cover transition-transform duration-500 md:group-hover:scale-[1.04]"
            loading="eager"
            decoding="async"
            onError={() => setImageIndex((i) => i + 1)}
          />
        )}
        {preview ? null : (
          <ListingImageSaveButton
            saved={saved}
            busy={saveBusy}
            label={saved ? t("categoryBrowse.removeSaved") : t("categoryBrowse.saveRequest")}
            onToggle={onToggleSave ?? (() => undefined)}
          />
        )}
        <ListingImageCornerBadges
          verifiedLabel={row.is_verified === true ? t("feed.global.verified") : null}
          rating={clientRating}
          ratingCount={row.client_total_ratings}
        />
        {whenLabel || budgetLabel ? (
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-[2] hidden items-center justify-end gap-1.5 md:flex">
            {whenLabel ? (
              <span className="max-w-[58%] truncate rounded-full bg-orange-500/75 px-2.5 py-1.5 text-[12px] font-semibold leading-none text-white shadow-sm ring-1 ring-white/25 backdrop-blur-md">
                {whenLabel}
              </span>
            ) : null}
            {budgetLabel ? (
              <span className="inline-flex shrink-0 rounded-full bg-emerald-600 px-3.5 py-1.5 text-[16px] font-bold leading-none text-white shadow-md">
                {budgetLabel}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-col",
          isCarousel && !columnFromMd
            ? "w-full justify-start px-3.5 pb-3.5 pt-2.5"
            : "w-0 flex-1 basis-0 justify-center py-3 md:h-auto md:w-full md:min-h-0 md:flex-1 md:justify-start md:px-4 md:py-0 md:pb-3 md:pt-2.5",
        )}
      >
        <span className="mb-1 flex min-w-0 items-center gap-1.5">
          <Avatar className="h-6 w-6 md:h-7 md:w-7">
            <AvatarImage src={authorPhoto ?? undefined} alt="" />
            <AvatarFallback className="text-[10px] font-bold">
              {listingNameInitials(author)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate text-[12px] font-semibold text-zinc-800 dark:text-zinc-100 md:text-[13px]">
            {author}
          </span>
          {category ? (
            <span className="max-w-[46%] shrink-0 truncate rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {category}
            </span>
          ) : null}
        </span>
        <p
          className={cn(
            "mt-0.5 w-full break-normal leading-snug text-zinc-900 dark:text-white",
            titleLayout.className,
            preview
              ? "line-clamp-2 text-[15px] font-normal [overflow-wrap:anywhere] md:text-[16px]"
              : cn(
                  "line-clamp-2 text-[15px] font-bold leading-tight [overflow-wrap:normal] [word-break:normal] md:text-[16px]",
                ),
          )}
          dir={titleLayout.dir}
        >
          {title}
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
        {timeAgo ? (
          <p className="mt-0.5 truncate text-[11px] font-normal text-zinc-900 dark:text-white md:hidden">
            {timeAgo}
          </p>
        ) : null}
      </div>
      {preview ? (
        timeAgo ? (
          <p className="px-3.5 pb-3.5 text-[11px] font-normal text-zinc-900 dark:text-white">
            {timeAgo}
          </p>
        ) : null
      ) : (
      <div
        ref={menuRef}
        className="relative mt-auto flex shrink-0 items-end self-end pb-2.5 pe-0.5 md:mx-4 md:mb-3.5 md:mt-auto md:items-center md:justify-between md:gap-2 md:self-stretch md:p-0 md:pb-3.5"
      >
        <span className="hidden min-w-0 flex-1 truncate text-[12px] font-medium leading-none text-zinc-500 dark:text-zinc-400 md:inline md:text-[13px]">
          {[locationLine, timeAgo].filter(Boolean).join(" · ")}
        </span>
        {acceptedCount > 0 ? (
          <span className="hidden shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-1 text-[11px] font-bold leading-none text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 md:inline-flex">
            <Users className="h-3 w-3 shrink-0" aria-hidden />
            {acceptedCount} {t("browseRequests.acceptedCount", { defaultValue: "accepted" })}
          </span>
        ) : null}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label={t("categoryBrowse.requestOptions")}
          aria-expanded={menuOpen}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200/90 bg-zinc-50 text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.96] dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          {accepting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          )}
        </button>

        {menuOpen ? (
          <div
            onClick={(event) => event.stopPropagation()}
            className="absolute bottom-full end-0 z-30 mb-1.5 w-44 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <button
              type="button"
              disabled={accepted || accepting}
              onClick={() => {
                setMenuOpen(false);
                onAccept?.();
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition",
                accepted
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-zinc-800 hover:bg-emerald-50 hover:text-emerald-700 dark:text-zinc-100 dark:hover:bg-emerald-500/15",
              )}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              {accepted ? t("categoryBrowse.accepted") : t("categoryBrowse.accept")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onIgnore?.();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
              {t("categoryBrowse.ignore")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onShare?.();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              {t("categoryBrowse.share")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onReport?.();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" />
              {t("feed.report.menu")}
            </button>
          </div>
        ) : null}
      </div>
      )}
    </div>
  );
}

type Props = {
  enabled?: boolean;
  className?: string;
  categoryFilter?: DiscoverHomeCategoryFilter;
  otherSubFilter?: string | null;
  viewerLocation?: ViewerLocation | null;
  listingSort?: DiscoverHomeListingSort;
  onListingSortChange?: (next: DiscoverHomeListingSort) => void;
  listingFilters?: DiscoverHomeListingFilters;
  onListingFiltersChange?: (next: DiscoverHomeListingFilters) => void;
  layout?: "grid" | "carousel";
  searchQuery?: string;
  /** Home tab: one horizontal row per category, with a More button. */
  groupByCategory?: boolean;
  hideHeading?: boolean;
  /** Category page: fill leftover row space with actions when there are fewer than four posts. */
  sparseActions?: { categoryId: string; otherSub: string | null } | null;
  /** Phones: vertical list of row cards. md and up stay a horizontal carousel. */
  stackOnMobile?: boolean;
  carouselRef?: RefObject<HTMLDivElement>;
  /** Rendered inside the carousel row when 2 or fewer cards are shown. */
  carouselEndSlot?: ReactNode;
  excludeOwn?: boolean;
};

export function DiscoverHomePostedHelpRequests({
  enabled = true,
  className,
  categoryFilter = "all",
  otherSubFilter = null,
  viewerLocation = null,
  listingSort = "newest",
  onListingSortChange,
  listingFilters = EMPTY_LISTING_FILTERS,
  onListingFiltersChange,
  layout = "grid",
  searchQuery = "",
  groupByCategory = false,
  hideHeading = false,
  sparseActions = null,
  stackOnMobile = false,
  carouselRef: externalCarouselRef,
  carouselEndSlot = null,
  excludeOwn = false,
}: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();
  const isAdmin = profile?.is_admin === true;
  const { addToast } = useToast();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const internalCarouselRef = useRef<HTMLDivElement>(null);
  const carouselRef = externalCarouselRef ?? internalCarouselRef;
  const categoryRowRefs = useRef(new Map<string, HTMLDivElement>());
  const [acceptingJobId, setAcceptingJobId] = useState<string | null>(null);
  const [savingJobId, setSavingJobId] = useState<string | null>(null);
  const [reportJobId, setReportJobId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [shareModal, setShareModal] = useState<ShareLinkModalData | null>(null);

  const openReportDialog = (jobId: string) => {
    if (!user?.id) {
      openGuestAuthPrompt();
      return;
    }
    setReportJobId(jobId);
    setReportReason("");
    setReportDetails("");
  };

  const handleShare = async (row: DiscoverOpenHelpRequestRow) => {
    const shareTitle = openHelpRequestTitle(row, t);
    const categoryId = canonicalJobServiceType(row.service_type, row.service_details);
    const detailsHint = helpCategoryIdFromServiceDetails(row.service_details);
    const previewImage =
      jobRequestImageUrls(
        (row.service_details as Record<string, unknown> | null | undefined) ?? null,
      )[0] || categoryIllustrationSrc(categoryId, detailsHint, row.notes);
    const payload = buildJobRequestSharePayload({
      jobId: row.id,
      authorName: row.client_display_name,
      caption: row.notes,
      title: shareTitle,
      body: row.notes,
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
          imageUrl: previewImage,
          eyebrow: t("share.requestEyebrow", { defaultValue: "Request" }),
          title: shareTitle,
          subtitle: row.notes,
        },
      });
      if (copied) {
        addToast({
          title: "Link copied",
          description: "Paste anywhere to share this request.",
          variant: "success",
        });
      }
    }
  };

  const handleIgnore = (jobId: string) => {
    rememberDismissedOpenHelpRequest(user?.id, jobId);
    setDismissedJobIds((prev) => {
      const next = new Set(prev);
      next.add(jobId);
      return next;
    });
    addToast({ title: "Post hidden", description: "You won't see this request anymore." });
  };

  const handleReportSubmit = async () => {
    if (!user?.id || !reportJobId || !reportReason || reportSubmitting) return;
    setReportSubmitting(true);
    const { error } = await supabase.from("profile_post_reports").insert({
      job_request_id: reportJobId,
      reporter_id: user.id,
      reason: reportReason,
      details: reportDetails.trim() || null,
    });
    setReportSubmitting(false);
    if (error) {
      addToast({
        title: error.code === "23505" ? "Already reported" : "Report failed",
        description:
          error.code === "23505"
            ? "You have already reported this request."
            : error.message,
        variant: "error",
      });
      if (error.code === "23505") setReportJobId(null);
      return;
    }
    addToast({ title: "Report sent", description: "Thanks for helping keep Tebnu safe." });
    setReportJobId(null);
    setReportReason("");
    setReportDetails("");
  };
  const { data: savedJobIds = new Set<string>() } = useJobRequestFavoriteIds(user?.id);
  const [acceptedJobIds, setAcceptedJobIds] = useState<Set<string>>(() => new Set());
  const [dismissedJobIds, setDismissedJobIds] = useState<Set<string>>(
    () => loadDismissedOpenHelpRequestIds(user?.id),
  );

  const { data: openRequests = [], isLoading: loadingDiscover } = useDiscoverOpenHelpRequests(
    enabled,
    isAdmin ? null : user?.id,
    isAdmin ? 200 : undefined,
  );
  const { data: ownOpenRequests = [] } = useQuery({
    queryKey: [...queryKeys.jobs, "ownOpenDiscover", user?.id ?? "anon"],
    enabled: Boolean(enabled && user?.id && !excludeOwn),
    staleTime: 30 * 1000,
    queryFn: () => fetchClientOpenJobRequestsForFeed(user!.id),
  });
  const loading = loadingDiscover && openRequests.length === 0;
  const mergedOpenRequests = useMemo(() => {
    const ownIds = new Set(ownOpenRequests.map((r) => r.id));
    const byId = new Map<string, DiscoverOpenHelpRequestRow>();
    for (const row of openRequests) {
      if (excludeOwn && ownIds.has(row.id)) continue;
      byId.set(row.id, row);
    }
    if (!excludeOwn) {
      for (const row of ownOpenRequests) byId.set(row.id, row);
    }
    return [...byId.values()];
  }, [excludeOwn, openRequests, ownOpenRequests, user?.id]);

  const requestIdsKey = useMemo(
    () => mergedOpenRequests.map((r) => r.id).join(","),
    [mergedOpenRequests],
  );
  const { data: acceptedCountsByJobId = {} } = useQuery({
    queryKey: ["discoverOpenHelpAcceptedCounts", requestIdsKey],
    enabled: Boolean(enabled && mergedOpenRequests.length > 0),
    staleTime: 60 * 1000,
    queryFn: async (): Promise<Record<string, number>> => {
      const ids = mergedOpenRequests.map((r) => r.id);
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        "get_open_request_accepted_counts",
        { p_job_ids: ids },
      );
      if (!rpcError && Array.isArray(rpcData)) {
        const counts: Record<string, number> = {};
        for (const row of rpcData as { job_id?: string | null; accepted_count?: number | null }[]) {
          if (row.job_id && Number(row.accepted_count) > 0) {
            counts[row.job_id] = Number(row.accepted_count);
          }
        }
        return counts;
      }
      const { data, error } = await supabase
        .from("job_confirmations")
        .select("job_id")
        .in("job_id", ids)
        .eq("status", "available");
      if (error) return {};
      const counts: Record<string, number> = {};
      for (const row of data ?? []) {
        const jid = row.job_id as string | null;
        if (jid) counts[jid] = (counts[jid] ?? 0) + 1;
      }
      return counts;
    },
  });

  const undismissedRequests = useMemo(
    () =>
      mergedOpenRequests.filter(
        (row) =>
          !dismissedJobIds.has(row.id) &&
          !isOpenHelpRequestWhenExpired(row.when_timeframe, row.created_at),
      ),
    [mergedOpenRequests, dismissedJobIds],
  );
  const filteredRequests = useMemo(
    () =>
      filterOpenHelpRequestsByCategory(
        undismissedRequests,
        categoryFilter,
        otherSubFilter,
      ),
    [undismissedRequests, categoryFilter, otherSubFilter],
  );

  useEffect(() => {
    setDismissedJobIds(loadDismissedOpenHelpRequestIds(user?.id));
  }, [user?.id]);

  const sortedRequests = useMemo(() => {
    const lat = viewerLocation?.lat;
    const lng = viewerLocation?.lng;
    const query = searchQuery.trim().toLowerCase();
    const rows = filteredRequests.filter((row) => {
      const distanceKm =
        row.location_lat != null &&
        row.location_lng != null &&
        typeof lat === "number" &&
        typeof lng === "number" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
          ? haversineDistanceKm(lat, lng, row.location_lat, row.location_lng)
          : null;
      if (
        !matchesListingFilters(
          {
            createdAt: row.created_at,
            when: row.when_timeframe ?? null,
            categoryId: canonicalJobServiceType(
              row.service_type,
              row.service_details,
            ),
            customCategory: helpCategoryIdFromServiceDetails(row.service_details),
            rating:
              row.client_average_rating != null ? Number(row.client_average_rating) : null,
            distanceKm,
          },
          listingFilters,
        )
      ) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        openHelpRequestTitle(row, t),
        row.notes,
        row.client_display_name,
        row.location_city,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
    const postedAt = (row: (typeof rows)[number]) =>
      new Date(row.created_at ?? 0).getTime();
    const whenRank = (row: (typeof filteredRequests)[number]) => {
      if (row.when_timeframe === "now") return 0;
      if (row.when_timeframe === "today") return 1;
      return 2;
    };
    const distanceKm = (row: (typeof filteredRequests)[number]) => {
      const lat = viewerLocation?.lat;
      const lng = viewerLocation?.lng;
      if (
        row.location_lat == null ||
        row.location_lng == null ||
        typeof lat !== "number" ||
        typeof lng !== "number" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        return null;
      }
      return haversineDistanceKm(lat, lng, row.location_lat, row.location_lng);
    };
    return [...rows].sort((a, b) => {
      if (listingSort === "oldest") return postedAt(a) - postedAt(b);
      if (listingSort === "when") {
        const rank = whenRank(a) - whenRank(b);
        if (rank !== 0) return rank;
        return postedAt(b) - postedAt(a);
      }
      if (listingSort === "reviews") {
        const ratingDiff = (b.client_average_rating ?? -1) - (a.client_average_rating ?? -1);
        if (ratingDiff !== 0) return ratingDiff;
        return postedAt(b) - postedAt(a);
      }
      if (listingSort === "category") {
        const aLabel = postServiceCategoryLabel(
          canonicalJobServiceType(a.service_type, a.service_details),
          helpCategoryIdFromServiceDetails(a.service_details),
        );
        const bLabel = postServiceCategoryLabel(
          canonicalJobServiceType(b.service_type, b.service_details),
          helpCategoryIdFromServiceDetails(b.service_details),
        );
        return aLabel.localeCompare(bLabel);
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
  }, [filteredRequests, listingFilters, listingSort, searchQuery, t, viewerLocation]);

  const visibleRows = useMemo(
    () => (isAdmin ? sortedRequests : sortedRequests.slice(0, MAX_VISIBLE)),
    [isAdmin, sortedRequests],
  );
  const hasMore = !isAdmin && sortedRequests.length > MAX_VISIBLE;
  const categoryRows = useMemo(() => {
    if (!groupByCategory) return [];
    return discoverHomeCategoryGroups(sortedRequests, (row, categoryId) => {
      if (categoryId === "other_help") {
        return filterOpenHelpRequestsByCategory(sortedRequests, "other_help").includes(row);
      }
      const canonical = canonicalJobServiceType(row.service_type, row.service_details);
      const sub = helpCategoryIdFromServiceDetails(row.service_details);
      return canonical === categoryId || sub === categoryId;
    }).map((row) => ({ ...row, rows: row.items }));
  }, [groupByCategory, sortedRequests]);
  const visibleJobIdsKey = useMemo(
    () => visibleRows.map((row) => row.id).join(","),
    [visibleRows],
  );

  const { data: commentCountByJobId = {} } = useQuery({
    queryKey: ["discoverOpenHelpRequestComments", visibleJobIdsKey],
    enabled: enabled && visibleRows.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const ids = visibleJobIdsKey.split(",").filter(Boolean);
      if (ids.length === 0) return {} as Record<string, number>;
      const { data, error } = await supabase
        .from("job_request_comments")
        .select("job_request_id")
        .in("job_request_id", ids);
      if (error) {
        console.warn("[DiscoverHomePostedHelpRequests] comments", error);
        return {} as Record<string, number>;
      }
      const counts: Record<string, number> = {};
      for (const row of data ?? []) {
        const id = String((row as { job_request_id?: string }).job_request_id ?? "");
        if (!id) continue;
        counts[id] = (counts[id] ?? 0) + 1;
      }
      return counts;
    },
  });
  const totalComments = Object.values(commentCountByJobId).reduce((sum, n) => sum + n, 0);

  useEffect(() => {
    if (!enabled || !user?.id || !visibleJobIdsKey) {
      setAcceptedJobIds((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }

    let cancelled = false;
    const jobIds = visibleJobIdsKey.split(",").filter(Boolean);

    void supabase
      .from("job_confirmations")
      .select("job_id")
      .eq("freelancer_id", user.id)
      .eq("status", "available")
      .in("job_id", jobIds)
      .then(({ data, error }) => {
        if (cancelled || error) return;
        setAcceptedJobIds(new Set((data ?? []).map((row) => row.job_id as string)));
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, user?.id, visibleJobIdsKey]);

  const handleAccept = useCallback(
    async (jobId: string, clientName: string | null | undefined) => {
      if (!user?.id) {
        addToast({
          title: "Sign in required",
          description: "Sign in to accept help requests.",
          variant: "warning",
        });
        return;
      }

      if (!canActAsHelper(profile)) {
        addToast({
          title: "Enable helper profile",
          description: "Turn on help mode to accept requests.",
          variant: "warning",
        });
        return;
      }

      setAcceptingJobId(jobId);
      try {
        await acceptOpenHelpRequest(jobId);
        setAcceptedJobIds((prev) => new Set(prev).add(jobId));
        void queryClient.invalidateQueries({
          queryKey: queryKeys.discoverOpenHelpRequests(user.id),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.freelancerRequests(user.id),
        });
        trackEvent("discover_posted_help_request_accept", { job_id: jobId });
        addToast({
          title: "Accepted",
          description: `Waiting for ${(clientName || "the client").trim()}.`,
          variant: "success",
        });
      } catch (err: unknown) {
        addToast({
          title: "Failed to accept",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "error",
        });
      } finally {
        setAcceptingJobId(null);
      }
    },
    [user?.id, profile, queryClient, addToast],
  );

  const handleToggleSave = useCallback(
    async (jobId: string) => {
      if (!user?.id) {
        openGuestAuthPrompt({ variant: "engage" });
        return;
      }
      const saved = savedJobIds.has(jobId);
      setSavingJobId(jobId);
      try {
        await toggleJobRequestFavorite(user.id, jobId, saved);
        await queryClient.invalidateQueries({
          queryKey: queryKeys.jobRequestFavorites(user.id),
        });
        addToast({
          title: saved ? "Removed from saved" : "Request saved",
          variant: "success",
        });
      } catch (err) {
        addToast({
          title: "Could not save",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "error",
        });
      } finally {
        setSavingJobId(null);
      }
    },
    [user?.id, savedJobIds, openGuestAuthPrompt, queryClient, addToast],
  );

  const handleOpenRequest = useCallback(
    (jobId: string) => {
      trackEvent("discover_posted_help_request_open", { job_id: jobId });
      navigate(isolatedOpenRequestPath(jobId));
    },
    [navigate],
  );

  const handleOpenGlobalRequestsFeed = useCallback(
    (from: "discover_home" | "discover_home_header" = "discover_home_header") => {
      trackEvent("discover_posted_help_requests_see_more", {
        from,
        truncated: hasMore,
        destination: "community_feed_requests",
      });
      navigate(globalCommunityFeedPath({ type: "request_help" }));
    },
    [navigate, hasMore],
  );

  if (!enabled) return null;

  if (loading) {
    const skeletonCount = layout === "carousel" ? 4 : 5;
    return (
      <section className={cn("w-full", className)} aria-label={t("discover.requestsNearYou")}>
        {hideHeading ? null : (
          <div className="mb-5 h-7 w-56 animate-pulse rounded bg-emerald-100 dark:bg-emerald-500/15" />
        )}
        <div
          className={
            layout === "carousel"
              ? stackOnMobile
                ? "flex flex-col gap-4 md:flex-row md:overflow-hidden"
                : "flex gap-4 overflow-hidden"
              : HOME_LISTING_GRID_CLASS
          }
        >
          {Array.from({ length: skeletonCount }, (_, i) => (
            <RequestCardSkeleton
              key={i}
              carousel={layout === "carousel"}
              stackOnMobile={stackOnMobile}
            />
          ))}
        </div>
      </section>
    );
  }

  if (undismissedRequests.length === 0) return null;

  return (
    <section className={cn("w-full", className)} aria-label={t("discover.requestsNearYou")}>
      {groupByCategory || hideHeading ? null : <div data-guide="find-requests" data-guide-rank="primary" className="mb-5 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-[22px] font-black tracking-tight text-emerald-800 dark:text-emerald-400 sm:text-2xl">
          {t("discover.requestsNearYou")}
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          {layout !== "carousel" ? (
            <>
              <span className="inline-flex h-8 items-center gap-1 rounded-full bg-emerald-100 px-2.5 text-sm font-bold tabular-nums text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
                {visibleRows.length}
              </span>
              <span className="inline-flex h-8 items-center gap-1 rounded-full bg-zinc-100 px-2.5 text-sm font-bold tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                <MessageCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
                {totalComments}
              </span>
              <button
                type="button"
                onClick={() => handleOpenGlobalRequestsFeed("discover_home_header")}
                className={cn(
                  "hidden md:inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white px-3 py-1.5 text-sm font-bold text-foreground shadow-sm transition-colors",
                  "hover:bg-zinc-50 active:scale-[0.98]",
                  "dark:border-white/10 dark:bg-zinc-800 dark:hover:bg-zinc-700",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40",
                )}
              >
                {t("discover.exploreMore")}
                <ChevronRight className="h-4 w-4 rtl-flip-icon" aria-hidden />
              </button>
            </>
          ) : null}
          {layout === "carousel" && sortedRequests.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Scroll left"
                onClick={() => {
                  const el = carouselRef.current;
                  if (el) el.scrollBy({ left: -(el.clientWidth * 0.85), behavior: "smooth" });
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 active:scale-[0.96] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                <ChevronLeft className="h-4 w-4 rtl-flip-icon" />
              </button>
              <button
                type="button"
                aria-label="Scroll right"
                onClick={() => {
                  const el = carouselRef.current;
                  if (el) el.scrollBy({ left: el.clientWidth * 0.85, behavior: "smooth" });
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 active:scale-[0.96] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                <ChevronRight className="h-4 w-4 rtl-flip-icon" />
              </button>
            </div>
          ) : null}
          {onListingSortChange ? (
            <HomeListingSortButton
              value={listingSort}
              onChange={onListingSortChange}
              filters={listingFilters}
              onFiltersChange={onListingFiltersChange}
              tone="emerald"
            />
          ) : null}
        </div>
      </div>}

      {(!groupByCategory && sortedRequests.length === 0) ||
      (groupByCategory && categoryRows.length === 0) ? (
        <div className="rounded-[18px] border border-dashed border-zinc-200/80 bg-zinc-50/60 px-4 py-8 text-center dark:border-zinc-700 dark:bg-zinc-800/60">
          <p className="text-sm font-semibold text-foreground">
            {t("discover.noSortMatch", {
              sort:
                categoryFilter !== "all" && filteredRequests.length === 0
                  ? t(`discoverHome.filters.${categoryFilter}`)
                  : "this filter",
            })}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("discover.tryAnotherSort")}
          </p>
        </div>
      ) : groupByCategory ? (
        <div className="flex flex-col gap-7">
          {categoryRows.map((row) => (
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
                        discoverCategoryBrowsePath(row.browseCategoryId, "work", row.browseSub),
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.98] dark:bg-emerald-500/15 dark:text-emerald-300"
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
                className="flex items-stretch gap-4 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[19rem] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:w-[calc((100%-2rem)/3)] 2xl:[&>*]:w-[calc((100%-3rem)/4)]"
              >
                {row.rows.map((rowItem) => (
                  <DiscoverNearbyRequestCard
                    key={rowItem.id}
                    row={rowItem}
                    onOpen={() => handleOpenRequest(rowItem.id)}
                    accepted={acceptedJobIds.has(rowItem.id)}
                    accepting={acceptingJobId === rowItem.id}
                    onAccept={() => void handleAccept(rowItem.id, rowItem.client_display_name)}
                    onIgnore={() => handleIgnore(rowItem.id)}
                    onReport={() => openReportDialog(rowItem.id)}
                    onShare={() => void handleShare(rowItem)}
                    saved={savedJobIds.has(rowItem.id)}
                    saveBusy={savingJobId === rowItem.id}
                    onToggleSave={() => void handleToggleSave(rowItem.id)}
                    carouselCard
                    acceptedCount={acceptedCountsByJobId[rowItem.id] ?? 0}
                  />
                ))}
                {row.rows.length < 4 ? (
                  <CategorySparseActions
                    categoryId={row.browseCategoryId}
                    otherSub={row.browseSub}
                    kinds={(["request", "offer"] as const).slice(0, 4 - row.rows.length)}
                  />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div
            ref={layout === "carousel" ? carouselRef : undefined}
            className={
              layout === "carousel"
                ? stackOnMobile
                  ? "flex flex-col gap-4 md:flex-row md:items-stretch md:overflow-x-auto md:pb-2 md:scroll-smooth md:snap-x md:snap-mandatory md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden md:[&>*]:w-[calc((100%-2rem)/3)] 2xl:[&>*]:w-[calc((100%-3rem)/4)] md:[&>*]:shrink-0 md:[&>*]:snap-start"
                  : "flex items-stretch gap-4 overflow-x-auto pb-2 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[19rem] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:w-[calc((100%-2rem)/3)] 2xl:[&>*]:w-[calc((100%-3rem)/4)]"
                : HOME_LISTING_GRID_CLASS
            }
          >
            {(layout === "carousel" ? sortedRequests : visibleRows).map((row) => (
              <DiscoverNearbyRequestCard
                key={row.id}
                row={row}
                onOpen={() => handleOpenRequest(row.id)}
                accepted={acceptedJobIds.has(row.id)}
                accepting={acceptingJobId === row.id}
                onAccept={() => void handleAccept(row.id, row.client_display_name)}
                onIgnore={() => handleIgnore(row.id)}
                onReport={() => openReportDialog(row.id)}
                onShare={() => void handleShare(row)}
                saved={savedJobIds.has(row.id)}
                saveBusy={savingJobId === row.id}
                onToggleSave={() => void handleToggleSave(row.id)}
                carouselCard={layout === "carousel"}
                stackOnMobile={stackOnMobile}
                acceptedCount={acceptedCountsByJobId[row.id] ?? 0}
              />
            ))}
            {layout === "carousel" && carouselEndSlot && sortedRequests.length <= 2
              ? carouselEndSlot
              : null}
            {sparseActions && layout === "carousel" && sortedRequests.length < 4 ? (
              <CategorySparseActions
                categoryId={sparseActions.categoryId}
                otherSub={sparseActions.otherSub}
                kinds={["request"]}
                stackOnMobile={stackOnMobile}
              />
            ) : null}
          </div>
        </>
      )}

      {!groupByCategory && !hideHeading && sortedRequests.length > 0 ? (
        <div className="mt-4 md:hidden">
          <DiscoverOpenHelpRequestsSeeMoreButton
            onClick={() => handleOpenGlobalRequestsFeed("discover_home")}
          />
        </div>
      ) : null}

      <Dialog open={reportJobId != null} onOpenChange={(open) => { if (!open) setReportJobId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("feed.report.titleRequest")}</DialogTitle>
            <DialogDescription>
              {t("feed.report.descriptionRequest")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              {REPORT_REASON_IDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setReportReason(value)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                    reportReason === value
                      ? "border-orange-500 bg-orange-500/10 font-semibold text-orange-600 dark:text-orange-400"
                      : "border-border hover:bg-muted",
                  )}
                >
                  {t(`feed.report.reasons.${value}`)}
                </button>
              ))}
            </div>
            <Textarea
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value)}
              placeholder={t("feed.report.detailsPlaceholder")}
              className="min-h-20 resize-none"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReportJobId(null)}>
              {t("feed.report.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => void handleReportSubmit()}
              disabled={!reportReason || reportSubmitting}
            >
              {reportSubmitting ? t("feed.report.sending") : t("feed.report.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
