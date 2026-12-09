import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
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
  Star,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";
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
import { ListingImageSaveButton } from "@/components/discover/ListingImageSaveButton";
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
import {
  listingCityPart,
  listingUserNotes,
  listingWhenLabel,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import { requestHelpSuggestionTitle } from "@/lib/requestHelpSuggestionDisplay";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { bidirectionalTextProps } from "@/lib/textDirection";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";
import {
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

const REPORT_REASONS = [
  ["spam", "Spam or misleading"],
  ["harassment", "Harassment or bullying"],
  ["hate_speech", "Hate speech"],
  ["nudity", "Nudity or sexual content"],
  ["violence", "Violence or threats"],
  ["misinformation", "False information"],
  ["scam", "Scam or fraud"],
  ["copyright", "Copyright violation"],
  ["other", "Other"],
] as const;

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
  "grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 min-[1440px]:grid-cols-5";

function RequestCardSkeleton() {
  return (
    <div className="flex h-[10rem] items-stretch gap-3 overflow-hidden rounded-[20px] bg-white pe-3 shadow-[0_5px_20px_rgba(15,23,42,0.08)] dark:bg-[#1d1f21] md:h-auto md:flex-col md:pe-0">
      <div className="w-[9.25rem] shrink-0 self-stretch animate-pulse bg-zinc-200 dark:bg-zinc-800 md:aspect-[4/3] md:w-full md:self-auto" />
      <div className="min-w-0 flex-1 space-y-2 py-1 md:px-4 md:pb-4 md:pt-3.5">
        <div className="h-6 w-24 animate-pulse rounded-full bg-emerald-100 dark:bg-emerald-500/15" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-700/80" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/60" />
        <div className="hidden gap-2 pt-1 md:flex">
          <div className="h-10 flex-[2] animate-pulse rounded-full bg-emerald-200/80 dark:bg-emerald-500/25" />
          <div className="h-10 w-16 animate-pulse rounded-full bg-zinc-100 dark:bg-zinc-800" />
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
  const listingTitle = (
    localizedListingTitle(t, {
      kind: "request",
      categoryLabel:
        requestHelpSuggestionTitle(categoryId, row.service_details) || category,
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
  const whenLabel = formatOpenHelpRequestWhen(row);
  const author = row.client_display_name?.trim() || "Member";
  const timeAgo = preview
    ? t("createJob.preview.justNow", { defaultValue: "Just now" })
    : row.created_at
      ? formatDistanceToNow(new Date(row.created_at), {
          addSuffix: true,
          locale: dateFnsLocaleFor(i18n.language),
        })
      : "";
  const budget = formatOpenHelpRequestBudget(row);
  const budgetLabel = budget
    ? row.budget_rate_type === "per_hour"
      ? `${budget}/hr`
      : budget
    : null;
  const clientRating =
    row.client_average_rating != null && Number(row.client_average_rating) > 0
      ? Number(row.client_average_rating)
      : null;

  const isCarousel = carouselCard || preview;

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
        "group relative flex w-full items-stretch overflow-visible rounded-[20px] bg-white p-0 text-left shadow-[0_5px_20px_rgba(15,23,42,0.08)] outline-none dark:bg-[#1d1f21] dark:shadow-none",
        preview
          ? "h-auto flex-col gap-0 pe-0"
          : cn(
              "cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_26px_rgba(15,23,42,0.12)] focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2",
              isCarousel
                ? "h-auto flex-col gap-0 pe-0"
                : "h-[10rem] gap-2.5 pe-2 md:h-auto md:flex-col md:gap-0 md:pe-0",
            ),
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-800",
          isCarousel
            ? "aspect-[4/3] w-full rounded-t-[20px]"
            : "w-[9.25rem] self-stretch rounded-s-[20px] md:aspect-[4/3] md:w-full md:self-auto md:rounded-b-none md:rounded-t-[20px]",
        )}
      >
        <img
          src={categoryArt}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover"
          loading="eager"
          decoding="async"
        />
        {image && image !== categoryArt ? (
          <img
            key={image}
            src={storageImageUrl(image, { width: 900, quality: 82, resize: "contain" })}
            alt=""
            className="absolute inset-0 z-[1] h-full w-full object-cover transition-transform duration-500 md:group-hover:scale-[1.04]"
            loading="lazy"
            decoding="async"
            onError={() => setImageIndex((i) => i + 1)}
          />
        ) : null}
        {preview ? null : (
          <ListingImageSaveButton
            saved={saved}
            busy={saveBusy}
            label={saved ? "Remove from saved" : "Save request"}
            onToggle={onToggleSave ?? (() => undefined)}
          />
        )}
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
          isCarousel
            ? "w-full justify-start px-3.5 pb-3.5 pt-2.5"
            : "w-0 flex-1 basis-0 justify-center py-3 md:w-auto md:justify-start md:px-4 md:py-0 md:pt-2.5",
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
          {row.is_verified === true ? (
            <BadgeCheck
              className="h-3.5 w-3.5 shrink-0"
              fill="#0ea5e9"
              color="#ffffff"
              aria-label="Verified"
            />
          ) : null}
          {clientRating != null ? (
            <span className="ms-auto inline-flex shrink-0 items-center gap-0.5 text-[12px] font-bold leading-none text-zinc-900 dark:text-zinc-100 md:text-[13px]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
              {clientRating.toFixed(1)}
              <span className="font-semibold text-zinc-500">
                ({row.client_total_ratings ?? 0})
              </span>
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
                  "text-[15px] font-bold [overflow-wrap:normal] [word-break:normal] md:text-[16px]",
                  notesToShow ? "line-clamp-1 md:line-clamp-2" : "line-clamp-2",
                ),
          )}
          dir={titleLayout.dir}
        >
          {title}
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
        <p className="mt-1 truncate text-[12px] font-semibold text-zinc-600 dark:text-zinc-400 md:mt-1.5 md:w-fit md:max-w-full md:rounded-full md:bg-zinc-100 md:px-2.5 md:py-1 md:text-[12px] md:font-semibold md:text-zinc-700 dark:md:bg-zinc-800 dark:md:text-zinc-300">
          {category}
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
        className="relative flex shrink-0 items-end self-end pb-2.5 pe-0.5 md:mx-4 md:mb-3.5 md:mt-2 md:items-center md:justify-between md:gap-2 md:self-stretch md:p-0"
      >
        {timeAgo ? (
          <span className="hidden truncate text-[11px] font-normal text-zinc-900 dark:text-white md:inline">
            {timeAgo}
          </span>
        ) : (
          <span className="hidden md:inline" />
        )}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label="Request options"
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
              {accepted ? "Accepted" : "Accept"}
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
              Ignore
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
              Share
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
              Report post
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
}: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();
  const isAdmin = profile?.is_admin === true;
  const { addToast } = useToast();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const carouselRef = useRef<HTMLDivElement>(null);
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
    enabled: Boolean(enabled && user?.id),
    staleTime: 30 * 1000,
    queryFn: () => fetchClientOpenJobRequestsForFeed(user!.id),
  });
  const loading = loadingDiscover && openRequests.length === 0;
  const mergedOpenRequests = useMemo(() => {
    const byId = new Map<string, DiscoverOpenHelpRequestRow>();
    for (const row of openRequests) byId.set(row.id, row);
    for (const row of ownOpenRequests) byId.set(row.id, row);
    return [...byId.values()];
  }, [openRequests, ownOpenRequests]);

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
      return matchesListingFilters(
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
      );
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
  }, [filteredRequests, listingFilters, listingSort, viewerLocation]);

  const visibleRows = useMemo(
    () => (isAdmin ? sortedRequests : sortedRequests.slice(0, MAX_VISIBLE)),
    [isAdmin, sortedRequests],
  );
  const hasMore = !isAdmin && sortedRequests.length > MAX_VISIBLE;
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
    return (
      <section className={cn("w-full", className)} aria-label={t("discover.requestsNearYou")}>
        <div className="mb-5 h-7 w-56 animate-pulse rounded bg-emerald-100 dark:bg-emerald-500/15" />
        <div className={HOME_LISTING_GRID_CLASS}>
          {Array.from({ length: 5 }, (_, i) => (
            <RequestCardSkeleton key={i} />
          ))}
        </div>
      </section>
    );
  }

  if (undismissedRequests.length === 0) return null;

  return (
    <section className={cn("w-full", className)} aria-label={t("discover.requestsNearYou")}>
      <div data-guide="find-requests" data-guide-rank="primary" className="mb-5 flex items-center justify-between gap-3">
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
      </div>

      {sortedRequests.length === 0 ? (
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
      ) : (
        <>
          <div
            ref={layout === "carousel" ? carouselRef : undefined}
            className={
              layout === "carousel"
                ? "flex gap-4 overflow-x-auto pb-2 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[230px] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:w-[calc((100%-32px)/3)] lg:[&>*]:w-[calc((100%-48px)/4)]"
                : "grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 min-[1440px]:grid-cols-5"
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
              />
            ))}
          </div>
        </>
      )}

      {sortedRequests.length > 0 ? (
        <div className="mt-4 md:hidden">
          <DiscoverOpenHelpRequestsSeeMoreButton
            onClick={() => handleOpenGlobalRequestsFeed("discover_home")}
          />
        </div>
      ) : null}

      <Dialog open={reportJobId != null} onOpenChange={(open) => { if (!open) setReportJobId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Report request</DialogTitle>
            <DialogDescription>
              Tell us why this help request should be reviewed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              {REPORT_REASONS.map(([value, label]) => (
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
                  {label}
                </button>
              ))}
            </div>
            <Textarea
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value)}
              placeholder="Additional details (optional)"
              className="min-h-20 resize-none"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReportJobId(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleReportSubmit()}
              disabled={!reportReason || reportSubmitting}
            >
              {reportSubmitting ? "Sending…" : "Submit report"}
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
