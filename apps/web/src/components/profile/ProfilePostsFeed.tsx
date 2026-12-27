import { Fragment, useState, useEffect, useCallback, useRef, useMemo, useLayoutEffect, type DragEvent, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/data/keys";
import { enqueuePostEmbedding } from "@/lib/postRecommendations";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FeedOfferMediaCarousel } from "@/components/community/FeedOfferMediaCarousel";
import {
  FeedHelpersCarousel,
  type FeedCarouselHelperProfile,
} from "@/components/community/FeedHelpersCarousel";
import { GuestAwareProfileLink } from "@/components/GuestAwareProfileLink";
import { GuestCategoryComposeDialog, type GuestComposeKind } from "@/components/header/GuestCategoryComposeDialog";
import {
  clearGuestOfferComposeDraft,
  consumePendingGuestPostResume,
  readGuestOfferComposeDraft,
  writeGuestOfferComposeDraft,
  writePendingGuestPostResume,
} from "@/lib/pendingGuestPostResume";
import { GuestPostRegisterModal } from "@/components/auth/GuestPostRegisterModal";
import { LandingSignupDialog } from "@/components/landing/LandingSignupPopup";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow, format, parseISO } from "date-fns";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import {
  Heart,
  MessageCircle,
  Send,
  Plus,
  X,
  Loader2,
  AtSign,
  LayoutGrid,
  Sparkles,
  BadgeCheck,
  VolumeX,
  Volume2,
  Bookmark,
  Briefcase,
  Users,
  CalendarDays,
  MapPin,
  MapPinned,
  Coins,
  HelpCircle,
  LifeBuoy,
  Clock,
  UserCheck,
  HeartHandshake,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Phone,
  Star,
  UsersRound,
  Pencil,
} from "lucide-react";
import { WhatsAppIcon, TelegramIcon } from "@/components/BrandIcons";
import { getTelegramLink, getWhatsAppLink } from "@/lib/socialContactLinks";
import { isIdentityVerified, roleAccountVerifyPath } from "@/lib/kyc";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { useToast } from "@/components/ui/toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AvatarWithLiveDot } from "@/components/AvatarWithLiveDot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  AiPostWriterDialog,
  AiWriteButton,
  type AiPostType,
} from "@/components/compose/AiPostWriterDialog";
import { DescribeHelpFromPhotoButton } from "@/components/compose/DescribeHelpFromPhotoButton";
import {
  OfferCategorySidePanel,
  offerCategoryDisplay,
} from "@/components/compose/OfferCategorySidePanel";
import { OfferComposeFields } from "@/components/compose/OfferComposeFields";
import { cn, noFieldSpinnerClass } from "@/lib/utils";
import {
  mobileSheetSafePaddingBottom,
} from "@/lib/mobileModalLayout";
import { useIsMobileViewport } from "@/lib/discoverSheetDialog";
import { useCommunityFeedOverlayLock } from "@/hooks/useCommunityFeedOverlayLock";
import { MobileSnapBottomSheet } from "@/components/ui/MobileSnapBottomSheet";
import { useGooglePlacesPacModalSupport } from "@/lib/googlePlacesPacModal";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
import {
  bidirectionalInputProps,
  bidirectionalTextProps,
} from "@/lib/textDirection";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import {
  TranslatableCommentBody,
  TranslateLinkButton,
} from "@/components/translate/TranslateTextControl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SimpleCalendar } from "@/components/SimpleCalendar";
import { LocationPicker } from "@/components/LocationPicker";
import { DualLocationPicker } from "@/components/DualLocationPicker";
import { FeedPickupRouteMedia } from "@/components/community/FeedPickupRouteMedia";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  PUBLIC_PROFILE_MEDIA_BUCKET,
  publicProfileMediaPublicUrl,
} from "@/lib/publicProfileMedia";
import { mediaUrl as optimizedMediaUrl } from "@/lib/imageTransform";
import { PosterVideo } from "@/lib/videoPoster";
import { FeedPostImage } from "@/components/profile/FeedPostImage";
import { compressImageFile } from "@/lib/compressImageFile";
import {
  scrollToProfilePostWhenReady,
  parseProfilePostShareId,
  isolatedOfferPostPath,
  GLOBAL_POSTS_PATH,
  buildProfilePostSharePayloadSync,
  copyTextToClipboard,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import {
  applyProfilePostExtras,
  fetchProfilePostCore,
  fetchProfilePostExtras,
  preloadProfilePostImage,
  preloadedProfilePostImageRatio,
  type FetchedProfilePost,
} from "@/lib/fetchProfilePostById";
import { originalLanguageForUserText } from "@/lib/detectTextLocale";
import {
  precomputedFromProfilePostOverlay,
  withProfilePostTranslationOverlays,
} from "@/lib/profilePostTranslations";
import type { ProfilePostTranslationOverlay } from "@/lib/profilePostTranslations";
import {
  debugProfilePostDeepLink,
  warnProfilePostDeepLink,
} from "@/lib/profilePostDeepLinkDebug";
import type { AvailabilityPayload } from "@/lib/availabilityPosts";
import {
  isServiceCategoryId,
  CUSTOM_POST_CATEGORY_MAX_LEN,
  OTHER_HELP_SUBCATEGORIES,
  otherHelpSubcategoryLabel,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import {
  HIRE_CATEGORY_TILE_UI,
  OTHER_HELP_SUBCATEGORY_UI,
  categoryBadgeBoxClass,
  categoryIllustrationSrc,
} from "@/lib/discoverCategoryTileIcons";
import { useRealtimeSubscription } from "@/hooks/useRealtimeSubscription";
import { useProfilePostsFeedRealtime } from "@/hooks/useProfilePostsFeedRealtime";
import { FavoritesPostsSidePanel } from "@/components/discover/FavoritesPostsSidePanel";
import {
  isProfileOfferOrRequestPost,
  ProfileOfferRequestListRow,
} from "@/components/profile/ProfileOfferRequestListRow";
import { PostOverflowMenu } from "@/components/profile/PostOwnerActionsMenu";
import { ReportPostDialog } from "@/components/profile/ReportPostDialog";
import {
  editOpenRequestPath,
  editProfilePostPath,
} from "@/lib/editPostPaths";
import {
  mapOpenHelpRequestToFeedPost,
  jobRequestMatchesFeedFilters,
  type JobRequestFeedPost,
} from "@/lib/openHelpRequestFeedPost";
import { JobRequestCommentsSidePanel } from "@/components/jobs/JobRequestCommentsSidePanel";
import { PostDetailAuthorStrips } from "@/components/profile/PostDetailAuthorStrips";
import { JobRequestCommentsModal } from "@/components/jobs/JobRequestCommentsModal";
import {
  applyJobRequestEngagement,
  fetchJobRequestEngagement,
  fetchJobRequestForFeedById,
} from "@/lib/fetchJobRequestForFeed";
import {
  fetchAcceptedJobRequestsForFeed,
  fetchClientOpenJobRequestsForFeed,
} from "@/lib/fetchAcceptedJobRequestsForFeed";
import {
  feedItemDomId,
  isolatedOpenRequestPath,
  parseJobRequestShareId,
  scrollToFeedItemWhenReady,
  buildJobRequestSharePayload,
} from "@/lib/jobRequestShare";
import { acceptOpenHelpRequest } from "@/lib/acceptOpenHelpRequest";
import { toggleJobRequestFavorite } from "@/lib/jobRequestFavorites";
import { toggleProfilePostFavorite } from "@/lib/profilePostFavorites";
import { useJobRequestFavoriteIds } from "@/hooks/data/useJobRequestFavoriteIds";
import { useProfilePostFavoriteIds } from "@/hooks/data/useProfilePostFavoriteIds";
import {
  buildPostTextInputFromProfile,
  generatePostText,
  mapProfilePostTypeToCopyType,
} from "@/utils/postTextTemplates";
import { parseGeneratedPostCopy, type GeneratedPostCopy } from "@/lib/generatedPostCopy";
import {
  POST_FREE_TEXT_MAX_CHARS,
  preferredPostFreeText,
} from "@/lib/postFreeText";
import { schedulePublishedPostReview } from "@/lib/qualityReview";
import {
  feedPostDescription,
  feedLocationDisplayLabel,
  feedPostLocationAddress,
  feedPostLocationLine,
  feedPostPickupRoute,
  feedPostServiceCategoryMeta,
  feedPostTitle,
  feedPostTypeCategorySubtitleText,
  feedPostTypeId,
  globalFeedCtaLabel,
  globalFeedCardSurfaceForMedia,
  globalFeedMobileCardClass,
  globalFeedMobileCardClassForMedia,
  globalFeedMobileCardPadClass,
  globalFeedMobileCommentsComposerWrapClass,
  globalFeedMobileCommentsInputClass,
  globalFeedMobileCommentsInputShellClass,
  globalFeedMobileCommentsSendBtnClass,
  globalFeedMobileCommentsSheetClass,
  globalFeedMobileEngagementRowClassForMedia,
  globalFeedPostTypeOutlineBadgeClass,
  globalFeedPrimaryCtaClass,
  feedWhenDisplayLabel,
  shouldShowPostTypeCategorySubtitle,
  type ViewerLocation,
} from "@/lib/globalFeedPostUi";
import {
  joinListingLeadAndNotes,
  listingCityPart,
  listingDurationLabel,
  listingUserNotes,
  listingWhenLabel,
  localizedListingBody,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import {
  REQUEST_HELP_WHEN_OPTIONS,
  isRequestHelpWhenExpired,
  isRequestHelpWhenUrgent,
  requestHelpWhenOptionButtonClass,
  type RequestHelpTimeframe,
} from "@/lib/requestHelpWhen";
import { isJobOpenForDiscoverListing } from "@/lib/discoverOpenJobStatuses";
import {
  isolatedFeedDetailRows,
} from "@/lib/isolatedFeedPostDetails";
import { requestHelpSuggestionTitle } from "@/lib/requestHelpSuggestionDisplay";
import type { FollowUpAnswers } from "@/lib/createJobRequestSubmit";
import {
  EMPTY_OFFER_AVAILABILITY,
  defaultOfferRateType,
  formatOfferAvailability,
  serializeOfferAvailability,
  type OfferAvailability,
  type OfferRateType,
} from "@/lib/offerAvailability";
import { personInitials } from "@/lib/personInitials";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import {
  requestPostAccentTextClass,
  requestPostAccentTextStrongClass,
  requestPostBudgetTextClass,
  requestPostCtaClass,
  requestPostCtaPendingClass,
  requestPostThemeMeta,
  requestPostUrgentBadgeClass,
} from "@/lib/requestPostTheme";
import {
  getProfilePostListingStatus,
  isProfilePostListingStatusActive,
  listingStatusForPostType,
  profilePostListingStatusBadgeClass,
  profilePostListingStatusButtonActiveClass,
  profilePostListingStatusLabel,
  profilePostListingStatusMarkLabel,
  type ProfilePostListingStatus,
} from "@/lib/profilePostListingStatus";
import {
  isReelsViewerPost,
  PostMediaReelsViewer,
  type ReelFeedPost,
} from "@/components/profile/PostMediaReelsViewer";
import { PostMediaGalleryModal } from "@/components/profile/PostMediaGalleryModal";
import {
  MAX_PROFILE_POST_MEDIA,
  allProfilePostStoragePaths,
  getProfilePostMediaItems,
  type ProfilePostMediaItem,
} from "@/lib/profilePostMedia";
import type { CommunityFeedAdvancedFilters } from "@/lib/communityFeedFilters";
import { postMatchesAdvancedFeedFilters } from "@/lib/communityFeedFilters";
import {
  collectLinkedJobRequestIdsFromProfilePosts,
  createJobRequestFromRequestHelpCompose,
  linkedJobRequestIdFromPost,
} from "@/lib/createJobFromRequestHelpCompose";
import { openCommunityContact } from "@/lib/communityContact";
import {
  fetchEventPostHelperCounts,
  getEventJoinInterestStatus,
  parseEventHelpersNeeded,
  recordEventJoinInterest,
  type EventJoinInterestStatus,
} from "@/lib/profilePostEventJoin";
import { preventDialogDismissForGooglePlacesPac } from "@/lib/googlePlacesPacModal";
import { haversineDistanceKm } from "@/lib/geo";

function mergeProfilePostMetadata(
  metadata: Record<string, unknown> | null | undefined,
  customCategory: string | null | undefined,
): Record<string, unknown> | null {
  const base =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? { ...metadata }
      : {};
  const trimmed = customCategory?.trim();
  if (trimmed) base.custom_category = trimmed;
  return Object.keys(base).length > 0 ? base : null;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ProfileSnippet = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  is_verified?: boolean | null;
  /** Active 24h go-live window end (from `freelancer_profiles`), if any. */
  live_until?: string | null;
  telegram_username?: string | null;
  role?: string | null;
  city?: string | null;
  bio?: string | null;
  whatsapp_number_e164?: string | null;
  share_whatsapp?: boolean | null;
  share_telegram?: boolean | null;
  average_rating?: number | null;
  total_ratings?: number | null;
};

export type ProfilePost = {
  id: string;
  author_id: string;
  caption: string | null;
  media_type: "image" | "video" | null;
  storage_path: string | null;
  tagged_user_ids: string[];
  created_at: string;
  author?: ProfileSnippet;
  like_count: number;
  comment_count: number;
  /** Total share-button taps recorded (see profile_post_shares). */
  share_click_count: number;
  /** Distinct logged-in users who tapped share at least once. */
  share_distinct_user_count: number;
  liked_by_me: boolean;
  tagged_profiles: ProfileSnippet[];
  source: "post"; // discriminator
  post_type_id?: string | null;
  post_types?: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  } | null;
  post_metadata?: any | null;
  ai_generated_copy?: GeneratedPostCopy | null;
  /** Accepted helper count for event posts (from join interests). */
  event_accepted_helpers_count?: number;
  original_language?: string | null;
  translation_overlay?: ProfilePostTranslationOverlay | null;
};

export type AvailabilityPost = {
  id: string;
  author_id: string;
  caption: string | null; // mapped from note
  media_type: null;
  storage_path: null;
  tagged_user_ids: string[];
  created_at: string;
  author?: ProfileSnippet;
  like_count: number;
  comment_count: number;
  share_click_count: number;
  share_distinct_user_count: number;
  liked_by_me: boolean;
  tagged_profiles: ProfileSnippet[];
  source: "availability"; // discriminator
  category: string;
  availability_payload: AvailabilityPayload | null;
};

export type FeedPost = ProfilePost | AvailabilityPost | JobRequestFeedPost;

export type PostComment = {
  id: string;
  body: string;
  created_at: string;
  author_id: string;
  author?: ProfileSnippet;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Select value used when the user wants to type a free-form "Other" category. */
const OTHER_CATEGORY_CUSTOM_VALUE = "__custom__";

function feedCategoryLabel(
  t: TFunction,
  categoryId?: string | null,
  customCategory?: string | null,
): string {
  if (categoryId === "other_help" && customCategory?.trim()) {
    const trimmed = customCategory.trim();
    const subLabel = otherHelpSubcategoryLabel(trimmed);
    if (subLabel) {
      return t(`otherHelpSubcategories.${trimmed}`, { defaultValue: subLabel });
    }
    return trimmed;
  }
  if (categoryId && isServiceCategoryId(categoryId)) {
    return t(`feed.categories.${categoryId}`);
  }
  if (!categoryId) return t("feed.categories.help_request");
  return categoryId.replace(/_/g, " ");
}

function feedContactLabel(t: TFunction, fullName: string | null | undefined): string {
  return t("feed.contactName", {
    name: fullName?.trim() || t("feed.defaultUser"),
  });
}

const FEED_WHEN_LABEL_KEYS: Record<string, string> = {
  now: "feed.filters.whenNow",
  today: "feed.filters.whenToday",
  tomorrow: "feed.filters.whenTomorrow",
  this_week: "feed.filters.whenThisWeek",
  custom: "feed.filters.whenCustom",
};

function feedEventDateTimeLabel(
  t: TFunction,
  language: string,
  metadata: {
    date_time?: string | null;
    event_date?: string | null;
    event_time?: string | null;
  },
): string | null {
  if (metadata.event_date?.trim()) {
    try {
      const base = parseISO(metadata.event_date.trim());
      if (!Number.isNaN(base.getTime())) {
        const locale = dateFnsLocaleFor(language);
        const [hours, minutes] = (metadata.event_time ?? "00:00")
          .split(":")
          .map((part) => parseInt(part, 10));
        const dt = new Date(base);
        dt.setHours(
          Number.isFinite(hours) ? hours : 0,
          Number.isFinite(minutes) ? minutes : 0,
          0,
          0,
        );
        return t("feed.event.dateTime", {
          date: format(dt, "EEEE, MMMM d", { locale }),
          time: format(dt, "h:mm a", { locale }),
        });
      }
    } catch {
      /* fall through to stored string */
    }
  }
  return metadata.date_time?.trim() ?? null;
}

function feedWhenLabel(
  t: TFunction,
  metadata: {
    timeframe?: string | null;
    custom_when?: string | null;
  },
  createdAt?: string | null,
  language?: string,
): string | null {
  return feedWhenDisplayLabel(t, metadata, createdAt, language);
}

function feedRateTypeLabel(t: TFunction, rateType?: string | null): string {
  if (rateType === "per_treatment") {
    return t("feed.budget.perTreatment", { defaultValue: "per treatment" });
  }
  return rateType === "per_hour"
    ? t("feed.budget.perHour")
    : t("feed.budget.fixedPrice");
}

/** Renders the official Discover-home icon for a service category (cleaning → Sparkles, nanny → Baby, etc.). */
function CategoryIcon({
  categoryId,
  className,
  variant = "default",
}: {
  categoryId: string;
  className?: string;
  variant?: "default" | "badge";
}) {
  const normalized = (categoryId ?? "").trim().toLowerCase();
  const mainUi = isServiceCategoryId(normalized) ? HIRE_CATEGORY_TILE_UI[normalized] : null;
  const subUi = OTHER_HELP_SUBCATEGORY_UI[normalized] ?? null;
  const ui = subUi ?? mainUi;
  const Icon = ui?.Icon ?? HelpCircle;
  const colorClass =
    variant === "badge"
      ? ui?.badgeIconClass ?? "text-slate-700"
      : ui?.iconClass ?? "text-muted-foreground";

  return (
    <Icon
      className={cn(colorClass, className)}
      strokeWidth={2.25}
      aria-hidden
    />
  );
}

function renderCaptionWithMentions(caption: string): React.ReactNode {
  const parts = caption.split(/(@\w+)/g);
  return parts.map((p, i) =>
    p.startsWith("@") ? (
      <span key={i} className="font-semibold text-orange-600 dark:text-orange-400">
        {p}
      </span>
    ) : (
      p
    ),
  );
}

// ─── Comment Dialog ───────────────────────────────────────────────────────────

function ReelsStyleCommentComposer({
  draft,
  onDraftChange,
  onSubmit,
  submitting,
  placeholder,
  signedIn,
  onSignIn,
  variant = "reels",
}: {
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  placeholder: string;
  signedIn: boolean;
  onSignIn: () => void;
  variant?: "reels" | "feed";
}) {
  if (!signedIn) {
    return (
      <div className="space-y-2">
        <p className="text-center text-sm text-muted-foreground">
          Join the community to comment and connect with others.
        </p>
        <Button
          type="button"
          className={cn(
            "h-10 w-full rounded-xl font-bold",
            "bg-black text-white hover:bg-black/90 focus-visible:ring-white/30",
          )}
          onClick={onSignIn}
        >
          Sign in / Register
        </Button>
      </div>
    );
  }

  const isFeedVariant = variant === "feed";
  const [expanded, setExpanded] = useState(false);
  const isMultiline = expanded && Boolean(draft);

  return (
    <div className={cn("flex gap-3", isMultiline ? "items-end" : "items-center")}>
      <div
        className={cn(
          "min-w-0 flex-1 px-4 py-3.5 transition-[border-radius]",
          isMultiline ? "rounded-2xl" : "rounded-full",
          isFeedVariant
            ? cn(
                globalFeedMobileCommentsInputShellClass,
                isMultiline ? "md:rounded-2xl" : "md:rounded-full",
                "md:border md:border-zinc-200/90 md:bg-zinc-100 md:px-4 md:py-2.5 md:dark:border-white/10 md:dark:bg-zinc-800",
              )
            : "bg-zinc-800/95 dark:bg-zinc-700/90",
        )}
      >
        <textarea
          rows={1}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => {
            const val = e.target.value;
            onDraftChange(val);
            e.currentTarget.style.height = "auto";
            const nextH = Math.min(e.currentTarget.scrollHeight, 200);
            e.currentTarget.style.height = `${nextH}px`;
            setExpanded(val.includes("\n") || nextH > 36);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              onSubmit();
            }
          }}
          maxLength={4000}
          disabled={submitting}
          style={!draft ? { height: "auto" } : undefined}
          {...bidirectionalInputProps(
            draft,
            cn(
              "w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-snug outline-none disabled:opacity-60 [scrollbar-width:thin]",
              isFeedVariant
                ? cn(
                    globalFeedMobileCommentsInputClass,
                    "md:text-zinc-900 md:placeholder:text-zinc-500 md:dark:text-white md:dark:placeholder:text-white/45",
                  )
                : "text-white placeholder:text-white/45",
            ),
          )}
          aria-label={placeholder}
        />
      </div>
      <button
        type="button"
        disabled={submitting || !draft.trim()}
        onClick={onSubmit}
        className={cn(
          "shrink-0 p-1 transition active:scale-95 disabled:opacity-35",
          isFeedVariant
            ? cn(
                globalFeedMobileCommentsSendBtnClass,
                "md:inline-flex md:h-10 md:w-10 md:items-center md:justify-center md:rounded-full md:p-0",
                draft.trim()
                  ? "md:bg-orange-600 md:text-white md:hover:bg-orange-700"
                  : "md:bg-zinc-100 md:text-zinc-400 md:dark:bg-zinc-800 md:dark:text-zinc-500 md:disabled:opacity-100",
              )
            : "text-foreground dark:text-white",
        )}
        aria-label="Post comment"
      >
        {submitting ? (
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
        ) : (
          <Send className="h-6 w-6" strokeWidth={2.25} aria-hidden />
        )}
      </button>
    </div>
  );
}

const MOBILE_COMMENTS_SHEET_MAX_HEIGHT = "min(62dvh, 520px)";
const MOBILE_COMMENTS_SHEET_EXPANDED_HEIGHT = "min(92dvh, 720px)";
const MOBILE_COMMENTS_ANIM_MS = 420;

type CommentsPostPreview = {
  authorName: string;
  authorPhotoUrl?: string | null;
  isVerified?: boolean;
  text?: string | null;
  mediaUrl?: string | null;
  mediaType?: "image" | "video" | null;
};

function feedPostPreviewText(post: FeedPost): string | null {
  const isListing =
    post.source === "job_request" ||
    (post.source === "post" &&
      (post.post_type_id === "request_help" ||
        post.post_type_id === "offer_service"));
  if (isListing) {
    const notes = listingUserNotes(
      post.caption,
      post.ai_generated_copy?.short_text,
      post.ai_generated_copy?.title,
      post.source === "job_request" ? post.row?.notes : null,
    );
    return notes || null;
  }
  if (post.source === "post") {
    const body = preferredPostFreeText(
      post.caption,
      post.ai_generated_copy?.short_text,
    );
    if (body) return body;
    const generated = post.ai_generated_copy;
    if (generated?.feed_preview?.trim()) return generated.feed_preview.trim();
    if (generated?.title?.trim()) return generated.title.trim();
    return null;
  }
  const caption = post.caption?.trim();
  if (caption) return caption;
  return null;
}

function buildCommentsPostPreview(post: FeedPost): CommentsPostPreview {
  return {
    authorName: post.author?.full_name?.trim() || "Member",
    authorPhotoUrl: post.author?.photo_url,
    isVerified: post.author?.is_verified ?? undefined,
    text: feedPostPreviewText(post),
    mediaUrl:
      post.media_type && post.storage_path
        ? publicProfileMediaPublicUrl(post.storage_path)
        : null,
    mediaType: post.media_type,
  };
}

function CommentsMobilePostPreview({ preview }: { preview: CommentsPostPreview }) {
  const text = preview.text?.trim();
  const hasMedia = Boolean(preview.mediaUrl);

  return (
    <article
      className={cn(
        "pointer-events-none flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl",
        "bg-background text-foreground",
        "shadow-[0_28px_90px_-16px_rgba(0,0,0,0.65)]",
      )}
    >
      <header className="flex shrink-0 items-center gap-3 px-4 py-3">
        <Avatar className="h-10 w-10 shrink-0 ring-2 ring-background">
          <AvatarImage src={preview.authorPhotoUrl ?? undefined} />
          <AvatarFallback className="text-sm font-bold">
            {preview.authorName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <p className="truncate text-[15px] font-bold tracking-tight">
            {preview.authorName}
          </p>
          {preview.isVerified ? (
            <BadgeCheck
              className="h-[18px] w-[18px] shrink-0"
              fill="#0ea5e9"
              color="#ffffff"
              aria-label="Verified"
            />
          ) : null}
        </div>
      </header>

      {hasMedia ? (
        <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
          {preview.mediaType === "video" ? (
            <video
              src={preview.mediaUrl!}
              className="absolute inset-0 h-full w-full object-cover"
              muted
              playsInline
              autoPlay
              loop
              preload="metadata"
              aria-hidden
            />
          ) : (
            <img
              src={preview.mediaUrl!}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent"
            aria-hidden
          />
        </div>
      ) : text ? (
        <div
          className={cn(
            "flex min-h-0 flex-1 items-center px-5 py-6",
            "bg-gradient-to-br from-zinc-100 via-zinc-50 to-orange-50/80",
            "dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-800",
          )}
        >
          <p
            {...bidirectionalTextProps(
              text,
              "line-clamp-[8] text-[15px] font-medium leading-relaxed text-foreground/90",
            )}
          >
            {text}
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center bg-muted/40 px-5 py-8">
          <MessageCircle
            className="h-10 w-10 text-muted-foreground/35"
            strokeWidth={1.75}
            aria-hidden
          />
        </div>
      )}

      {hasMedia && text ? (
        <footer className="shrink-0 bg-background/95 px-4 py-3 backdrop-blur-sm">
          <p
            {...bidirectionalTextProps(
              text,
              "line-clamp-2 text-[13px] leading-snug text-foreground/90",
            )}
          >
            <span className="font-bold">{preview.authorName}</span>{" "}
            {text}
          </p>
        </footer>
      ) : null}
    </article>
  );
}

function CommentsDialog({
  postId,
  open,
  onClose,
  postPreview,
  overlayClassName,
}: {
  postId: string;
  open: boolean;
  onClose: () => void;
  postPreview?: CommentsPostPreview | null;
  overlayClassName?: string;
}) {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { addToast } = useToast();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const dateLocale = dateFnsLocaleFor(i18n.language);
  const isMobile = useIsMobileViewport();
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [presented, setPresented] = useState(false);

  useEffect(() => {
    if (!open) {
      setPresented(false);
      const timer = window.setTimeout(() => setMounted(false), MOBILE_COMMENTS_ANIM_MS);
      return () => window.clearTimeout(timer);
    }
    setMounted(true);
    setSheetExpanded(true);
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setPresented(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      const { data: rows, error } = await supabase
        .from("profile_post_comments")
        .select("id, body, created_at, author_id")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });
      if (error) throw error;

      const list = (rows ?? []) as Omit<PostComment, "author">[];
      if (list.length === 0) { setComments([]); return; }

      const ids = [...new Set(list.map((r) => r.author_id))];
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, is_verified")
        .in("id", ids);
      const map = new Map((profs ?? []).map((p) => [p.id as string, p as ProfileSnippet]));
      setComments(list.map((r) => ({ ...r, author: map.get(r.author_id) })));
    } catch (e) {
      console.error("[ProfilePostsFeed] comments fetch", e);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (open) void fetchComments();
  }, [open, fetchComments]);

  // Live updates while the dialog is open (new / deleted comments).
  useRealtimeSubscription(
    {
      table: "profile_post_comments",
      event: "*",
      filter: `post_id=eq.${postId}`,
      enabled: open,
    },
    () => {
      void fetchComments();
    },
  );

  useEffect(() => {
    if (comments.length > 0) {
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  }, [comments.length]);

  async function submitComment() {
    const body = draft.trim();
    if (!body) return;
    if (!user?.id || !profile?.id) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("profile_post_comments").insert({
        post_id: postId,
        author_id: user.id,
        body,
      });
      if (error) throw error;
      setDraft("");
      void fetchComments();
    } catch (e) {
      addToast({ title: "Could not post comment", variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  if (!mounted) return null;

  const dismiss = () => {
    if (!presented) return;
    setPresented(false);
    window.setTimeout(() => onClose(), MOBILE_COMMENTS_ANIM_MS);
  };

  const commentsHeader = (
    <div className="flex shrink-0 items-center gap-2 px-4 py-3 max-md:px-4 md:px-5">
      <MessageCircle className="h-5 w-5 text-orange-500" strokeWidth={2} />
      <h2
        id="comments-sheet-title"
        className="text-base font-bold text-foreground max-md:text-[15px] max-md:font-extrabold"
      >
        {t("common.comments")}
      </h2>
    </div>
  );

  const commentsBody = (
    <ScrollArea className="min-h-0 flex-1 px-4 max-md:px-4 md:px-5">
      <div className="space-y-4 py-4 max-md:space-y-4 md:space-y-5">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : comments.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("feed.noCommentsYet")}
          </p>
        ) : (
          comments.map((c) => {
            const name = c.author?.full_name?.trim() || "Member";
            return (
              <div key={c.id} className="flex gap-2.5 max-md:gap-2.5 md:gap-3">
                {c.author?.id ? (
                  <GuestAwareProfileLink
                    userId={c.author.id}
                    className="shrink-0 rounded-full outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    aria-label={`View ${name} profile`}
                    onClick={() => onClose()}
                  >
                    <Avatar className="h-9 w-9 max-md:h-9 max-md:w-9 md:h-8 md:w-8">
                      <AvatarImage src={c.author?.photo_url ?? undefined} />
                      <AvatarFallback className="text-xs font-bold">
                        {name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </GuestAwareProfileLink>
                ) : (
                  <Avatar className="h-9 w-9 shrink-0 opacity-60 max-md:h-9 max-md:w-9 md:h-8 md:w-8">
                    <AvatarImage src={c.author?.photo_url ?? undefined} />
                    <AvatarFallback className="text-xs font-bold">
                      {name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    {c.author?.id ? (
                      <GuestAwareProfileLink
                        userId={c.author.id}
                        className="text-sm font-extrabold text-foreground hover:underline underline-offset-2 max-md:text-[14px]"
                        aria-label={`View ${name} profile`}
                        onClick={() => onClose()}
                      >
                        {name}
                      </GuestAwareProfileLink>
                    ) : (
                      <span className="text-sm font-extrabold text-foreground max-md:text-[14px]">
                        {name}
                      </span>
                    )}
                    <time className="text-xs font-medium text-muted-foreground max-md:text-[12px]">
                      {formatDistanceToNow(new Date(c.created_at), {
                        addSuffix: true,
                        locale: dateLocale,
                      })}
                    </time>
                  </div>
                  <TranslatableCommentBody
                    contentKind="profile_post_comment"
                    contentId={c.id}
                    body={c.body}
                    className="mt-1"
                    renderBody={(text) => (
                      <p
                        {...bidirectionalTextProps(
                          text,
                          "mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-[21px] font-medium text-foreground/90 max-md:text-[15px] md:text-sm md:leading-relaxed",
                        )}
                      >
                        {text}
                      </p>
                    )}
                  />
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );

  const commentsComposer = (
    <div
      className={cn(
        "shrink-0 px-3 py-2.5",
        globalFeedMobileCommentsComposerWrapClass,
        mobileSheetSafePaddingBottom,
      )}
    >
      <ReelsStyleCommentComposer
        draft={draft}
        onDraftChange={setDraft}
        onSubmit={() => void submitComment()}
        submitting={submitting}
        placeholder={t("feed.writeComment")}
        signedIn={Boolean(user)}
        onSignIn={() => openGuestAuthPrompt({ variant: "engage" })}
        variant="feed"
      />
    </div>
  );

  if (isMobile) {
    const sheet = (
      <div className={cn("fixed inset-0 z-[140] md:hidden", overlayClassName)}>
        <button
          type="button"
          aria-label="Close comments"
          className={cn(
            "absolute inset-0 bg-black/70 backdrop-blur-sm",
            "transition-opacity ease-out",
            presented ? "opacity-100 duration-300" : "opacity-0 duration-[420ms]",
          )}
          onClick={dismiss}
        />
        {postPreview ? (
          <div
            className="pointer-events-none absolute inset-x-1.5 z-[1] flex items-end justify-center"
            style={{
              top: "max(0.5rem, env(safe-area-inset-top))",
              bottom: `calc(${MOBILE_COMMENTS_SHEET_MAX_HEIGHT} + 0.625rem)`,
            }}
          >
            <div
              className={cn(
                "h-full w-full origin-bottom will-change-transform",
                "transition-[transform,opacity] ease-[cubic-bezier(0.32,0.72,0,1)]",
                presented
                  ? "translate-y-0 scale-100 opacity-100 duration-[420ms]"
                  : "translate-y-10 scale-[0.82] opacity-0 duration-[380ms]",
              )}
            >
              <CommentsMobilePostPreview preview={postPreview} />
            </div>
          </div>
        ) : null}
        <MobileSnapBottomSheet
          expanded={sheetExpanded}
          onExpandedChange={setSheetExpanded}
          onDismiss={dismiss}
          hidePeek
          hideBackdrop
          hideBorder
          presented={presented}
          titleId="comments-sheet-title"
          className="z-[2]"
          maxHeight={
            sheetExpanded
              ? MOBILE_COMMENTS_SHEET_EXPANDED_HEIGHT
              : MOBILE_COMMENTS_SHEET_MAX_HEIGHT
          }
          ariaLabel="Drag down to close comments"
        >
          <div
            className={cn(
              "flex h-full min-h-0 flex-col bg-background text-foreground",
              globalFeedMobileCommentsSheetClass,
            )}
          >
            <div className="pt-2">
              {commentsHeader}
            </div>
            {commentsComposer}
            {commentsBody}
          </div>
        </MobileSnapBottomSheet>
      </div>
    );
    return createPortal(sheet, document.body);
  }

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className={cn(
          "flex max-h-[min(90vh,580px)] flex-col gap-0 overflow-hidden border-0 p-0",
          "md:max-w-md md:rounded-2xl",
        )}
      >
        {commentsComposer}
        <DialogHeader className="shrink-0 px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <MessageCircle className="h-5 w-5 text-orange-500" strokeWidth={2} />
            {t("common.comments")}
          </DialogTitle>
        </DialogHeader>

        {commentsBody}
      </DialogContent>
    </Dialog>
  );
}

function CommentsSidePanel({
  postId,
  authorName,
  initialCount,
  wideLayout = false,
  className,
}: {
  postId: string;
  authorName?: string;
  initialCount?: number | null;
  wideLayout?: boolean;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { addToast } = useToast();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [count, setCount] = useState<number | null>(
    typeof initialCount === "number" ? initialCount : null,
  );
  const [visibleCount, setVisibleCount] = useState(2);
  const dateLocale = dateFnsLocaleFor(i18n.language);

  useEffect(() => {
    setVisibleCount(2);
  }, [postId]);

  const fetchCount = useCallback(async () => {
    try {
      const { count: n, error } = await supabase
        .from("profile_post_comments")
        .select("*", { count: "exact", head: true })
        .eq("post_id", postId);
      if (error) throw error;
      setCount(n ?? 0);
    } catch {
      setCount(null);
    }
  }, [postId]);

  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      const { data: rows, error } = await supabase
        .from("profile_post_comments")
        .select("id, body, created_at, author_id")
        .eq("post_id", postId)
        .order("created_at", { ascending: true })
        .limit(250);
      if (error) throw error;

      const list = (rows ?? []) as Omit<PostComment, "author">[];
      if (list.length === 0) {
        setComments([]);
        return;
      }

      const ids = [...new Set(list.map((r) => r.author_id))];
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, is_verified")
        .in("id", ids);
      const map = new Map(
        (profs ?? []).map((p) => [p.id as string, p as ProfileSnippet]),
      );
      setComments(list.map((r) => ({ ...r, author: map.get(r.author_id) })));
    } catch (e) {
      console.error("[ProfilePostsFeed] comments panel fetch", e);
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    void fetchCount();
    void fetchComments();
  }, [fetchCount, fetchComments]);

  async function submitComment() {
    const body = draft.trim();
    if (!body) return;
    if (!user?.id || !profile?.id) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("profile_post_comments").insert({
        post_id: postId,
        author_id: user.id,
        body,
      });
      if (error) throw error;
      setDraft("");
      void fetchCount();
      void fetchComments();
    } catch {
      addToast({ title: "Could not post comment", variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <aside
      className={cn(
        "hidden md:flex flex-col shrink-0",
        wideLayout
          ? "min-w-[320px] flex-1 max-w-[640px]"
          : "w-[380px] lg:w-[460px] xl:w-[520px] 2xl:w-[600px]",
        className,
      )}
    >
      <div className="px-1 pb-4">
        {user ? (
          <div className="flex items-end gap-2.5">
            <textarea
              rows={1}
              placeholder={t("feed.writeComment")}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.currentTarget.style.height = "auto";
                e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 200)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void submitComment();
                }
              }}
              maxLength={4000}
              style={!draft ? { height: "auto" } : undefined}
              {...bidirectionalInputProps(
                draft,
                "min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-border/60 bg-muted/30 px-5 py-3 text-[15px] leading-snug outline-none focus-visible:ring-0 disabled:opacity-60 [scrollbar-width:thin]",
              )}
              disabled={submitting}
              aria-label={t("feed.writeComment")}
            />
            <Button
              type="button"
              size="icon"
              className="h-12 w-12 shrink-0 rounded-full bg-orange-600 hover:bg-orange-700 text-white"
              disabled={submitting || !draft.trim()}
              onClick={() => void submitComment()}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4 translate-x-[1px]" />
              )}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 px-3 py-1">
            <p className="max-w-sm text-center text-sm text-muted-foreground">
              Join the community to comment and connect with others.
            </p>
            <Button
              type="button"
              className="h-9 rounded-full bg-black px-5 text-sm font-semibold text-white hover:bg-black/90 focus-visible:ring-white/30"
              onClick={() => openGuestAuthPrompt({ variant: "engage" })}
            >
              Sign in / Register
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="truncate text-base font-black text-foreground">
              {count == null
                ? t("common.comments")
                : t("feed.commentsCount", { count })}
            </div>
          </div>
          <div className="mt-0.5 text-xs font-semibold text-muted-foreground">
            {authorName ? t("feed.onAuthorsPost", { name: authorName }) : " "}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={() => {
            void fetchCount();
            void fetchComments();
          }}
        >
          {t("feed.refresh")}
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="px-1 pb-5">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : comments.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t("feed.noCommentsYet")}
            </p>
          ) : (
            <>
              <div className="divide-y divide-border/60">
                {comments.slice(0, visibleCount).map((c) => {
                  const name = c.author?.full_name?.trim() || "Member";
                  return (
                    <div key={c.id} className="flex gap-3 py-4">
                      {c.author?.id ? (
                        <GuestAwareProfileLink
                          userId={c.author.id}
                          className="shrink-0 rounded-full outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                          aria-label={`View ${name} profile`}
                        >
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={c.author?.photo_url ?? undefined} />
                            <AvatarFallback className="text-xs font-bold">
                              {name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        </GuestAwareProfileLink>
                      ) : (
                        <Avatar className="h-8 w-8 shrink-0 opacity-60">
                          <AvatarImage src={c.author?.photo_url ?? undefined} />
                          <AvatarFallback className="text-xs font-bold">
                            {name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          {c.author?.id ? (
                            <GuestAwareProfileLink
                              userId={c.author.id}
                              className="truncate text-[13px] font-bold text-foreground hover:underline underline-offset-2"
                              aria-label={`View ${name} profile`}
                            >
                              {name}
                            </GuestAwareProfileLink>
                          ) : (
                            <span className="truncate text-[13px] font-bold text-foreground">
                              {name}
                            </span>
                          )}
                          <time className="shrink-0 text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(c.created_at), {
                              addSuffix: true,
                              locale: dateLocale,
                            })}
                          </time>
                        </div>
                        <TranslatableCommentBody
                          contentKind="profile_post_comment"
                          contentId={c.id}
                          body={c.body}
                          className="mt-1"
                          renderBody={(text) => (
                            <p
                              {...bidirectionalTextProps(
                                text,
                                "mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90",
                              )}
                            >
                              {text}
                            </p>
                          )}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              {comments.length > 2 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {comments.length > visibleCount ? (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 10)}
                      className="inline-flex h-9 items-center justify-center rounded-full border border-zinc-200/90 bg-white px-4 text-xs font-bold text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      {t("feed.showMoreComments", {
                        count: Math.min(10, comments.length - visibleCount),
                        defaultValue: `More (${Math.min(10, comments.length - visibleCount)})`,
                      })}
                    </button>
                  ) : null}
                  {visibleCount > 2 ? (
                    <button
                      type="button"
                      onClick={() => setVisibleCount(2)}
                      className="inline-flex h-9 items-center justify-center rounded-full border border-zinc-200/90 bg-transparent px-4 text-xs font-bold text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      {t("feed.showLessComments", { defaultValue: "Collapse" })}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}

// ─── Compose Modal ────────────────────────────────────────────────────────────

const POST_TYPE_METADATA: Record<string, {
  title: string;
  desc: string;
  icon: React.ComponentType<any>;
  themeColor: string;
  iconBg: string;
  iconColor: string;
  activeBorder: string;
  activeBg: string;
  textClass: string;
}> = {
  request_help: {
    title: "Request Help",
    desc: "I need help with something",
    icon: LifeBuoy,
    ...requestPostThemeMeta,
  },
  offer_service: {
    title: "Offer Service",
    desc: "I want to offer my services",
    icon: Briefcase,
    themeColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10 dark:bg-emerald-500/20",
    iconColor: "text-emerald-500 dark:text-emerald-400",
    activeBorder: "border-emerald-500 dark:border-emerald-500/80 ring-emerald-500/15",
    activeBg: "bg-emerald-50/20 dark:bg-emerald-950/10",
    textClass: "text-emerald-600 dark:text-emerald-400",
  },
  community: {
    title: "Community Post",
    desc: "Share something with the community",
    icon: Users,
    themeColor: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-500/10 dark:bg-blue-500/20",
    iconColor: "text-blue-500 dark:text-blue-400",
    activeBorder: "border-blue-500 dark:border-blue-500/80 ring-blue-500/15",
    activeBg: "bg-blue-50/20 dark:bg-blue-950/10",
    textClass: "text-blue-600 dark:text-blue-400",
  },
  event: {
    title: "Event",
    desc: "Create or share an event",
    icon: CalendarDays,
    themeColor: "text-violet-600 dark:text-violet-400",
    iconBg: "bg-violet-500/10 dark:bg-violet-500/20",
    iconColor: "text-violet-500 dark:text-violet-400",
    activeBorder: "border-violet-500 dark:border-violet-500/80 ring-violet-500/15",
    activeBg: "bg-violet-50/20 dark:bg-violet-950/10",
    textClass: "text-violet-600 dark:text-violet-400",
  },
};

function formatEventPostDateTime(date: Date, time: string): string {
  const [hours, minutes] = time.split(":").map((part) => parseInt(part, 10));
  const dt = new Date(date);
  dt.setHours(Number.isFinite(hours) ? hours : 0, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  return format(dt, "EEEE, MMMM d 'at' h:mm a");
}

function ProfilePostListingStatusIcon({
  status,
  className,
}: {
  status: ProfilePostListingStatus;
  className?: string;
}) {
  switch (status) {
    case "helper_found":
      return <UserCheck className={className} aria-hidden />;
    case "already_helping":
      return <HeartHandshake className={className} aria-hidden />;
    case "expired":
      return <CalendarX className={className} aria-hidden />;
  }
}

function ProfilePostListingStatusBadge({
  status,
  size = "default",
  className,
}: {
  status: ProfilePostListingStatus;
  size?: "default" | "compact";
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-black uppercase tracking-wide",
        size === "compact"
          ? "rounded-md px-2.5 py-1 text-[11px] max-md:px-2 max-md:py-0.5 max-md:text-[10px] max-md:tracking-normal"
          : "rounded-lg px-3 py-1.5 text-[12px]",
        profilePostListingStatusBadgeClass(status),
        className,
      )}
    >
      <ProfilePostListingStatusIcon
        status={status}
        className="h-3.5 w-3.5 shrink-0 text-white/90"
      />
      {profilePostListingStatusLabel(t, status)}
    </span>
  );
}

function PostTypeCategorySubtitle({
  postTypeId,
  typeName,
  categoryLabel,
  whenExpired = false,
  expiredOnLabel,
  variant = "default",
  className,
}: {
  postTypeId: string | null;
  typeName?: string;
  categoryLabel?: string | null;
  whenExpired?: boolean;
  expiredOnLabel?: string | null;
  variant?: "default" | "overlay";
  className?: string;
}) {
  const { t } = useTranslation();
  if (!shouldShowPostTypeCategorySubtitle(postTypeId, categoryLabel)) {
    return null;
  }

  const useGlassBadge = variant === "overlay";

  return (
    <span
      className={cn(
        useGlassBadge
          ? "inline-flex max-w-full truncate rounded-lg border border-white/80 bg-transparent px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide leading-tight text-white"
          : globalFeedPostTypeOutlineBadgeClass(postTypeId),
        className,
      )}
    >
      {whenExpired && postTypeId === "request_help" ? (
        <>
          <span
            className={cn(
              "normal-case tracking-normal",
              variant === "overlay"
                ? "text-white/65"
                : "text-muted-foreground",
            )}
          >
            {expiredOnLabel || t("feed.whenExpired")}
          </span>
          <span aria-hidden> · </span>
        </>
      ) : null}
      {feedPostTypeCategorySubtitleText(
        t,
        postTypeId!,
        typeName,
        categoryLabel,
      )}
    </span>
  );
}

export function ComposeModal({
  open,
  onClose,
  onPosted,
  authorProfile,
  initialPostTypeId = null,
  initialServiceCategory = null,
}: {
  open: boolean;
  onClose: () => void;
  onPosted: (postId?: string, postTypeId?: string) => void;
  authorProfile: ProfileSnippet;
  initialPostTypeId?: string | null;
  initialServiceCategory?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [caption, setCaption] = useState("");
  const [composeMedia, setComposeMedia] = useState<ComposeMediaDraft[]>([]);
  const [tagQuery, setTagQuery] = useState("");
  const [tagResults, setTagResults] = useState<ProfileSnippet[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<ProfileSnippet[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const autoSubmittedOfferRef = useRef(false);
  const hydratedOfferDraftRef = useRef(false);
  const [submitPhase, setSubmitPhase] = useState<"idle" | "uploading" | "posting">("idle");
  const [postTypes, setPostTypes] = useState<{ id: string; name: string; emoji: string; color: string }[]>([]);
  const [selectedPostTypeId, setSelectedPostTypeId] = useState<string | null>(null);

  useEffect(() => {
    if (registerModalOpen && user?.id && profile?.id) {
      if (autoSubmittedOfferRef.current) return;
      autoSubmittedOfferRef.current = true;
      setRegisterModalOpen(false);
      consumePendingGuestPostResume();
      void handleSubmit();
    }
  }, [registerModalOpen, user?.id, profile?.id]);

  useEffect(() => {
    if (
      autoSubmittedOfferRef.current ||
      registerModalOpen ||
      !open ||
      selectedPostTypeId !== "offer_service" ||
      !user?.id ||
      !profile?.id
    ) {
      return;
    }
    const saved = readGuestOfferComposeDraft();
    if (saved?.step === "review") {
      autoSubmittedOfferRef.current = true;
      consumePendingGuestPostResume();
      void handleSubmit();
    }
  }, [open, registerModalOpen, selectedPostTypeId, user?.id, profile?.id]);

  // Post Details / Metadata States
  const [requestHelpCategory, setRequestHelpCategory] = useState("");
  const [postLocation, setPostLocation] = useState<{
    address: string;
    lat?: number;
    lng?: number;
  }>({ address: "" });
  const [pickupFrom, setPickupFrom] = useState<{
    address: string;
    lat?: number;
    lng?: number;
  }>({ address: "" });
  const [pickupTo, setPickupTo] = useState<{
    address: string;
    lat?: number;
    lng?: number;
  }>({ address: "" });
  const [timeframe, setTimeframe] = useState<RequestHelpTimeframe>("today");
  const [customWhenDate, setCustomWhenDate] = useState<Date | null>(null);
  const [customWhenTime, setCustomWhenTime] = useState("");
  const [customWhenDatePickerOpen, setCustomWhenDatePickerOpen] = useState(false);
  const [budgetAmount, setBudgetAmount] = useState("");
  const [budgetRateType, setBudgetRateType] = useState<"per_hour" | "fixed">("per_hour");

  const [offerServiceCategory, setOfferServiceCategory] = useState("");
  const [offerCategoryPanelOpen, setOfferCategoryPanelOpen] = useState(false);
  const [offerRate, setOfferRate] = useState("");
  const [offerRateType, setOfferRateType] = useState<OfferRateType>("per_hour");
  const [offerSuggestionSlugs, setOfferSuggestionSlugs] = useState<string[]>([]);
  const [offerFollowUp, setOfferFollowUp] = useState<FollowUpAnswers>({});
  const [offerAvailability, setOfferAvailability] = useState<OfferAvailability>(
    EMPTY_OFFER_AVAILABILITY,
  );

  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState<Date | null>(null);
  const [eventTime, setEventTime] = useState("");
  const [eventDatePickerOpen, setEventDatePickerOpen] = useState(false);
  const [eventLocation, setEventLocation] = useState<{
    address: string;
    lat?: number;
    lng?: number;
  }>({ address: "" });
  const [eventHelpersNeeded, setEventHelpersNeeded] = useState("");

  const [communityTitle, setCommunityTitle] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [customCategoryText, setCustomCategoryText] = useState("");
  const offerCategoryPanel = (
    <OfferCategorySidePanel
      open={offerCategoryPanelOpen}
      onClose={() => setOfferCategoryPanelOpen(false)}
      selectedMain={offerServiceCategory}
      selectedCustom={customCategory}
      onSelect={({ offerServiceCategory: next, customCategory: nextCustom }) => {
        setOfferServiceCategory(next);
        setCustomCategory(nextCustom);
        if (nextCustom !== OTHER_CATEGORY_CUSTOM_VALUE) setCustomCategoryText("");
        setOfferSuggestionSlugs([]);
        setOfferFollowUp({});
        setOfferAvailability(EMPTY_OFFER_AVAILABILITY);
        setOfferRateType(
          defaultOfferRateType(
            next,
            nextCustom !== OTHER_CATEGORY_CUSTOM_VALUE ? nextCustom : null,
          ),
        );
      }}
    />
  );
  const captionRef = useRef<HTMLTextAreaElement | null>(null);
  const [aiWriterOpen, setAiWriterOpen] = useState(false);
  const aiPostType: AiPostType | null =
    selectedPostTypeId === "community" || selectedPostTypeId === "event"
      ? selectedPostTypeId
      : selectedPostTypeId === "request_help"
        ? "request"
        : selectedPostTypeId === "offer_service"
          ? "offer"
          : null;

  useLayoutEffect(() => {
    const el = captionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [caption, selectedPostTypeId, open]);
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const isMobileViewport = useIsMobileViewport();
  useCommunityFeedOverlayLock(open && isMobileViewport);

  useEffect(() => {
    if (open) setSheetExpanded(true);
  }, [open]);

  useGooglePlacesPacModalSupport(open);

  const captionPlaceholder =
    selectedPostTypeId === "request_help"
      ? t("composePost.captionPlaceholder.request_help")
      : selectedPostTypeId === "offer_service"
        ? t("composePost.captionPlaceholder.offer_service")
        : selectedPostTypeId === "event"
          ? t("composePost.captionPlaceholder.event")
          : t("composePost.captionPlaceholder.community");
  const composeTypeId = selectedPostTypeId ?? initialPostTypeId;
  const composeTitle =
    composeTypeId === "offer_service"
      ? t("nav.startOffer", { defaultValue: "Start an offer" })
      : composeTypeId === "request_help"
        ? t("composePost.postTypes.request_help.title")
        : t("composePost.createPost");

  useEffect(() => {
    async function loadPostTypes() {
      const { data } = await supabase
        .from("post_types")
        .select("id, name, emoji, color")
        .order("created_at", { ascending: true });
      if (data) setPostTypes(data);
    }
    if (!open) {
      hydratedOfferDraftRef.current = false;
      autoSubmittedOfferRef.current = false;
      return;
    }
    if (open) {
      void loadPostTypes();
      if (initialPostTypeId === "request_help") {
        onClose();
        navigate("/client/create?postType=request_help");
        return;
      }
      if (initialPostTypeId) {
        setSelectedPostTypeId(initialPostTypeId);
      }
      if (initialPostTypeId === "offer_service") {
        const savedOffer = readGuestOfferComposeDraft();
        if (savedOffer) {
          setCaption(savedOffer.caption || "");
          setOfferServiceCategory(savedOffer.offerServiceCategory || "");
          setCustomCategory(savedOffer.offerCustomCategory || "");
          setCustomCategoryText(savedOffer.offerSubcategories?.[0] || "");
          setOfferSuggestionSlugs(savedOffer.offerSuggestionSlugs || []);
          setOfferFollowUp(savedOffer.offerFollowUp || {});
          setOfferRate(savedOffer.offerRate || "");
          setOfferRateType(savedOffer.offerRateType || "per_hour");
          if (savedOffer.offerAvailability?.when) {
            setOfferAvailability({ when: savedOffer.offerAvailability.when });
          }
          if (savedOffer.postLocation) {
            setPostLocation({
              address: savedOffer.postLocation.address || "",
              lat: savedOffer.postLocation.lat ?? undefined,
              lng: savedOffer.postLocation.lng ?? undefined,
            });
          }
          hydratedOfferDraftRef.current = true;
          return;
        }
      }
      hydratedOfferDraftRef.current = true;
      if (initialServiceCategory) {
        const otherSub = OTHER_HELP_SUBCATEGORIES.some((item) => item.id === initialServiceCategory)
          ? initialServiceCategory
          : null;
        if (initialPostTypeId === "offer_service") {
          if (otherSub) {
            setOfferServiceCategory("other_help");
            setCustomCategory(otherSub);
          } else {
            setOfferServiceCategory(initialServiceCategory);
          }
        } else if (initialPostTypeId === "request_help") {
          if (otherSub) {
            setRequestHelpCategory("other_help");
            setCustomCategory(otherSub);
          } else {
            setRequestHelpCategory(initialServiceCategory);
          }
        }
      }
    }
  }, [open, initialPostTypeId, initialServiceCategory, navigate, onClose]);

  const mediaInputRef = useRef<HTMLInputElement>(null);
  const [mediaDragOver, setMediaDragOver] = useState(false);
  const tagTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tagBoxRef = useRef<HTMLDivElement>(null);

  function reset() {
    setCaption("");
    setComposeMedia((prev) => {
      revokeComposeMediaUrls(prev);
      return [];
    });
    setTagQuery("");
    setTagResults([]);
    setTaggedUsers([]);
    setSelectedPostTypeId(null);
    setRequestHelpCategory("");
    setPostLocation({ address: "" });
    setPickupFrom({ address: "" });
    setPickupTo({ address: "" });
    setTimeframe("today");
    setCustomWhenDate(null);
    setCustomWhenTime("");
    setCustomWhenDatePickerOpen(false);
    setBudgetAmount("");
    setBudgetRateType("per_hour");
    setOfferServiceCategory("");
    setOfferCategoryPanelOpen(false);
    setOfferRate("");
    setOfferRateType("per_hour");
    setOfferSuggestionSlugs([]);
    setOfferFollowUp({});
    setOfferAvailability(EMPTY_OFFER_AVAILABILITY);
    setEventName("");
    setEventDate(null);
    setEventTime("");
    setEventDatePickerOpen(false);
    setEventLocation({ address: "" });
    setEventHelpersNeeded("");
    setCommunityTitle("");
    setCustomCategory("");
    setCustomCategoryText("");
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handlePhotoVideoPick(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setComposeMedia((prev) => {
      const room = MAX_PROFILE_POST_MEDIA - prev.length;
      if (room <= 0) return prev;
      const next = list.slice(0, room).map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        kind: (file.type.startsWith("video/") ? "video" : "image") as "image" | "video",
      }));
      return [...prev, ...next];
    });
  }

  function removeComposeMedia(id: string) {
    setComposeMedia((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }



  useEffect(() => {
    if (!tagQuery.trim()) { setTagResults([]); return; }
    if (tagTimeoutRef.current) clearTimeout(tagTimeoutRef.current);
    tagTimeoutRef.current = setTimeout(async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, is_verified")
        .ilike("full_name", `%${tagQuery.trim()}%`)
        .neq("id", user?.id ?? "")
        .limit(8);
      setTagResults((data ?? []) as ProfileSnippet[]);
    }, 280);
  }, [tagQuery, user?.id]);

  // Close the tag dropdown on outside click / escape / focus change.
  useEffect(() => {
    if (tagResults.length === 0) return;

    const onDocPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const box = tagBoxRef.current;
      if (!box) return;
      if (box.contains(target)) return;
      setTagResults([]);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTagResults([]);
    };

    const capture = true;
    document.addEventListener("mousedown", onDocPointerDown, capture);
    document.addEventListener("touchstart", onDocPointerDown, capture);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocPointerDown, capture);
      document.removeEventListener("touchstart", onDocPointerDown, capture);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [tagResults.length]);

  useEffect(() => {
    if (!open || selectedPostTypeId !== "offer_service" || !hydratedOfferDraftRef.current) return;
    writeGuestOfferComposeDraft({
      selectedPostTypeId: "offer_service",
      caption,
      offerServiceCategory,
      offerCustomCategory: customCategory,
      offerSubcategories: customCategoryText ? [customCategoryText] : [],
      offerSuggestionSlugs,
      offerFollowUp,
      offerRate,
      offerRateType,
      offerAvailability,
      postLocation: postLocation.address
        ? {
            address: postLocation.address,
            lat: postLocation.lat ?? null,
            lng: postLocation.lng ?? null,
          }
        : null,
    });
  }, [
    open,
    selectedPostTypeId,
    caption,
    offerServiceCategory,
    customCategory,
    customCategoryText,
    offerSuggestionSlugs,
    offerFollowUp,
    offerRate,
    offerRateType,
    offerAvailability,
    postLocation,
  ]);

  async function handleSubmit() {
    if (!selectedPostTypeId) {
      addToast({ title: t("composePost.validation.choosePostType"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId === "request_help" && !requestHelpCategory) {
      addToast({ title: t("composePost.validation.chooseHelpCategory"), variant: "warning" });
      return;
    }
    const requestIsPickup = requestHelpCategory === "pickup_delivery";
    const offerIsPickup = offerServiceCategory === "pickup_delivery";
    if (
      selectedPostTypeId === "request_help" &&
      requestIsPickup &&
      (pickupFrom.lat == null ||
        pickupFrom.lng == null ||
        !pickupFrom.address.trim() ||
        pickupTo.lat == null ||
        pickupTo.lng == null ||
        !pickupTo.address.trim())
    ) {
      addToast({
        title: t("composePost.validation.pickLocation"),
        description: t("composePost.validation.pickLocationDesc"),
        variant: "warning",
      });
      return;
    }
    if (
      selectedPostTypeId === "request_help" &&
      !requestIsPickup &&
      (postLocation.lat == null || postLocation.lng == null || !postLocation.address.trim())
    ) {
      addToast({
        title: t("composePost.validation.pickLocation"),
        description: t("composePost.validation.pickLocationDesc"),
        variant: "warning",
      });
      return;
    }
    if (selectedPostTypeId === "request_help" && timeframe === "custom") {
      if (!customWhenDate || !customWhenTime) {
        addToast({ title: t("composePost.validation.pickCustomDateTime"), variant: "warning" });
        return;
      }
    }
    if (selectedPostTypeId === "offer_service" && !offerServiceCategory) {
      addToast({ title: t("composePost.validation.chooseServiceCategory"), variant: "warning" });
      return;
    }
    if (
      selectedPostTypeId === "offer_service" &&
      !offerIsPickup &&
      (postLocation.lat == null || postLocation.lng == null || !postLocation.address.trim())
    ) {
      addToast({
        title: t("composePost.validation.pickLocation"),
        description: t("composePost.validation.pickLocationDesc"),
        variant: "warning",
      });
      return;
    }
    const usesOtherHelpCategory =
      (selectedPostTypeId === "request_help" && requestHelpCategory === "other_help") ||
      (selectedPostTypeId === "offer_service" && offerServiceCategory === "other_help");
    const trimmedCustomCategory =
      customCategory === OTHER_CATEGORY_CUSTOM_VALUE
        ? customCategoryText.trim()
        : customCategory.trim();
    if (usesOtherHelpCategory && !trimmedCustomCategory) {
      addToast({ title: t("composePost.validation.chooseCategory"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId === "event" && !eventName.trim()) {
      addToast({ title: t("composePost.validation.enterEventName"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId === "event" && !eventDate) {
      addToast({ title: t("composePost.validation.pickEventDate"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId === "event" && !eventTime) {
      addToast({ title: t("composePost.validation.pickEventTime"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId === "event" && eventHelpersNeeded.trim()) {
      const needed = parseInt(eventHelpersNeeded, 10);
      if (!Number.isFinite(needed) || needed < 1) {
        addToast({
          title: t("composePost.validation.helpersMin"),
          variant: "warning",
        });
        return;
      }
    }
    if (
      selectedPostTypeId === "event" &&
      (eventLocation.lat == null || eventLocation.lng == null || !eventLocation.address.trim())
    ) {
      addToast({
        title: t("composePost.validation.pickLocation"),
        description: t("composePost.validation.pickLocationDesc"),
        variant: "warning",
      });
      return;
    }
    if (selectedPostTypeId === "community" && !communityTitle.trim()) {
      addToast({ title: t("composePost.validation.enterTitle"), variant: "warning" });
      return;
    }
    if (selectedPostTypeId !== "offer_service" && !caption.trim() && composeMedia.length === 0) {
      addToast({ title: t("composePost.validation.addCaptionOrMedia"), variant: "warning" });
      return;
    }
    if (!user?.id || !profile?.id) {
      if (selectedPostTypeId === "offer_service") {
        writeGuestOfferComposeDraft({
          selectedPostTypeId: "offer_service",
          step: "review",
          caption,
          offerServiceCategory,
          offerCustomCategory: customCategory,
          offerSubcategories: customCategoryText ? [customCategoryText] : [],
          offerSuggestionSlugs,
          offerFollowUp,
          offerRate,
          offerRateType,
          offerAvailability,
          postLocation: postLocation.address
            ? {
                address: postLocation.address,
                lat: postLocation.lat ?? null,
                lng: postLocation.lng ?? null,
              }
            : null,
        });
        writePendingGuestPostResume(
          "offer",
          `${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service&resume=1`,
        );
        setRegisterModalOpen(true);
      } else {
        setRegisterModalOpen(true);
      }
      return;
    }
    setSubmitting(true);
    setSubmitPhase(composeMedia.length > 0 ? "uploading" : "posting");
    try {
      const reviewTitle =
        selectedPostTypeId === "community"
          ? communityTitle
          : selectedPostTypeId === "event"
            ? eventName
            : trimmedCustomCategory ||
              (selectedPostTypeId === "request_help" ? requestHelpCategory : offerServiceCategory);
      const reviewText = [caption.trim(), trimmedCustomCategory].filter(Boolean).join("\n");

      const uploadedMedia: ProfilePostMediaItem[] = await Promise.all(
        composeMedia.map(async (item) => {
          const file =
            item.kind === "image" ? await compressImageFile(item.file) : item.file;
          const ext =
            file.name.split(".").pop()?.toLowerCase() ??
            (item.kind === "image" ? "jpg" : "mp4");
          const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from(PUBLIC_PROFILE_MEDIA_BUCKET)
            .upload(path, file, {
              upsert: false,
              contentType: file.type || undefined,
            });
          if (upErr) throw upErr;
          return { storage_path: path, media_type: item.kind } satisfies ProfilePostMediaItem;
        }),
      );
      setSubmitPhase("posting");

      const primaryMedia = uploadedMedia[0] ?? null;
      const savedCustomCategory = usesOtherHelpCategory ? trimmedCustomCategory : null;
      let metadata: Record<string, unknown> = {};
      if (uploadedMedia.length > 0) {
        metadata.media_items = uploadedMedia;
      }
      if (selectedPostTypeId === "request_help") {
        const pickupMeta = requestIsPickup
          ? {
              from_address: pickupFrom.address,
              from_lat: pickupFrom.lat,
              from_lng: pickupFrom.lng,
              to_address: pickupTo.address,
              to_lat: pickupTo.lat,
              to_lng: pickupTo.lng,
            }
          : {};
        metadata = {
          ...metadata,
          category: requestHelpCategory,
          ...(requestHelpCategory && requestHelpCategory !== "other_help"
            ? { original_service_type: requestHelpCategory }
            : {}),
          location: requestIsPickup ? pickupFrom.address : postLocation.address,
          location_lat: requestIsPickup ? pickupFrom.lat : postLocation.lat,
          location_lng: requestIsPickup ? pickupFrom.lng : postLocation.lng,
          timeframe: timeframe,
          ...(timeframe === "custom" && customWhenDate && customWhenTime
            ? {
                custom_when: formatEventPostDateTime(customWhenDate, customWhenTime),
                custom_when_date: format(customWhenDate, "yyyy-MM-dd"),
                custom_when_time: customWhenTime,
              }
            : {}),
          budget: budgetAmount ? Number(budgetAmount) : null,
          rate_type: budgetRateType,
          ...(savedCustomCategory ? { custom_category: savedCustomCategory } : {}),
          ...pickupMeta,
        };
      } else if (selectedPostTypeId === "offer_service") {
        const hasPickupFrom = Boolean(pickupFrom.address.trim() && pickupFrom.lat != null);
        const hasPickupTo = Boolean(pickupTo.address.trim() && pickupTo.lat != null);
        const pickupMeta = offerIsPickup
          ? {
              ...(hasPickupFrom
                ? {
                    from_address: pickupFrom.address,
                    from_lat: pickupFrom.lat,
                    from_lng: pickupFrom.lng,
                  }
                : {}),
              ...(hasPickupTo
                ? {
                    to_address: pickupTo.address,
                    to_lat: pickupTo.lat,
                    to_lng: pickupTo.lng,
                  }
                : {}),
            }
          : {};
        const offerLocation = offerIsPickup
          ? hasPickupFrom
            ? pickupFrom
            : hasPickupTo
              ? pickupTo
              : postLocation
          : postLocation;
        metadata = {
          ...metadata,
          service: offerServiceCategory,
          ...(offerServiceCategory && offerServiceCategory !== "other_help"
            ? { original_service_type: offerServiceCategory }
            : {}),
          location: offerLocation.address,
          location_lat: offerLocation.lat,
          location_lng: offerLocation.lng,
          rate: offerRate ? Number(offerRate) : null,
          rate_type: offerRateType,
          ...(offerSuggestionSlugs.length > 0
            ? { suggestion_slugs: offerSuggestionSlugs }
            : {}),
          ...(Object.keys(offerFollowUp).length > 0 ? { follow_up: offerFollowUp } : {}),
          ...(serializeOfferAvailability(offerAvailability)
            ? { availability: serializeOfferAvailability(offerAvailability) }
            : {}),
          ...(savedCustomCategory ? { custom_category: savedCustomCategory } : {}),
          ...pickupMeta,
        };
      } else if (selectedPostTypeId === "event") {
        const helpersNeeded = eventHelpersNeeded.trim()
          ? parseInt(eventHelpersNeeded, 10)
          : null;
        metadata = {
          ...metadata,
          event_name: eventName,
          date_time: formatEventPostDateTime(eventDate!, eventTime),
          event_date: format(eventDate!, "yyyy-MM-dd"),
          event_time: eventTime,
          location: eventLocation.address,
          location_lat: eventLocation.lat,
          location_lng: eventLocation.lng,
          ...(helpersNeeded != null && Number.isFinite(helpersNeeded) && helpersNeeded > 0
            ? { helpers_needed: helpersNeeded }
            : {}),
        };
      } else if (selectedPostTypeId === "community") {
        metadata = {
          ...metadata,
          title: communityTitle,
        };
      }

      let generatedCopy: GeneratedPostCopy | null = null;
      if (mapProfilePostTypeToCopyType(selectedPostTypeId)) {
        generatedCopy = generatePostText(
          buildPostTextInputFromProfile(selectedPostTypeId, metadata, caption),
        );
      }

      const isListingCompose =
        selectedPostTypeId === "request_help" ||
        selectedPostTypeId === "offer_service";
      const captionToSave =
        caption.trim() ||
        (isListingCompose
          ? null
          : generatedCopy?.short_text || generatedCopy?.feed_preview || null);
      let insertedProfilePostId: string | null = null;

      const originalLanguage = originalLanguageForUserText(
        captionToSave,
        i18n.language,
      );

      if (selectedPostTypeId === "request_help") {
        const { data: insertedPost, error: insertErr } = await supabase
          .from("profile_posts")
          .insert({
            author_id: user.id,
            caption: captionToSave,
            media_type: primaryMedia?.media_type ?? null,
            storage_path: primaryMedia?.storage_path ?? null,
            tagged_user_ids: taggedUsers.map((u) => u.id),
            post_type_id: selectedPostTypeId,
            post_metadata: metadata,
            custom_category: null,
            ai_generated_copy: generatedCopy,
            original_language: originalLanguage,
          })
          .select("id")
          .single();
        if (insertErr) throw insertErr;
        if (!insertedPost?.id) throw new Error("Could not create post");
        insertedProfilePostId = insertedPost.id;

        try {
          const { jobId } = await createJobRequestFromRequestHelpCompose({
            category: requestHelpCategory,
            customCategory: savedCustomCategory,
            locationAddress: requestIsPickup ? pickupFrom.address : postLocation.address,
            locationLat: postLocation.lat,
            locationLng: postLocation.lng,
            timeframe,
            customWhenDate,
            customWhenTime,
            budgetAmount,
            budgetRateType,
            caption: captionToSave,
            profilePostId: insertedPost.id,
            mediaItems: uploadedMedia,
            pickup: requestIsPickup
              ? {
                  from_address: pickupFrom.address,
                  from_lat: pickupFrom.lat,
                  from_lng: pickupFrom.lng,
                  to_address: pickupTo.address,
                  to_lat: pickupTo.lat,
                  to_lng: pickupTo.lng,
                }
              : null,
          });

          const linkedMetadata = { ...metadata, job_request_id: jobId };
          const { error: linkErr } = await supabase
            .from("profile_posts")
            .update({ post_metadata: linkedMetadata })
            .eq("id", insertedPost.id);
          if (linkErr) throw linkErr;
        } catch (jobErr) {
          await supabase.from("profile_posts").delete().eq("id", insertedPost.id);
          throw jobErr;
        }
      } else {
        const { data: insertedPost, error } = await supabase
          .from("profile_posts")
          .insert({
            author_id: user.id,
            caption: captionToSave,
            media_type: primaryMedia?.media_type ?? null,
            storage_path: primaryMedia?.storage_path ?? null,
            tagged_user_ids: taggedUsers.map((u) => u.id),
            post_type_id: selectedPostTypeId,
            post_metadata: metadata,
            custom_category: null,
            ai_generated_copy: generatedCopy,
            original_language: originalLanguage,
          })
          .select("id")
          .single();
        if (error) throw error;
        insertedProfilePostId = insertedPost?.id ?? null;
      }

      if (insertedProfilePostId) {
        if (selectedPostTypeId === "offer_service") {
          enqueuePostEmbedding("profile_post", insertedProfilePostId);
        }
        const reviewImages = uploadedMedia
          .filter((item) => item.media_type === "image")
          .slice(0, 3)
          .map((item) => publicProfileMediaPublicUrl(item.storage_path));
        schedulePublishedPostReview(
          {
            postType: selectedPostTypeId,
            title: reviewTitle,
            text: reviewText,
            images: reviewImages,
            profilePostId: insertedProfilePostId,
          },
          (note) => {
            addToast({
              title: "Post was removed",
              description: note,
              variant: "warning",
            });
            onPosted(undefined);
          },
        );
      }

      const postedType = selectedPostTypeId;
      clearGuestOfferComposeDraft();
      reset();
      onPosted(insertedProfilePostId ?? undefined, postedType ?? undefined);
      onClose();
      addToast({
        title:
          postedType === "offer_service"
            ? t("composePost.toast.offerLive", { defaultValue: "Your offer is live" })
            : "Post shared!",
        variant: "success",
      });
    } catch (e) {
      console.error("[ComposeModal] submit", e);
      const message = e instanceof Error ? e.message : "Try again.";
      addToast({ title: "Could not post", description: message, variant: "error" });
    } finally {
      setSubmitting(false);
      setSubmitPhase("idle");
    }
  }

  const resolvedCustomCategory =
    customCategory === OTHER_CATEGORY_CUSTOM_VALUE
      ? customCategoryText.trim()
      : customCategory;

  const otherHelpCategoryField = (
    <div className="space-y-2.5">
      <div className="space-y-1.5">
        <label className="text-[13px] font-bold text-foreground">
          {t("otherHelpSubcategories.selectLabel")}
        </label>
        <div className="relative">
          <select
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 appearance-none font-medium text-foreground dark:bg-zinc-800/60"
            disabled={submitting}
          >
            <option value="" disabled className="text-muted-foreground">
              {t("otherHelpSubcategories.selectPlaceholder")}
            </option>
            {OTHER_HELP_SUBCATEGORIES.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label })}
              </option>
            ))}
            <option value={OTHER_CATEGORY_CUSTOM_VALUE}>
              {t("otherHelpSubcategories.customOption")}
            </option>
          </select>
        </div>
      </div>
      {customCategory === OTHER_CATEGORY_CUSTOM_VALUE ? (
        <div className="space-y-1.5">
          <label className="text-[13px] font-bold text-foreground">
            {t("otherHelpSubcategories.customLabel")}
          </label>
          <input
            type="text"
            value={customCategoryText}
            onChange={(e) =>
              setCustomCategoryText(
                e.target.value.slice(0, CUSTOM_POST_CATEGORY_MAX_LEN),
              )
            }
            maxLength={CUSTOM_POST_CATEGORY_MAX_LEN}
            placeholder={t("otherHelpSubcategories.customPlaceholder")}
            className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 font-medium text-foreground dark:bg-zinc-800/60"
            disabled={submitting}
          />
          <div className="text-right text-[10px] font-bold text-muted-foreground">
            {customCategoryText.length}/{CUSTOM_POST_CATEGORY_MAX_LEN}
          </div>
        </div>
      ) : null}
    </div>
  );

  const wideMediaDrop =
    selectedPostTypeId === "event" || selectedPostTypeId === "community";

  const acceptMediaDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (submitting) return;
    e.dataTransfer.dropEffect = "copy";
    setMediaDragOver(true);
  };

  const photoUploadSection = (
    <div className="space-y-2 pt-2">
      <div className="text-[13px] font-black text-muted-foreground uppercase tracking-wider">
        {t("composePost.addPhotos")}
      </div>
      {composeMedia.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          {composeMedia.map((item) => (
            <div
              key={item.id}
              className="relative h-20 w-20 overflow-hidden rounded-2xl border border-border/40 bg-black shadow-sm"
            >
              {item.kind === "image" ? (
                <img src={item.previewUrl} className="h-full w-full object-cover" alt="Preview" />
              ) : (
                <video src={item.previewUrl} className="h-full w-full object-cover" muted playsInline />
              )}
              <button
                type="button"
                onClick={() => removeComposeMedia(item.id)}
                className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black/90 shadow-md active:scale-[0.85] transition-transform"
                aria-label={t("composePost.removeMedia")}
              >
                <X className="h-3 w-3" strokeWidth={2.5} />
              </button>
            </div>
          ))}
          {!wideMediaDrop && composeMedia.length < MAX_PROFILE_POST_MEDIA ? (
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 text-zinc-400 transition-all hover:border-zinc-400 hover:bg-zinc-50 active:scale-95 dark:border-zinc-800 dark:text-zinc-600 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/30"
              disabled={submitting}
              aria-label={t("composePost.addPhotosVideos")}
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </button>
          ) : null}
        </div>
      ) : null}

      {wideMediaDrop && composeMedia.length < MAX_PROFILE_POST_MEDIA ? (
        <button
          type="button"
          onClick={() => mediaInputRef.current?.click()}
          onDragEnter={acceptMediaDrop}
          onDragOver={acceptMediaDrop}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return;
            setMediaDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMediaDragOver(false);
            if (submitting) return;
            if (e.dataTransfer.files?.length) handlePhotoVideoPick(e.dataTransfer.files);
          }}
          disabled={submitting}
          aria-label={t("composePost.addPhotosVideos")}
          className={cn(
            "flex min-h-[11.5rem] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 text-center transition-colors",
            mediaDragOver
              ? "border-orange-400 bg-orange-50 text-orange-600 dark:border-orange-400 dark:bg-orange-500/10 dark:text-orange-300"
              : "border-zinc-300 bg-white text-zinc-500 hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:bg-zinc-900/70",
          )}
        >
          <Plus className="h-8 w-8" strokeWidth={2.25} />
          <span className="text-[14px] font-semibold">{t("composePost.dropMedia")}</span>
        </button>
      ) : !wideMediaDrop && composeMedia.length === 0 ? (
        <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => mediaInputRef.current?.click()}
          className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 text-zinc-400 transition-all hover:border-zinc-400 hover:bg-zinc-50 active:scale-95 dark:border-zinc-800 dark:text-zinc-600 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/30"
          disabled={submitting}
          aria-label={t("composePost.addPhotosVideos")}
        >
          <Plus className="h-6 w-6" strokeWidth={2.5} />
        </button>
        {selectedPostTypeId === "offer_service" ? (
          <p className="max-w-[14rem] text-[12px] font-medium leading-snug text-emerald-700 dark:text-emerald-300">
            {t("composePost.offerService.photoNudge", {
              defaultValue: "A real photo helps people trust you",
            })}
          </p>
        ) : null}
        </div>
      ) : null}
    </div>
  );

  const livePreviewSection = (
    <div className="space-y-2.5 pt-4 border-t border-zinc-200/60 dark:border-zinc-800/60 sm:border-t-0 sm:pt-0">
      <div className="text-[13px] font-black text-muted-foreground uppercase tracking-wider">
        {t("composePost.postPreview")}
      </div>
      <div className="overflow-hidden rounded-2xl bg-white p-4 space-y-3 shadow-[0_8px_28px_-12px_rgba(15,23,42,0.18)] ring-1 ring-black/[0.04] dark:bg-zinc-900 dark:shadow-none dark:ring-white/[0.06]">
        <div className="flex items-start gap-3">
          <PostAuthorAvatar
            authorName={authorProfile.full_name ?? "?"}
            photoUrl={authorProfile.photo_url ?? undefined}
            liveUntil={authorProfile.live_until}
            variant="card"
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[19px] font-bold leading-tight text-foreground">
                {authorProfile.full_name ?? "You"}
              </span>
              {authorProfile.is_verified ? (
                <BadgeCheck className="h-5 w-5 shrink-0" fill="#0ea5e9" color="#ffffff" aria-label="Verified" />
              ) : null}
            </div>
            <p className="truncate text-[15px] font-medium leading-tight text-muted-foreground">
              {formatDistanceToNow(new Date(), {
                addSuffix: true,
                locale: dateFnsLocaleFor(i18n.language),
              })}
              {selectedPostTypeId === "event" && eventLocation.address ? (
                <>
                  <span aria-hidden> · </span>
                  {feedLocationDisplayLabel(t, eventLocation.address)}
                </>
              ) : null}
            </p>
          </div>
          {(() => {
            const pt = postTypes.find((p) => p.id === selectedPostTypeId);
            if (!pt) return null;
            return (
              <PostTypeCategorySubtitle
                postTypeId={pt.id}
                typeName={pt.name}
                className="ms-auto shrink-0"
              />
            );
          })()}
        </div>

        {composeMedia[0] ? (
          <div className="relative overflow-hidden rounded-xl border border-border/40 bg-black aspect-video max-h-48 shadow-sm flex items-center justify-center">
            {composeMedia[0].kind === "image" ? (
              <img src={composeMedia[0].previewUrl} className="h-full w-full object-cover" alt="Preview" />
            ) : (
              <video src={composeMedia[0].previewUrl} className="h-full w-full object-cover" muted playsInline />
            )}
            {selectedPostTypeId === "offer_service" && offerRate ? (
              <span className="absolute left-2 top-2 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white shadow-sm">
                ₪{offerRate}{" "}
                <span className="font-semibold opacity-90">
                  {feedRateTypeLabel(t, offerRateType)}
                </span>
              </span>
            ) : null}
            {composeMedia.length > 1 ? (
              <div className="absolute bottom-2 right-2 flex items-end">
                {composeMedia.slice(1, 4).map((item, i) => (
                  <div
                    key={item.id}
                    className={cn(
                      "relative h-9 w-9 overflow-hidden rounded-md border-2 border-white shadow-md",
                      i > 0 && "-ml-2",
                    )}
                    style={{ zIndex: 10 + i }}
                  >
                    {item.kind === "image" ? (
                      <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <video src={item.previewUrl} className="h-full w-full object-cover" muted playsInline />
                    )}
                    {i === 2 && composeMedia.length > 4 ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-[10px] font-black text-white">
                        +{composeMedia.length - 4}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {(() => {
          const offerChipTitle =
            selectedPostTypeId === "offer_service"
              ? requestHelpSuggestionTitle(
                  offerServiceCategory === "other_help"
                    ? resolvedCustomCategory
                    : offerServiceCategory,
                  {
                    suggestion_slugs: offerSuggestionSlugs,
                    follow_up: offerFollowUp,
                  },
                )
              : null;
          const previewTitle =
            selectedPostTypeId === "community"
              ? communityTitle.trim()
              : selectedPostTypeId === "event"
                ? eventName.trim()
                : selectedPostTypeId === "offer_service" && offerServiceCategory
                  ? localizedListingTitle(t, {
                      kind: "offer",
                      categoryLabel:
                        offerChipTitle ||
                        feedCategoryLabel(t, offerServiceCategory, resolvedCustomCategory),
                      location: listingCityPart(postLocation.address),
                    })
                  : "";
          if (!previewTitle && !caption.trim()) return null;
          return (
            <div>
              {previewTitle ? (
                <h3
                  {...bidirectionalTextProps(
                    previewTitle,
                    "text-[16px] font-bold leading-snug text-foreground",
                  )}
                >
                  {previewTitle}
                </h3>
              ) : null}
              {caption.trim() ? (
                <FeedExpandableFreeText
                  text={caption}
                  fullText
                  className={cn("text-[14px]", previewTitle && "mt-1")}
                />
              ) : null}
            </div>
          );
        })()}

        {(() => {
          const hasMeta =
            (selectedPostTypeId === "request_help" &&
              (requestHelpCategory || postLocation.address || budgetAmount || resolvedCustomCategory.trim())) ||
            (selectedPostTypeId === "offer_service" &&
              (offerServiceCategory || postLocation.address || offerRate || resolvedCustomCategory.trim())) ||
            (selectedPostTypeId === "event" &&
              (eventDate || eventTime || eventLocation.address || eventHelpersNeeded));

          if (!hasMeta) return null;

          return (
            <div className="space-y-2 rounded-2xl bg-zinc-100/90 p-3.5 dark:bg-zinc-800/55">
              {selectedPostTypeId === "request_help" && (
                <>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                    {requestHelpCategory && (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <CategoryIcon
                          categoryId={
                            requestHelpCategory === "other_help" &&
                            resolvedCustomCategory.trim()
                              ? resolvedCustomCategory.trim()
                              : requestHelpCategory
                          }
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span>{feedCategoryLabel(t, requestHelpCategory, resolvedCustomCategory)}</span>
                      </div>
                    )}
                    {postLocation.address &&
                    postLocation.lat != null &&
                    postLocation.lng != null ? (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>{feedLocationDisplayLabel(t, postLocation.address)}</span>
                      </div>
                    ) : null}
                    {timeframe ? (
                      <div
                        className={cn(
                          "flex items-center gap-1.5 font-bold",
                          isRequestHelpWhenUrgent(timeframe)
                            ? requestPostAccentTextClass
                            : "text-foreground",
                        )}
                      >
                        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>
                          {timeframe === "custom" && customWhenDate && customWhenTime
                            ? formatEventPostDateTime(customWhenDate, customWhenTime)
                            : feedWhenLabel(t, { timeframe }) ?? ""}
                        </span>
                      </div>
                    ) : null}
                  </div>
                  {budgetAmount && (
                    <div className={cn("flex items-center gap-1.5 pt-1 border-t border-zinc-200/50 dark:border-zinc-800/50 text-xs font-black", requestPostBudgetTextClass)}>
                      <Coins className="h-3.5 w-3.5 shrink-0" />
                      <span>₪{budgetAmount}</span>
                      <span className="text-[10px] text-muted-foreground font-semibold">
                        {feedRateTypeLabel(t, budgetRateType)}
                      </span>
                    </div>
                  )}
                </>
              )}

              {selectedPostTypeId === "offer_service" && (
                <>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                    {offerServiceCategory && (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <CategoryIcon
                          categoryId={
                            offerServiceCategory === "other_help" &&
                            resolvedCustomCategory.trim()
                              ? resolvedCustomCategory.trim()
                              : offerServiceCategory
                          }
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span>{feedCategoryLabel(t, offerServiceCategory, resolvedCustomCategory)}</span>
                      </div>
                    )}
                    {postLocation.address &&
                    postLocation.lat != null &&
                    postLocation.lng != null ? (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>
                          {feedLocationDisplayLabel(t, listingCityPart(postLocation.address))}
                        </span>
                      </div>
                    ) : null}
                    {formatOfferAvailability(offerAvailability) ? (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>{formatOfferAvailability(offerAvailability)}</span>
                      </div>
                    ) : null}
                    {offerRate ? (
                      <div className="flex items-center gap-1.5 font-black text-emerald-600 dark:text-emerald-400">
                        <Coins className="h-3.5 w-3.5 shrink-0" />
                        <span>₪{offerRate}</span>
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {feedRateTypeLabel(t, offerRateType)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </>
              )}

              {selectedPostTypeId === "event" && (
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {(eventDate || eventTime) && (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>
                          {eventDate && eventTime
                            ? formatEventPostDateTime(eventDate, eventTime)
                            : eventDate
                              ? format(eventDate, "EEEE, MMMM d, yyyy")
                              : eventTime}
                        </span>
                      </div>
                    )}
                    {eventLocation.address && (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>{eventLocation.address}</span>
                      </div>
                    )}
                    {eventHelpersNeeded.trim() ? (
                      <div className="flex items-center gap-1.5 text-foreground font-bold">
                        <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>
                          {eventHelpersNeeded} {Number(eventHelpersNeeded) === 1 ? "helper" : "helpers"} needed
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

            </div>
          );
        })()}

      </div>
    </div>
  );

  const composeScrollFields = (
    <>
            <div className="flex items-center gap-2.5">
              <Avatar className="h-10 w-10">
                <AvatarImage src={authorProfile.photo_url ?? undefined} />
                <AvatarFallback className="font-bold text-sm">
                  {(authorProfile.full_name ?? "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="inline-flex items-center gap-1 text-[15px] font-bold text-foreground">
                {authorProfile.full_name ?? "You"}
                {authorProfile.is_verified ? (
                  <BadgeCheck
                    className="h-4 w-4 fill-sky-500 text-white dark:fill-sky-400"
                    aria-label="Verified"
                  />
                ) : null}
              </span>
            </div>

            {/* Selected Post Type Header card with Change button */}
            {selectedPostTypeId && (
              (() => {
                const pt = postTypes.find((p) => p.id === selectedPostTypeId);
                if (!pt) return null;
                const meta = POST_TYPE_METADATA[pt.id] || {
                  title: pt.name,
                  desc: "",
                  icon: Sparkles,
                  iconBg: "bg-orange-500/10 dark:bg-orange-500/20",
                  iconColor: "text-orange-500 dark:text-orange-400",
                };
                const IconComponent = meta.icon;
                return (
                  <div className="flex items-center justify-between rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80 p-3.5 shadow-sm transition-all duration-200">
                    <div className="flex items-center gap-3">
                      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shadow-inner", meta.iconBg, meta.iconColor)}>
                        <IconComponent className="h-5.5 w-5.5" strokeWidth={2.25} />
                      </div>
                      <span className="font-extrabold text-[15px] text-foreground tracking-tight">{t(`composePost.postTypes.${pt.id}.title`, { defaultValue: meta.title })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPostTypeId(null);
                        setCustomCategory("");
                      }}
                      className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
                    >
                      {t("composePost.change")}
                    </button>
                  </div>
                );
              })()
            )}

            {/* Grid selector: What are you posting? (shown when no type is selected) */}
            {!selectedPostTypeId && postTypes.length > 0 && (
              <div className="space-y-3.5 pt-1">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground/90">
                  {t("composePost.whatPosting")}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {postTypes.map((pt) => {
                    const meta = POST_TYPE_METADATA[pt.id] || {
                      title: pt.name,
                      desc: "Share something with the board",
                      icon: Sparkles,
                      themeColor: "text-orange-600 dark:text-orange-400",
                      iconBg: "bg-orange-500/10 dark:bg-orange-500/20",
                      iconColor: "text-orange-500 dark:text-orange-400",
                      activeBorder: "border-orange-500 dark:border-orange-500/80 ring-orange-500/15",
                      activeBg: "bg-orange-50/30 dark:bg-orange-950/20",
                      textClass: "text-orange-600 dark:text-orange-400",
                    };
                    const IconComponent = meta.icon;

                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => {
                          if (pt.id === "request_help") {
                            onClose();
                            navigate("/client/create?postType=request_help");
                            return;
                          }
                          setSelectedPostTypeId(pt.id);
                          setCustomCategory("");
                        }}
                        className={cn(
                          "flex min-h-[7.25rem] flex-col items-start gap-2.5 rounded-2xl border-0 bg-zinc-50 p-4 text-left shadow-none transition-all duration-200 outline-none",
                          "hover:bg-zinc-100/80 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-orange-500/40",
                          "dark:bg-zinc-900/80",
                        )}
                      >
                        <div className="flex w-full items-center gap-3">
                          <div
                            className={cn(
                              "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                              meta.iconBg,
                              meta.iconColor,
                            )}
                          >
                            <IconComponent className="h-5 w-5" strokeWidth={2.25} />
                          </div>
                          <div className="min-w-0 text-base font-bold tracking-tight text-foreground">
                            {t(`composePost.postTypes.${pt.id}.title`, { defaultValue: meta.title })}
                          </div>
                        </div>
                        <div className="w-full text-[13px] font-medium leading-snug text-muted-foreground">
                          {t(`composePost.postTypes.${pt.id}.desc`, { defaultValue: meta.desc })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dynamic Type-specific Form inputs */}
            {selectedPostTypeId && (
              <div className="space-y-4 pt-1 animate-in fade-in duration-200">
                {/* 1. Request Help Specific Fields */}
                {selectedPostTypeId === "request_help" && (
                  <>
                    {/* What do you need help with? */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.requestHelp.categoryLabel")}</label>
                      <div className="relative">
                        <select
                          value={requestHelpCategory}
                          onChange={(e) => {
                            const next = e.target.value;
                            setRequestHelpCategory(next);
                            if (next !== "other_help") {
                              setCustomCategory("");
                              setCustomCategoryText("");
                            }
                          }}
                          className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 appearance-none font-medium text-foreground dark:bg-zinc-800/60"
                          disabled={submitting}
                        >
                          <option value="" disabled className="text-muted-foreground">{t("composePost.categoryPlaceholder")}</option>
                          {SERVICE_CATEGORIES.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {t(`feed.categories.${cat.id}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {requestHelpCategory === "other_help" ? otherHelpCategoryField : null}

                    {requestHelpCategory === "pickup_delivery" ? (
                      <DualLocationPicker
                        fromLabel={t("createJob.pickup.fromLabel")}
                        toLabel={t("createJob.pickup.toLabel")}
                        fromPlaceholder={t("createJob.pickup.fromPlaceholder")}
                        toPlaceholder={t("createJob.pickup.toPlaceholder")}
                        fromValue={pickupFrom}
                        toValue={pickupTo}
                        onFromChange={setPickupFrom}
                        onToChange={setPickupTo}
                      />
                    ) : (
                      <LocationPicker
                        label={t("composePost.location")}
                        labelClassName="text-[13px] font-bold text-foreground"
                        inputClassName="h-12 rounded-xl border-input bg-muted/40 text-sm font-medium dark:bg-zinc-800/60"
                        placeholder={t("composePost.searchPlace")}
                        value={postLocation}
                        onChange={setPostLocation}
                        requireSelection
                      />
                    )}

                    {/* When do you need it? */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.whenNeed")}</label>
                      <div className="flex flex-wrap gap-2">
                        {REQUEST_HELP_WHEN_OPTIONS.map((opt) => {
                          const isSel = timeframe === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setTimeframe(opt.id);
                                if (opt.id !== "custom") {
                                  setCustomWhenDate(null);
                                  setCustomWhenTime("");
                                  setCustomWhenDatePickerOpen(false);
                                }
                              }}
                              className={cn(
                                "h-10 rounded-xl border px-4 text-xs font-semibold transition-all duration-150 active:scale-95",
                                requestHelpWhenOptionButtonClass(isSel, opt.id),
                              )}
                              disabled={submitting}
                            >
                              {t(FEED_WHEN_LABEL_KEYS[opt.id] ?? opt.id)}
                            </button>
                          );
                        })}
                      </div>
                      {timeframe === "custom" ? (
                        <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-[1fr_auto]">
                          <Dialog
                            open={customWhenDatePickerOpen}
                            onOpenChange={setCustomWhenDatePickerOpen}
                          >
                            <DialogTrigger asChild>
                              <button
                                type="button"
                                disabled={submitting}
                                className="flex h-12 w-full items-center gap-2 rounded-xl border border-input bg-muted/40 px-3.5 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted/60 focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50 dark:bg-zinc-800/60"
                              >
                                <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <span className={cn(!customWhenDate && "text-muted-foreground")}>
                                  {customWhenDate
                                    ? format(customWhenDate, "EEEE, MMMM d, yyyy")
                                    : t("composePost.pickDate")}
                                </span>
                              </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-sm" aria-describedby={undefined}>
                              <DialogHeader>
                                <DialogTitle>{t("composePost.whenDialogTitle")}</DialogTitle>
                              </DialogHeader>
                              <SimpleCalendar
                                selectedDate={customWhenDate}
                                onDateSelect={(date) => {
                                  setCustomWhenDate(date);
                                  setCustomWhenDatePickerOpen(false);
                                }}
                              />
                            </DialogContent>
                          </Dialog>

                          <div className="relative sm:w-40">
                            <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <input
                              type="time"
                              value={customWhenTime}
                              onChange={(e) => setCustomWhenTime(e.target.value)}
                              className={cn(
                                "h-12 w-full rounded-xl border border-input bg-muted/40 pl-10 pr-3.5 text-sm font-medium text-foreground outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 dark:bg-zinc-800/60",
                                noFieldSpinnerClass,
                              )}
                              disabled={submitting}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Budget */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.budgetOptional")}</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground pointer-events-none">₪</span>
                          <input
                            type="number"
                            placeholder="200"
                            value={budgetAmount}
                            onChange={(e) => setBudgetAmount(e.target.value)}
                            className={cn(
                              "w-full h-12 rounded-xl border border-input bg-muted/40 pl-8 pr-4 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 font-medium text-foreground dark:bg-zinc-800/60",
                              noFieldSpinnerClass,
                            )}
                            disabled={submitting}
                          />
                        </div>
                        <div className="relative w-36">
                          <select
                            value={budgetRateType}
                            onChange={(e) => setBudgetRateType(e.target.value as any)}
                            className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 appearance-none font-medium text-foreground dark:bg-zinc-800/60"
                            disabled={submitting}
                          >
                            <option value="per_hour">{t("feed.budget.perHour")}</option>
                            <option value="fixed">{t("feed.budget.fixedPrice")}</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* 2. Offer Service Specific Fields */}
                {selectedPostTypeId === "offer_service" && (
                  <>
                    {(() => {
                      const picked = offerCategoryDisplay(
                        offerServiceCategory,
                        customCategory,
                        customCategoryText,
                        t,
                      );
                      return (
                        <div className="space-y-2.5">
                          <label className="text-[13px] font-bold text-foreground">
                            {t("composePost.offerService.categoryLabel")}
                          </label>
                          <button
                            type="button"
                            onClick={() => setOfferCategoryPanelOpen(true)}
                            disabled={submitting}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-start transition-all",
                              "border-zinc-200/90 bg-muted/30 hover:border-emerald-400/60 hover:bg-emerald-50/40",
                              "dark:border-zinc-700 dark:bg-zinc-800/50 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-950/20",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30",
                              "disabled:opacity-50",
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-sm",
                                picked.id
                                  ? categoryBadgeBoxClass(picked.id, false)
                                  : "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-200",
                              )}
                            >
                              {picked.id ? (
                                <img
                                  src={categoryIllustrationSrc(picked.id)}
                                  alt=""
                                  className="h-[68%] w-[68%] object-contain"
                                  draggable={false}
                                />
                              ) : (
                                <LayoutGrid className="h-5 w-5" strokeWidth={2.1} />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={cn(
                                  "block truncate text-[15px] font-semibold leading-tight",
                                  picked.label ? "text-foreground" : "text-muted-foreground",
                                )}
                              >
                                {picked.label ?? t("composePost.offerService.chooseCategory")}
                              </span>
                              {picked.label ? (
                                <span className="mt-0.5 block text-[11px] font-medium text-muted-foreground">
                                  {t("composePost.offerService.tapToChange")}
                                </span>
                              ) : null}
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" />
                          </button>
                          {offerServiceCategory === "other_help" &&
                          customCategory === OTHER_CATEGORY_CUSTOM_VALUE ? (
                            <div className="space-y-1.5">
                              <label className="text-[13px] font-bold text-foreground">
                                {t("otherHelpSubcategories.customLabel")}
                              </label>
                              <input
                                type="text"
                                value={customCategoryText}
                                onChange={(e) =>
                                  setCustomCategoryText(
                                    e.target.value.slice(0, CUSTOM_POST_CATEGORY_MAX_LEN),
                                  )
                                }
                                maxLength={CUSTOM_POST_CATEGORY_MAX_LEN}
                                placeholder={t("otherHelpSubcategories.customPlaceholder")}
                                className="h-12 w-full rounded-xl border border-input bg-muted/40 px-3.5 text-sm font-medium text-foreground outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 dark:bg-zinc-800/60"
                                disabled={submitting}
                              />
                              <div className="text-right text-[10px] font-bold text-muted-foreground">
                                {customCategoryText.length}/{CUSTOM_POST_CATEGORY_MAX_LEN}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })()}

                    {offerServiceCategory ? (
                      <OfferComposeFields
                        categoryId={offerServiceCategory}
                        otherType={
                          offerServiceCategory === "other_help"
                            ? resolvedCustomCategory
                            : null
                        }
                        suggestionSlugs={offerSuggestionSlugs}
                        onSuggestionSlugsChange={setOfferSuggestionSlugs}
                        followUp={offerFollowUp}
                        onFollowUpChange={setOfferFollowUp}
                        availability={offerAvailability}
                        onAvailabilityChange={setOfferAvailability}
                        location={postLocation}
                        onLocationChange={(next) => {
                          const heldRate = offerRate;
                          const heldType = offerRateType;
                          setPostLocation(next);
                          if (heldRate) setOfferRate(heldRate);
                          setOfferRateType(heldType);
                        }}
                        pickupFrom={pickupFrom}
                        pickupTo={pickupTo}
                        onPickupFromChange={setPickupFrom}
                        onPickupToChange={setPickupTo}
                        rate={offerRate}
                        onRateChange={setOfferRate}
                        rateType={offerRateType}
                        onRateTypeChange={setOfferRateType}
                        submitting={submitting}
                      />
                    ) : null}
                  </>
                )}

                {user && profile?.id && selectedPostTypeId === "request_help" ? (
                  <DescribeHelpFromPhotoButton
                    category={requestHelpCategory}
                    disabled={submitting}
                    variant="inline"
                    hasExistingText={caption.trim().length > 0}
                    onDescription={(description) =>
                      setCaption(description.slice(0, POST_FREE_TEXT_MAX_CHARS))
                    }
                  />
                ) : null}

                {user && profile?.id && aiPostType ? (
                  <AiWriteButton
                    onClick={() => setAiWriterOpen(true)}
                    disabled={submitting}
                    hint={
                      aiPostType === "event"
                        ? t("aiWriter.ctaHintEvent", {
                            defaultValue: "Describe your event and get the name and text",
                          })
                        : aiPostType === "community"
                          ? t("aiWriter.ctaHintCommunity", {
                              defaultValue: "Say what you want to share and get a ready post",
                            })
                          : aiPostType === "request"
                            ? t("aiWriter.ctaHintRequest", {
                                defaultValue: "Get a clear description helpers can act on",
                              })
                            : t("aiWriter.ctaHintOffer", {
                                defaultValue: "Get a description that brings messages",
                              })
                    }
                  />
                ) : null}

                {/* 3. Event Specific Fields */}
                {selectedPostTypeId === "event" && (
                  <>
                    {/* Event Name */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.event.nameLabel")}</label>
                      <input
                        type="text"
                        placeholder={t("composePost.event.namePlaceholder")}
                        value={eventName}
                        onChange={(e) => setEventName(e.target.value)}
                        className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 font-medium text-foreground dark:bg-zinc-800/60"
                        disabled={submitting}
                      />
                    </div>

                    {/* Date & Time */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.event.dateTimeLabel")}</label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                        <Dialog open={eventDatePickerOpen} onOpenChange={setEventDatePickerOpen}>
                          <DialogTrigger asChild>
                            <button
                              type="button"
                              disabled={submitting}
                              className="flex h-12 w-full items-center gap-2 rounded-xl border border-input bg-muted/40 px-3.5 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted/60 focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50 dark:bg-zinc-800/60"
                            >
                              <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                              <span className={cn(!eventDate && "text-muted-foreground")}>
                                {eventDate ? format(eventDate, "EEEE, MMMM d, yyyy") : t("composePost.pickDate")}
                              </span>
                            </button>
                          </DialogTrigger>
                          <DialogContent className="max-w-sm" aria-describedby={undefined}>
                            <DialogHeader>
                              <DialogTitle>{t("composePost.event.dateDialogTitle")}</DialogTitle>
                            </DialogHeader>
                            <SimpleCalendar
                              selectedDate={eventDate}
                              onDateSelect={(date) => {
                                setEventDate(date);
                                setEventDatePickerOpen(false);
                              }}
                            />
                          </DialogContent>
                        </Dialog>

                        <div className="relative sm:w-40">
                          <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <input
                            type="time"
                            value={eventTime}
                            onChange={(e) => setEventTime(e.target.value)}
                            className={cn(
                              "h-12 w-full rounded-xl border border-input bg-muted/40 pl-10 pr-3.5 text-sm font-medium text-foreground outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 dark:bg-zinc-800/60",
                              noFieldSpinnerClass,
                            )}
                            disabled={submitting}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Location */}
                    <LocationPicker
                      label={t("composePost.location")}
                      labelClassName="text-[13px] font-bold text-foreground"
                      inputClassName="h-12 rounded-xl border-input bg-muted/40 text-sm font-medium dark:bg-zinc-800/60"
                      placeholder={t("composePost.searchPlace")}
                      value={eventLocation}
                      onChange={setEventLocation}
                      requireSelection
                    />

                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">
                        {t("composePost.event.helpersLabel")}
                      </label>
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder={t("composePost.event.helpersPlaceholder")}
                        value={eventHelpersNeeded}
                        onChange={(e) => setEventHelpersNeeded(e.target.value)}
                        className={cn(
                          "w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 font-medium text-foreground dark:bg-zinc-800/60",
                          noFieldSpinnerClass,
                        )}
                        disabled={submitting}
                      />
                    </div>
                  </>
                )}

                {/* 4. Community Specific Fields */}
                {selectedPostTypeId === "community" && (
                  <>
                    {/* Title */}
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-foreground">{t("composePost.community.titleLabel")}</label>
                      <input
                        type="text"
                        placeholder={t("composePost.community.titlePlaceholder")}
                        value={communityTitle}
                        onChange={(e) => setCommunityTitle(e.target.value)}
                        className="w-full h-12 rounded-xl border border-input bg-muted/40 px-3.5 text-sm outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 font-medium text-foreground dark:bg-zinc-800/60"
                        disabled={submitting}
                      />
                    </div>
                  </>
                )}

                {/* Tell us more / Description — grows with its text */}
                <div className="space-y-1.5 pt-1">
                  <label htmlFor="compose-caption" className="text-[13px] font-bold text-foreground">
                    {t("composePost.tellMore")}
                  </label>
                  <div className="relative">
                    <Textarea
                      id="compose-caption"
                      ref={captionRef}
                      placeholder={captionPlaceholder}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={POST_FREE_TEXT_MAX_CHARS}
                      rows={4}
                      {...bidirectionalInputProps(
                        caption,
                        "min-h-[6.5rem] resize-none overflow-hidden focus-visible:ring-offset-0 w-full rounded-xl border border-input bg-muted/40 px-3.5 pt-3.5 pb-7 text-sm leading-relaxed outline-none transition-colors hover:border-orange-400/70 focus-visible:ring-1 focus-visible:ring-orange-500 focus-visible:border-orange-500 font-medium text-foreground dark:bg-zinc-800/60 placeholder:text-muted-foreground/60 disabled:opacity-60",
                      )}
                      disabled={submitting}
                    />
                    <div className="pointer-events-none absolute right-3.5 bottom-2 text-[10px] font-bold text-muted-foreground">
                      {caption.length}/{POST_FREE_TEXT_MAX_CHARS}
                    </div>
                  </div>
                </div>

                {aiPostType ? (
                  <AiPostWriterDialog
                    open={aiWriterOpen}
                    onOpenChange={setAiWriterOpen}
                    postType={aiPostType}
                    firstName={authorProfile.full_name?.trim().split(/\s+/)[0] || null}
                    draft={{
                      title:
                        aiPostType === "event"
                          ? eventName
                          : aiPostType === "community"
                            ? communityTitle
                            : undefined,
                      description: caption,
                      ...(aiPostType === "event"
                        ? {
                            eventDate: eventDate ? format(eventDate, "EEEE, MMMM d, yyyy") : undefined,
                            eventTime: eventTime || undefined,
                            helpersNeeded: eventHelpersNeeded || undefined,
                            location: eventLocation.address || undefined,
                          }
                        : {}),
                      ...(aiPostType === "request"
                        ? {
                            location: postLocation.address || pickupFrom.address || undefined,
                            details: {
                              Category: requestHelpCategory
                                ? feedCategoryLabel(t, requestHelpCategory, resolvedCustomCategory)
                                : "",
                              When:
                                timeframe === "custom" && customWhenDate
                                  ? format(customWhenDate, "EEEE, MMMM d") +
                                    (customWhenTime ? ` ${customWhenTime}` : "")
                                  : (feedWhenLabel(t, { timeframe }) ?? ""),
                              Budget: budgetAmount
                                ? `₪${budgetAmount} ${feedRateTypeLabel(t, budgetRateType)}`
                                : "",
                              "Pick up": pickupFrom.address,
                              "Drop off": pickupTo.address,
                            },
                          }
                        : {}),
                      ...(aiPostType === "offer"
                        ? {
                            location: postLocation.address || undefined,
                            details: {
                              Service: offerServiceCategory
                                ? feedCategoryLabel(t, offerServiceCategory, resolvedCustomCategory)
                                : "",
                              Rate: offerRate
                                ? `₪${offerRate} ${feedRateTypeLabel(t, offerRateType)}`
                                : "",
                            },
                          }
                        : {}),
                    }}
                    onApply={({ title, post }) => {
                      if (title) {
                        if (aiPostType === "event") setEventName(title);
                        else if (aiPostType === "community") setCommunityTitle(title);
                      }
                      setCaption(post.slice(0, POST_FREE_TEXT_MAX_CHARS));
                    }}
                  />
                ) : null}

                {/* Photos upload — mobile only (desktop uses right panel) */}
                <div className="sm:hidden">{photoUploadSection}</div>

                {/* Tag users */}
                <div className="space-y-2">
                  <div ref={tagBoxRef} className="relative">
                    <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      placeholder={t("composePost.tagSomeone")}
                      value={tagQuery}
                      onChange={(e) => setTagQuery(e.target.value)}
                      onBlur={() => {
                        window.setTimeout(() => setTagResults([]), 120);
                      }}
                      className="w-full h-10 rounded-full border border-input bg-muted/40 pl-9 pr-4 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-400/20 dark:bg-zinc-800/60"
                      disabled={submitting}
                    />

                    {tagResults.length > 0 && (
                      <div className="absolute bottom-full left-0 right-0 mb-1.5 z-50 rounded-xl border border-border bg-background shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                        {tagResults.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="flex w-full items-center gap-2.5 px-3 py-2.5 hover:bg-muted/60 transition-colors text-left"
                            onClick={() => {
                              if (!taggedUsers.find((t) => t.id === p.id)) {
                                setTaggedUsers((prev) => [...prev, p]);
                              }
                              setTagQuery("");
                              setTagResults([]);
                            }}
                          >
                            <Avatar className="h-7 w-7 shrink-0">
                              <AvatarImage src={p.photo_url ?? undefined} />
                              <AvatarFallback className="text-xs font-bold">
                                {(p.full_name ?? "?").charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm font-medium text-foreground">{p.full_name ?? "Unknown"}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {taggedUsers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {taggedUsers.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 dark:bg-orange-950/60 px-2.5 py-1 text-xs font-semibold text-orange-700 dark:text-orange-300"
                        >
                          <Avatar className="h-4 w-4 shrink-0">
                            <AvatarImage src={t.photo_url ?? undefined} />
                            <AvatarFallback className="text-[8px]">
                              {(t.full_name ?? "?").charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          @{t.full_name}
                          <button
                            type="button"
                            onClick={() => setTaggedUsers((prev) => prev.filter((u) => u.id !== t.id))}
                            className="ml-0.5 text-orange-500 hover:text-orange-700"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Preview — mobile only (desktop uses right panel) */}
                <div className="sm:hidden">{livePreviewSection}</div>
              </div>
            )}
    </>
  );

  const offerCategoryMissing =
    selectedPostTypeId === "offer_service" && !offerServiceCategory.trim();
  const isOfferService = selectedPostTypeId === "offer_service";
  const postActionDisabled =
    submitting ||
    !selectedPostTypeId ||
    offerCategoryMissing ||
    (!isOfferService && !caption.trim() && composeMedia.length === 0);

  return (
    <>
      {isMobileViewport && open ? (
        <MobileSnapBottomSheet
          expanded={sheetExpanded}
          onExpandedChange={(next) => {
            setSheetExpanded(next);
            if (!next) handleClose();
          }}
          onDismiss={handleClose}
          hidePeek
          titleId="compose-sheet-title"
          heightMode="viewport"
          maxHeight="min(92dvh, 860px)"
          ariaLabel={composeTitle}
        >
          <div className="relative flex min-h-0 flex-col overflow-hidden bg-background text-foreground dark:bg-[#121212]">
            <div className="flex shrink-0 items-center justify-between px-3 py-3">
              <div className="w-9 shrink-0" aria-hidden />
              <h2
                id="compose-sheet-title"
                className="text-[17px] font-bold tracking-tight text-foreground"
              >
                {composeTitle}
              </h2>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={postActionDisabled}
                className={cn(
                  "h-9 min-w-[72px] rounded-full px-4 text-sm font-bold transition-all",
                  postActionDisabled
                    ? "bg-muted text-muted-foreground/70"
                    : "bg-orange-600 text-white shadow-md shadow-orange-500/20 hover:bg-orange-700 active:scale-95",
                )}
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {submitPhase === "uploading" ? "Uploading…" : "Posting…"}
                  </span>
                ) : (
                  t("composePost.post")
                )}
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <ScrollArea className="min-h-0 flex-1">
                <div
                  className={cn("space-y-3 px-5 py-4", mobileSheetSafePaddingBottom)}
                >
                  {composeScrollFields}
                </div>
              </ScrollArea>
            </div>

            <input
              id="compose-media-input-mobile"
              ref={mediaInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="sr-only"
              aria-label={t("composePost.addPhotosVideos")}
              onChange={(e) => {
                const files = e.target.files;
                if (files?.length) handlePhotoVideoPick(files);
                e.target.value = "";
              }}
            />
            {offerCategoryPanel}
          </div>
        </MobileSnapBottomSheet>
      ) : null}

      {!isMobileViewport ? (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent
        aria-describedby={undefined}
        onPointerDownOutside={preventDialogDismissForGooglePlacesPac}
        onFocusOutside={preventDialogDismissForGooglePlacesPac}
        className={cn(
          "flex flex-col gap-0 overflow-hidden p-0",
          "sm:rounded-2xl dark:border-0",
          selectedPostTypeId
            ? "sm:max-w-4xl sm:h-[min(92vh,780px)] sm:max-h-[min(92vh,780px)]"
            : "sm:max-w-lg sm:max-h-[min(92vh,720px)]",
          "transition-[left,transform,max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          aiWriterOpen &&
            "md:left-6 md:translate-x-0 md:max-w-[min(56rem,calc(100vw-440px-3rem))]",
        )}
      >
        {/* Custom header — X (left), "Create Post" (center), Post button (right) */}
        <div className="flex shrink-0 items-center justify-between px-3 py-3 sm:px-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted/60 active:scale-95 disabled:opacity-50"
            aria-label={t("composePost.close")}
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
          <DialogTitle className="text-[17px] font-bold tracking-tight text-foreground">
            {composeTitle}
          </DialogTitle>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={postActionDisabled}
            className={cn(
              "h-9 min-w-[72px] rounded-full px-4 text-sm font-bold transition-all",
              postActionDisabled
                ? "bg-muted text-muted-foreground/70"
                : "bg-orange-600 text-white shadow-md shadow-orange-500/20 hover:bg-orange-700 active:scale-95",
            )}
          >
            {submitting ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-4 w-4 animate-spin" />
                {submitPhase === "uploading" ? "Uploading…" : "Posting…"}
              </span>
            ) : (
              t("composePost.post")
            )}
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
          <ScrollArea className="min-h-0 flex-1">
            <div className={cn("space-y-3 px-5 py-4", mobileSheetSafePaddingBottom)}>
            {composeScrollFields}
            </div>
          </ScrollArea>

          {selectedPostTypeId ? (
            <ScrollArea className={cn(
              "hidden sm:flex min-h-0 shrink-0 flex-col border-l border-zinc-200/80 bg-zinc-50/40 dark:border-zinc-800/80 dark:bg-zinc-900/25",
              selectedPostTypeId === "event" || selectedPostTypeId === "community"
                ? "w-[min(100%,480px)]"
                : "w-[min(100%,380px)]",
            )}>
              <div className="space-y-5 px-5 py-4">
                {photoUploadSection}
                {livePreviewSection}
              </div>
            </ScrollArea>
          ) : null}
        </div>

        <input
          id="compose-media-input"
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          aria-label={t("composePost.addPhotosVideos")}
          onChange={(e) => {
            const files = e.target.files;
            if (files?.length) handlePhotoVideoPick(files);
            e.target.value = "";
          }}
        />
        {offerCategoryPanel}
      </DialogContent>
    </Dialog>
      ) : null}
      <GuestPostRegisterModal
        open={registerModalOpen}
        kind="offer"
        onOpenChange={setRegisterModalOpen}
      />
    </>
  );
}


const FEED_PAGE_SIZE = 6;

function feedScrollRoot(el: HTMLElement | null): Element | null {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body) {
    const overflowY = window.getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function FeedLoadMoreSentinel({
  disabled,
  onVisible,
}: {
  disabled: boolean;
  onVisible: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (disabled) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) onVisible();
      },
      { root: feedScrollRoot(el), rootMargin: "720px 0px", threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [disabled, onVisible]);
  return <div ref={ref} className="h-px w-full" aria-hidden />;
}

function FeedPostCardSkeleton({
  globalFeedLayout = false,
  detailLayout = false,
}: {
  globalFeedLayout?: boolean;
  detailLayout?: boolean;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden",
        globalFeedLayout
          ? cn(
              "rounded-2xl bg-white shadow-none max-md:shadow-[0_8px_28px_-12px_rgba(15,23,42,0.18)] dark:bg-zinc-800/80 dark:shadow-none md:dark:bg-zinc-900",
              globalFeedMobileCardClass,
            )
          : "rounded-none bg-transparent md:rounded-2xl",
      )}
      aria-hidden
    >
      <div
        className={cn(
          "flex items-start gap-2.5 px-3 pt-3.5 pb-1 md:px-3.5",
          globalFeedLayout && "max-md:ps-1 max-md:pe-2",
        )}
      >
        <Skeleton className="h-[2.75rem] w-[2.75rem] shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
      </div>

      <div
        className={cn(
          "overflow-hidden",
          detailLayout
            ? "mx-0 w-full max-md:rounded-2xl md:mx-3.5 md:w-[calc(100%-1.75rem)] md:rounded-xl"
            : "mx-2 w-[calc(100%-1rem)] rounded-2xl md:mx-3.5 md:w-[calc(100%-1.75rem)] md:rounded-xl",
        )}
      >
        <div className="relative">
          <Skeleton
            className={cn(
              "w-full rounded-[inherit]",
              detailLayout ? "aspect-[4/5] max-h-[min(70vh,36rem)]" : "aspect-[2/3] md:aspect-[3/4]",
            )}
          />
          {detailLayout ? (
            <div className="absolute end-3 top-3 flex items-center gap-1.5">
              <Skeleton className="h-7 w-12 rounded-full" />
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
          ) : null}
        </div>
      </div>

      {detailLayout ? (
        <div className="px-3 pb-4 pt-6 md:flex md:items-start md:gap-6 md:px-3.5">
          <div className="min-w-0 flex-1 space-y-4 rounded-2xl bg-zinc-100/75 p-5 dark:bg-zinc-900/75">
            <Skeleton className="h-6 w-3/5" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <div className="border-t border-zinc-200/75 pt-4 dark:border-zinc-800">
              <div className="grid grid-cols-2 gap-4">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            </div>
          </div>

          <div className="mt-6 w-full shrink-0 space-y-3 md:mt-0 md:w-[260px] lg:w-[290px] xl:w-[320px]">
            <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200/75 dark:bg-zinc-800/90 dark:ring-white/[0.12]">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
                <Skeleton className="h-6 w-14 rounded-full" />
              </div>
              <Skeleton className="h-5 w-28" />
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <div className="pt-1">
                <Skeleton className="h-11 w-full rounded-full" />
              </div>
            </div>
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="mx-auto h-3 w-28" />
            <Skeleton className="h-[124px] w-full rounded-2xl" />
          </div>
        </div>
      ) : (
        <div className="space-y-3 px-3 pb-4 pt-2.5 md:px-3.5">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-4 w-full" />
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <div className="flex items-center gap-5 pt-1">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="ms-auto h-5 w-5 rounded-full" />
          </div>
        </div>
      )}
    </div>
  );
}

/** User-written caption/body — black in light, white in dark. Keep breaks with modest gaps. */
const postFreeTextClassName =
  "whitespace-pre-line break-words text-black dark:text-white leading-[1.45]";

/** Cap blank lines at one so paragraphs stay separated without large empty gaps. */
function normalizeFreeTextBreaks(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

function FeedExpandableFreeText({
  text,
  className,
  fullText = false,
}: {
  text: string;
  className?: string;
  /** Post detail: show the whole caption; feed keeps a single-line clamp. */
  fullText?: boolean;
}) {
  const displayText = useMemo(() => normalizeFreeTextBreaks(text), [text]);

  return (
    <p
      {...bidirectionalTextProps(
        displayText,
        cn(
          postFreeTextClassName,
          fullText ? "line-clamp-none overflow-visible" : "line-clamp-5",
          className,
        ),
      )}
    >
      {renderCaptionWithMentions(displayText)}
    </p>
  );
}

/** Author avatar — green dot when in active 24h go-live (`live_until` in the future). */
function PostAuthorAvatar({
  authorName,
  photoUrl,
  liveUntil,
  variant,
  compact = false,
}: {
  authorName: string;
  photoUrl: string | undefined;
  liveUntil?: string | null;
  variant: "overlay" | "card";
  compact?: boolean;
}) {
  const fallbackClass =
    variant === "overlay"
      ? "bg-black/50 text-sm font-bold text-white"
      : "font-bold text-sm";

  return (
    <AvatarWithLiveDot liveUntil={liveUntil}>
      <Avatar
        className={cn(
          "shrink-0",
          compact
            ? "h-8 w-8"
            : variant === "card"
              ? "h-[2.75rem] w-[2.75rem]"
              : "h-[2.5rem] w-[2.5rem]",
        )}
      >
        <AvatarImage src={photoUrl} className="object-cover" alt="" />
        <AvatarFallback
          className={cn(
            fallbackClass,
            variant === "card" && "text-sm",
          )}
        >
          {personInitials(authorName)}
        </AvatarFallback>
      </Avatar>
    </AvatarWithLiveDot>
  );
}

const mediaTaggedAtBadgeClass =
  "pointer-events-none inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white shadow-md backdrop-blur-md";

const mediaWhenBadgeClass =
  "inline-flex items-center gap-2 rounded-full bg-white/75 px-4 py-2 text-sm font-black text-slate-900 shadow-md backdrop-blur-xl";

const mediaWhenUrgentBadgeClass = requestPostUrgentBadgeClass;

const mediaWhenBadgeIconClass = "h-4 w-4 shrink-0";

const mediaWhenUrgentBadgeIconClass = "h-4 w-4 shrink-0 text-white";

const mediaWhenExpiredBadgeClass =
  "inline-flex items-center gap-2 rounded-full bg-neutral-600/90 px-4 py-2 text-sm font-black text-white shadow-md backdrop-blur-sm";

const mediaWhenExpiredBadgeIconClass = "h-4 w-4 shrink-0 text-white/90";

function whenBadgeClassForTimeframe(
  timeframe?: string | null,
  expired = false,
) {
  if (expired) return mediaWhenExpiredBadgeClass;
  return isRequestHelpWhenUrgent(timeframe)
    ? mediaWhenUrgentBadgeClass
    : mediaWhenBadgeClass;
}

function whenBadgeIconClassForTimeframe(
  timeframe?: string | null,
  expired = false,
) {
  if (expired) return mediaWhenExpiredBadgeIconClass;
  return isRequestHelpWhenUrgent(timeframe)
    ? mediaWhenUrgentBadgeIconClass
    : mediaWhenBadgeIconClass;
}

function MediaTopBadges({
  whenLabel,
  whenTimeframe,
  whenExpired = false,
  hideWhenLabel = false,
}: {
  whenLabel?: string | null;
  whenTimeframe?: string | null;
  whenExpired?: boolean;
  hideWhenLabel?: boolean;
}) {
  if (!whenLabel || hideWhenLabel) return null;

  return (
    <div className="absolute top-3 left-3 z-[4] pointer-events-none flex max-w-[calc(100%-4rem)] flex-wrap items-center gap-2">
      <span className={whenBadgeClassForTimeframe(whenTimeframe, whenExpired)}>
        <CalendarDays className={whenBadgeIconClassForTimeframe(whenTimeframe, whenExpired)} />
        {whenLabel}
      </span>
    </div>
  );
}

const mediaTaggedUserBadgeClass =
  "pointer-events-auto inline-flex max-w-full items-center gap-2.5 rounded-full bg-black/35 px-3 py-2 text-[13px] font-bold text-white shadow-md backdrop-blur-md hover:bg-black/45 focus-visible:outline-none focus-visible:ring-0 [-webkit-tap-highlight-color:transparent]";

const mediaTaggedMoreBadgeClass =
  "pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/35 px-3 py-2 text-[13px] font-bold text-white shadow-md backdrop-blur-md hover:bg-black/45 focus-visible:outline-none focus-visible:ring-0 [-webkit-tap-highlight-color:transparent]";

const mediaTaggedAvatarClass = "h-7 w-7 shrink-0";

function PostMediaCarousel({
  items,
  portraitMediaObjectClass,
  landscapeMediaObjectClass,
  onFirstSlideAspectRatio,
  onActiveVideoRef,
  onActiveIndexChange,
  onOpenReels,
  videoUnmuted = false,
  eagerFirst = false,
  fillBlur = true,
}: {
  items: ProfilePostMediaItem[];
  portraitMediaObjectClass: string;
  landscapeMediaObjectClass: string;
  onFirstSlideAspectRatio?: (ratio: number, orientation: "portrait" | "landscape") => void;
  onActiveVideoRef?: (el: HTMLVideoElement | null) => void;
  onActiveIndexChange?: (index: number) => void;
  onOpenReels: () => void;
  videoUnmuted?: boolean;
  eagerFirst?: boolean;
  /** Detail pages skip the blurred backdrop so the photo doesn't pop from a soft crop into its real frame. */
  fillBlur?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideOrientations, setSlideOrientations] = useState<
    Record<number, "portrait" | "landscape">
  >({});
  const firstAspectReportedRef = useRef(false);

  const mediaObjectClass = (index: number) =>
    slideOrientations[index] === "landscape"
      ? landscapeMediaObjectClass
      : portraitMediaObjectClass;

  const syncActiveIndex = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const width = el.clientWidth;
    if (width <= 0) return;
    const next = Math.min(
      Math.max(0, Math.round(el.scrollLeft / width)),
      items.length - 1,
    );
    setActiveIndex((prev) => {
      if (prev !== next) onActiveIndexChange?.(next);
      return next;
    });
  }, [items.length, onActiveIndexChange]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", syncActiveIndex, { passive: true });
    return () => el.removeEventListener("scroll", syncActiveIndex);
  }, [syncActiveIndex]);

  useEffect(() => {
    firstAspectReportedRef.current = false;
    setActiveIndex(0);
    setSlideOrientations({});
    onActiveIndexChange?.(0);
    scrollRef.current?.scrollTo({ left: 0, behavior: "auto" });
  }, [items, onActiveIndexChange]);

  useEffect(() => {
    const activeItem = items[activeIndex];
    if (!activeItem || activeItem.media_type !== "video") {
      onActiveVideoRef?.(null);
    }
  }, [activeIndex, items, onActiveVideoRef]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const width = el.clientWidth;
      if (width <= 0) return;
      const next = Math.min(Math.max(0, index), items.length - 1);
      el.scrollTo({ left: next * width, behavior: "smooth" });
      setActiveIndex(next);
      onActiveIndexChange?.(next);
    },
    [items.length, onActiveIndexChange],
  );

  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex < items.length - 1;

  return (
    <>
      <div
        className="pointer-events-none absolute left-1/2 top-3 z-[7] flex -translate-x-1/2 items-center gap-1.5"
        aria-label={`Media ${activeIndex + 1} of ${items.length}`}
      >
        {items.map((item, index) => (
          <span
            key={item.storage_path}
            className={cn(
              "h-1.5 w-1.5 rounded-full transition-colors",
              index === activeIndex ? "bg-white" : "bg-white/35",
            )}
            aria-hidden
          />
        ))}
      </div>

      {items.length > 1 ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (canGoPrev) scrollToIndex(activeIndex - 1);
            }}
            disabled={!canGoPrev}
            className={cn(
              "absolute start-3 top-1/2 z-[8] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-lg ring-1 ring-inset ring-white/15 backdrop-blur-xl transition-colors md:inline-flex",
              "hover:bg-black/60 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50",
              "disabled:pointer-events-none disabled:opacity-0",
            )}
            aria-label="Previous media"
          >
            <ChevronLeft className="h-5 w-5 rtl-flip-icon" strokeWidth={2.25} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (canGoNext) scrollToIndex(activeIndex + 1);
            }}
            disabled={!canGoNext}
            className={cn(
              "absolute end-3 top-1/2 z-[8] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-lg ring-1 ring-inset ring-white/15 backdrop-blur-xl transition-colors md:inline-flex",
              "hover:bg-black/60 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50",
              "disabled:pointer-events-none disabled:opacity-0",
            )}
            aria-label="Next media"
          >
            <ChevronRight className="h-5 w-5 rtl-flip-icon" strokeWidth={2.25} />
          </button>
        </>
      ) : null}

      <div
        ref={scrollRef}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-md:[touch-action:pan-y] md:[touch-action:pan-x_pan-y] scrollbar-hide"
        aria-label="Post media carousel"
      >
        {items.map((item, index) => {
          const rawUrl = publicProfileMediaPublicUrl(item.storage_path);
          const url =
            item.media_type === "image"
              ? optimizedMediaUrl.hero(rawUrl)
              : rawUrl;
          const isActive = index === activeIndex;

          const isSlidePortrait = fillBlur && slideOrientations[index] === "portrait";

          return (
            <div
              key={item.storage_path}
              className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden"
            >
              {isSlidePortrait ? (
                item.media_type === "image" ? (
                  <img
                    src={url}
                    alt=""
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl dark:opacity-45"
                  />
                ) : (
                  <video
                    src={url}
                    muted
                    playsInline
                    preload="metadata"
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl dark:opacity-45"
                  />
                )
              ) : null}
              {item.media_type === "image" ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReels();
                  }}
                  className="relative z-[1] flex min-h-full w-full items-center justify-center overflow-hidden focus-visible:outline-none"
                  aria-label={`View image ${index + 1} of ${items.length}`}
                >
                  <FeedPostImage
                    src={url}
                    placeholderSrc={optimizedMediaUrl.thumb(rawUrl)}
                    className={cn(mediaObjectClass(index), "h-full w-full object-contain")}
                    eager={eagerFirst && index === 0}
                    onLoad={(e) => {
                      if (eagerFirst) return;
                      const el = e.currentTarget;
                      const w = el.naturalWidth || 0;
                      const h = el.naturalHeight || 0;
                      if (w && h) {
                        const ratio = w / h;
                        const orientation =
                          ratio >= 1.05 ? "landscape" : "portrait";
                        setSlideOrientations((prev) =>
                          prev[index] === orientation
                            ? prev
                            : { ...prev, [index]: orientation },
                        );
                        if (index === 0 && !firstAspectReportedRef.current) {
                          firstAspectReportedRef.current = true;
                          onFirstSlideAspectRatio?.(ratio, orientation);
                        }
                      }
                    }}
                  />
                </button>
              ) : (
                <PosterVideo
                  ref={(el) => {
                    if (isActive) onActiveVideoRef?.(el);
                  }}
                  src={url}
                  playsInline
                  loop
                  muted={!videoUnmuted}
                  preload={index <= activeIndex + 1 ? "auto" : "metadata"}
                  className={cn("relative z-[1] cursor-pointer", mediaObjectClass(index))}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    const w = el.videoWidth || 0;
                    const h = el.videoHeight || 0;
                    if (w && h) {
                      const ratio = w / h;
                      const orientation =
                        ratio >= 1.05 ? "landscape" : "portrait";
                      setSlideOrientations((prev) =>
                        prev[index] === orientation
                          ? prev
                          : { ...prev, [index]: orientation },
                      );
                      if (index === 0 && !firstAspectReportedRef.current) {
                        firstAspectReportedRef.current = true;
                        onFirstSlideAspectRatio?.(ratio, orientation);
                      }
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReels();
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

type ComposeMediaDraft = {
  id: string;
  file: File;
  previewUrl: string;
  kind: "image" | "video";
};

function revokeComposeMediaUrls(items: ComposeMediaDraft[]) {
  for (const item of items) URL.revokeObjectURL(item.previewUrl);
}

/** Auto-scrolling promo banner below the post detail contact box for verified users. */
function PostDetailPromoCarousel({
  guest = false,
  categoryId = null,
  categoryLabel = null,
}: {
  guest?: boolean;
  categoryId?: string | null;
  categoryLabel?: string | null;
} = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [composeKind, setComposeKind] = useState<GuestComposeKind | null>(null);
  const imageCategoryId = categoryId || "cleaning";
  const previewLabel = categoryLabel || t("feed.categories.cleaning");

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 4500);
    return () => window.clearInterval(id);
  }, [paused]);

  const slides = guest
    ? [
        {
          key: "request",
          bg: "bg-orange-600",
          gradient: "from-orange-700 via-orange-600/95 to-orange-500/15",
          image: "/images/guest-preview-request.jpg",
          icon: HelpCircle,
          title: t("discoverHome.headerMenu.guest.requestTitle"),
          subtitle: t("discoverHome.headerMenu.guest.startRequestHint"),
          onClick: () =>
            navigate(
              categoryId
                ? `/client/create?postType=request_help&service=${encodeURIComponent(categoryId)}`
                : "/client/create?postType=request_help",
            ),
        },
        {
          key: "offer",
          bg: "bg-emerald-700",
          gradient: "from-emerald-900 via-emerald-800/95 to-emerald-700/10",
          image: "/images/tebnu-offer-banner.jpg",
          icon: Plus,
          title: t("discoverHome.headerMenu.guest.offerTitle"),
          subtitle: t("discoverHome.headerMenu.postOfferHint"),
          onClick: () => {
            if (!openOfferComposeModal({ category: categoryId })) {
              navigate(
                categoryId
                  ? `${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service&service=${encodeURIComponent(categoryId)}`
                  : `${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`,
              );
            }
          },
        },
      ]
    : [
        {
          key: "community",
          bg: "bg-teal-800",
          gradient: "from-teal-900 via-teal-800/95 to-teal-800/10",
          image: "/images/tebnu-community-banner.jpg",
          icon: UsersRound,
          title: t("discover.communityBanner.title", {
            defaultValue: "Discover your community",
          }),
          subtitle: t("discover.communityBanner.subtitle", {
            defaultValue: "See stories and posts from people nearby",
          }),
          onClick: () => navigate(GLOBAL_POSTS_PATH),
        },
        {
          key: "offer",
          bg: "bg-orange-600",
          gradient: "from-orange-700 via-orange-600/95 to-orange-500/15",
          image: "/images/tebnu-offer-banner.jpg",
          icon: Plus,
          title: t("discover.offerBanner.title", {
            defaultValue: "Create your offer",
          }),
          subtitle: t("discover.offerBanner.subtitle", {
            defaultValue: "Share your skills and help people nearby",
          }),
          onClick: () => navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`),
        },
      ];

  return (
    <>
    <div
      className="mt-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="overflow-hidden rounded-2xl shadow-[0_10px_28px_rgba(15,23,42,0.14)]">
        <div
          dir="ltr"
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeSlide * 100}%)` }}
        >
          {slides.map((slide) => {
            const Icon = slide.icon;
            return (
              <button
                key={slide.key}
                type="button"
                onClick={slide.onClick}
                className={cn(
                  "group relative flex min-h-[124px] w-full shrink-0 items-center overflow-hidden px-4 py-4 text-start text-white",
                  slide.bg,
                )}
              >
                <img
                  src={slide.image}
                  alt=""
                  className="absolute inset-y-0 end-0 h-full w-[52%] object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/45 via-black/20 to-transparent rtl:bg-gradient-to-l" />
                <span
                  className={cn(
                    "pointer-events-none absolute inset-y-0 start-0 w-[68%] bg-gradient-to-r rtl:bg-gradient-to-l",
                    slide.gradient,
                  )}
                />
                <span className="relative z-10 min-w-0 max-w-[66%] flex-1">
                  <span className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/25">
                    <Icon className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                  </span>
                  <span className="block text-[15px] font-black leading-tight">
                    {slide.title}
                  </span>
                  <span className="mt-1 block text-xs font-semibold leading-snug text-white/85">
                    {slide.subtitle}
                  </span>
                </span>
                <ChevronRight className="absolute bottom-3.5 end-3.5 z-10 h-5 w-5 transition-transform group-hover:translate-x-1 rtl-flip-icon" />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {slides.map((slide, idx) => (
          <button
            key={slide.key}
            type="button"
            aria-label={slide.title}
            onClick={() => setActiveSlide(idx)}
            className={cn(
              "h-1.5 rounded-full transition-all",
              activeSlide === idx
                ? "w-4 bg-zinc-800 dark:bg-zinc-200"
                : "w-1.5 bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-700",
            )}
          />
        ))}
      </div>
    </div>
    {guest ? (
      <GuestCategoryComposeDialog
        open={composeKind != null}
        kind={composeKind ?? "request"}
        categoryId={imageCategoryId}
        imageCategoryId={imageCategoryId}
        categoryLabel={previewLabel}
        onOpenChange={(open) => {
          if (!open) setComposeKind(null);
        }}
      />
    ) : null}
    </>
  );
}

// ─── Post Card ────────────────────────────────────────────────────────────────

type PostCardProps = {
  post: FeedPost;
  currentUserId: string | null;
  onLikeToggle: (postId: string, liked: boolean) => void;
  isOwnFeed: boolean;
  onDeleted: (postId: string) => void;
  onListingStatusChange: (
    postId: string,
    metadata: Record<string, unknown> | null,
  ) => void;
  globalVideoUnmuted: boolean;
  onGlobalVideoUnmutedChange: (next: boolean) => void;
  refreshPostShareStats: (postId: string, source?: FeedPost["source"]) => void;
  onOpenMediaReels: (postId: string) => void;
  hidePostLikeButton?: boolean;
  appearance: "default" | "discover" | "profile";
  isFocused?: boolean;
  discoverWideLayout?: boolean;
  plainCard?: boolean;
  globalFeedLayout?: boolean;
  guestDesktopLightLayout?: boolean;
  viewerLocation?: ViewerLocation | null;
  isolateFocusedPost?: boolean;
  priority?: boolean;
};

function FeedPostItem(props: PostCardProps) {
  return <PostCard {...props} />;
}

function canActAsHelperOnJobRequest(
  profile: { role?: string; is_available_for_jobs?: boolean } | null | undefined,
): boolean {
  if (!profile?.role) return false;
  if (profile.role === "freelancer") return true;
  if (profile.role === "client" && profile.is_available_for_jobs === true) return true;
  return false;
}

const rawMediaRatioCache = new Map<string, number>();

function rememberRawMediaRatio(rawUrl: string | null | undefined, ratio: number) {
  if (!rawUrl || !Number.isFinite(ratio) || ratio <= 0) return;
  rawMediaRatioCache.set(rawUrl, ratio);
}

function readCachedMediaRatio(
  rawUrl: string | null | undefined,
  mediaUrl: string | null | undefined,
): number | null {
  if (rawUrl) {
    const hit = rawMediaRatioCache.get(rawUrl);
    if (hit) return hit;
  }
  return preloadedProfilePostImageRatio(mediaUrl ?? null);
}

function PostCard({
  post,
  currentUserId,
  onLikeToggle,
  isOwnFeed: _isOwnFeed,
  onDeleted,
  onListingStatusChange,
  globalVideoUnmuted,
  onGlobalVideoUnmutedChange,
  refreshPostShareStats,
  onOpenMediaReels,
  hidePostLikeButton,
  appearance,
  isFocused = false,
  discoverWideLayout = false,
  plainCard = false,
  globalFeedLayout = false,
  guestDesktopLightLayout: _guestDesktopLightLayout = false,
  viewerLocation = null,
  isolateFocusedPost = false,
  priority = false,
}: PostCardProps) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const hideTitleCategoryIcon =
    isolateFocusedPost ||
    pathname.startsWith("/offers/") ||
    pathname.startsWith("/open-requests/") ||
    pathname.startsWith("/requests/") ||
    pathname.startsWith("/posts/");
  const { addToast } = useToast();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { profile: viewerProfile, user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isJobRequest = post.source === "job_request";
  const [chatOpening, setChatOpening] = useState(false);
  const [contactSignupOpen, setContactSignupOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [authorSaved, setAuthorSaved] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [jobSaveBusy, setJobSaveBusy] = useState(false);
  const [postSaveBusy, setPostSaveBusy] = useState(false);
  const [jobAccepting, setJobAccepting] = useState(false);
  const [jobAcceptedAt, setJobAcceptedAt] = useState<string | null>(null);
  const [jobCommentCount, setJobCommentCount] = useState(post.comment_count);
  const [saveNoticeOpen, setSaveNoticeOpen] = useState(false);
  const saveNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [liking, setLiking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [listingStatusUpdating, setListingStatusUpdating] = useState(false);
  const [eventJoinStatus, setEventJoinStatus] = useState<EventJoinInterestStatus | null>(
    null,
  );
  const [eventJoinBusy, setEventJoinBusy] = useState(false);

  const isEventPost =
    post.source === "post" && post.post_types?.id === "event";
  const isOwnEventPost = isEventPost && post.author_id === currentUserId;
  const eventHelpersNeeded =
    isEventPost && post.source === "post"
      ? parseEventHelpersNeeded(post.post_metadata)
      : null;
  const eventAcceptedHelpers =
    isEventPost && post.source === "post"
      ? (post.event_accepted_helpers_count ?? 0)
      : 0;

  useEffect(() => {
    if (!isEventPost || !currentUserId || isOwnEventPost) {
      setEventJoinStatus(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const status = await getEventJoinInterestStatus(
          supabase,
          post.id,
          currentUserId,
        );
        if (!cancelled) setEventJoinStatus(status);
      } catch (error) {
        console.error("[PostCard] event join status", error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUserId, isEventPost, isOwnEventPost, post.id]);

  const linkedJobRequestId = useMemo(
    () => linkedJobRequestIdFromPost(post),
    [post],
  );
  const isAcceptableHelpRequest = isJobRequest || Boolean(linkedJobRequestId);

  const handleActionButtonClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || !viewerProfile) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }

    if (isEventPost) {
      if (isOwnEventPost) {
        navigate(
          viewerProfile.role === "freelancer"
            ? "/freelancer/profile/events"
            : "/client/profile/events",
        );
        return;
      }

      if (eventJoinStatus === "declined") {
        addToast({
          title: "Not selected for this event",
          description: "The host declined your request. Contact them if you think this is a mistake.",
          variant: "warning",
        });
        return;
      }
      if (eventJoinStatus === "accepted") {
        return;
      }

      setEventJoinBusy(true);
      try {
        const result = await recordEventJoinInterest(supabase, post.id, user.id);
        setEventJoinStatus(result.status);
        addToast({
          title: result.alreadyJoined
            ? "Already interested"
            : "You're interested in this event!",
          description: result.alreadyJoined
            ? "You already tapped I want to join on this event."
            : "The event host can see your interest in My events.",
          variant: "success",
        });
      } catch (error) {
        console.error("[PostCard] event join", error);
        addToast({
          title: "Could not save your interest",
          description: error instanceof Error ? error.message : "Please try again.",
          variant: "error",
        });
      } finally {
        setEventJoinBusy(false);
      }
      return;
    }

    setChatOpening(true);
    try {
      await openCommunityContact({
        supabase,
        user,
        myRole: viewerProfile.role,
        targetUserId: post.author_id,
        targetRole: post.author?.role,
        navigate,
        addToast,
      });
    } finally {
      setChatOpening(false);
    }
  };
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [shareModalData, setShareModalData] = useState<ShareLinkModalData | null>(null);
  const [mediaCarouselIndex, setMediaCarouselIndex] = useState(0);
  const [showAllTagged, setShowAllTagged] = useState(false);
  const videoUnmutedByUser = globalVideoUnmuted;
  const serviceCategoryMeta = useMemo(
    () => feedPostServiceCategoryMeta(t, post),
    [post, t],
  );
  const postTypeId = feedPostTypeId(post);
  const isOwnOfferPost =
    postTypeId === "offer_service" && post.author_id === currentUserId;
  const rawMediaUrl = post.storage_path
    ? publicProfileMediaPublicUrl(post.storage_path)
    : null;
  const uploadedMediaUrl =
    post.media_type && rawMediaUrl
      ? post.media_type === "image"
        ? optimizedMediaUrl.hero(rawMediaUrl)
        : rawMediaUrl
      : null;
  const mediaPlaceholderUrl =
    post.media_type === "image" && rawMediaUrl
      ? optimizedMediaUrl.thumb(rawMediaUrl)
      : null;
  const fallbackCategoryMediaUrl =
    isolateFocusedPost &&
    !uploadedMediaUrl &&
    (post.source === "job_request" ||
      postTypeId === "request_help" ||
      postTypeId === "offer_service")
      ? categoryIllustrationSrc(serviceCategoryMeta?.iconId ?? serviceCategoryMeta?.id)
      : null;
  const mediaUrl = uploadedMediaUrl || fallbackCategoryMediaUrl;
  const effectiveMediaType = uploadedMediaUrl
    ? post.media_type
    : fallbackCategoryMediaUrl
      ? "image"
      : post.media_type;
  const cachedMediaRatio = isolateFocusedPost
    ? readCachedMediaRatio(rawMediaUrl, mediaUrl)
    : null;
  const [mediaOrientation, setMediaOrientation] = useState<
    "unknown" | "portrait" | "landscape"
  >(
    cachedMediaRatio == null
      ? "unknown"
      : cachedMediaRatio >= 1.05
        ? "landscape"
        : "portrait",
  );
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(
    cachedMediaRatio,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasMedia = Boolean(mediaUrl);
  const frameRatio =
    mediaAspectRatio ??
    (hasMedia
      ? effectiveMediaType === "video"
        ? 16 / 9
        : isolateFocusedPost
          ? 16 / 10
          : 4 / 3
      : null);
  const detailMediaSizing = false;

  const postMediaItems = useMemo(
    () =>
      post.source === "post" || post.source === "job_request"
        ? getProfilePostMediaItems(post)
        : [],
    [post],
  );
  const hasMultipleMedia = postMediaItems.length > 1;
  const activeCarouselItem = hasMultipleMedia ? postMediaItems[mediaCarouselIndex] : null;

  useEffect(() => {
    if (!isolateFocusedPost) return;
    for (const item of postMediaItems) {
      if (item.media_type !== "image") continue;
      const img = new Image();
      img.decoding = "async";
      img.src = optimizedMediaUrl.hero(publicProfileMediaPublicUrl(item.storage_path));
    }
  }, [isolateFocusedPost, postMediaItems]);

  useEffect(() => {
    setMediaCarouselIndex(0);
  }, [post.id]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !videoUnmutedByUser;
  }, [mediaCarouselIndex, videoUnmutedByUser, activeCarouselItem?.storage_path]);

  const canSaveAuthor =
    Boolean(currentUserId) && post.author_id !== currentUserId && !isJobRequest;
  const canSaveJobRequest =
    isJobRequest && Boolean(currentUserId) && post.author_id !== currentUserId;
  const canSavePost = post.source === "post" || post.source === "job_request";
  const { data: savedJobIds = new Set<string>() } = useJobRequestFavoriteIds(
    isJobRequest ? user?.id : undefined,
  );
  const { data: savedPostIds = new Set<string>() } = useProfilePostFavoriteIds(
    post.source === "post" ? user?.id : undefined,
  );
  const jobSaved = isJobRequest && savedJobIds.has(post.id);
  const postSaved = isJobRequest ? jobSaved : savedPostIds.has(post.id);
  const saveBusy = isJobRequest ? jobSaveBusy : postSaveBusy;

  useEffect(() => {
    if (!isJobRequest) return;
    let cancelled = false;
    void supabase
      .from("job_request_comments")
      .select("*", { count: "exact", head: true })
      .eq("job_request_id", post.id)
      .then(({ count }) => {
        if (!cancelled && count != null) setJobCommentCount(count);
      });
    return () => {
      cancelled = true;
    };
  }, [isJobRequest, post.id, commentsOpen]);

  useEffect(() => {
    const targetJobId = isJobRequest ? post.id : linkedJobRequestId;
    if (!targetJobId || !user?.id) {
      setJobAcceptedAt(null);
      return;
    }
    let cancelled = false;
    void supabase
      .from("job_confirmations")
      .select("job_id, created_at")
      .eq("freelancer_id", user.id)
      .eq("status", "available")
      .eq("job_id", targetJobId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setJobAcceptedAt(data?.created_at ? String(data.created_at) : null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isJobRequest, user?.id, post.id, linkedJobRequestId]);

  useEffect(() => {
    if (!canSaveAuthor || !currentUserId) {
      setAuthorSaved(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("profile_favorites")
        .select("favorite_user_id")
        .eq("user_id", currentUserId)
        .eq("favorite_user_id", post.author_id)
        .maybeSingle();
      if (!cancelled) setAuthorSaved(!!data);
    })();
    return () => {
      cancelled = true;
    };
  }, [canSaveAuthor, currentUserId, post.author_id]);

  const savedProfilesHref =
    viewerProfile?.role === "freelancer"
      ? "/freelancer/profile/saved"
      : "/client/profile/saved";

  function clearSaveNoticeTimer() {
    if (saveNoticeTimerRef.current) {
      clearTimeout(saveNoticeTimerRef.current);
      saveNoticeTimerRef.current = null;
    }
  }

  useEffect(() => {
    if (!saveNoticeOpen) {
      clearSaveNoticeTimer();
      return;
    }
    clearSaveNoticeTimer();
    saveNoticeTimerRef.current = setTimeout(() => {
      setSaveNoticeOpen(false);
      saveNoticeTimerRef.current = null;
    }, 4800);
    return () => {
      clearSaveNoticeTimer();
    };
  }, [saveNoticeOpen]);

  const videoMuteMediaClass =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45";

  const videoHeaderOverlayGradientClass =
    "absolute inset-x-0 top-0 h-[min(72%,18rem)] bg-gradient-to-b from-black/45 via-black/20 to-transparent";

  const isLandscape = mediaOrientation === "landscape";
  const isDiscover = appearance === "discover";
  const isProfile = appearance === "profile";
  const isPlainCard = Boolean(plainCard);
  const isGlobalFeed = Boolean(globalFeedLayout);
  const isVideoHeaderOverlay =
    !isGlobalFeed && hasMedia && post.media_type === "video";
  const cardPadX =
    isGlobalFeed
      ? cn("px-3 md:px-3.5", globalFeedMobileCardPadClass)
      : isDiscover || isPlainCard
        ? "px-2 md:px-4"
        : "max-md:px-1 px-4";
  const headerPadX = cn(cardPadX, "max-md:ps-1 max-md:pe-2");
  const headerRowClass = "flex items-start gap-2.5 max-md:gap-2 md:gap-3";
  const cardMarginX =
    isGlobalFeed ? "mx-0" : isDiscover || isPlainCard ? "mx-2 md:mx-4" : "mx-4";
  const isolateMediaAlignClass =
    "max-md:mx-0 max-md:w-full md:mx-3.5 md:w-[calc(100%-1.75rem)]";
  const mobileMediaInsetClass = isGlobalFeed
    ? isolateFocusedPost
      ? cn(isolateMediaAlignClass, "overflow-hidden rounded-2xl")
      : "max-md:mx-2 max-md:w-[calc(100%-1rem)] max-md:overflow-hidden max-md:rounded-2xl md:mx-3.5 md:w-[calc(100%-1.75rem)] md:overflow-hidden md:rounded-xl"
    : "max-md:mx-2 max-md:w-[calc(100%-1rem)] max-md:overflow-hidden max-md:rounded-2xl";
  // Height caps live on the media element so the box can shrink-wrap.
  // Fixed-height + object-cover was zooming flyers and clipping the sides.
  const mobileMediaMaxH = isGlobalFeed
    ? "max-md:max-h-[min(78dvh,46rem)]"
    : isDiscover
      ? "max-md:max-h-[min(76dvh,44rem)]"
      : isProfile
        ? "max-md:max-h-[min(78dvh,42rem)]"
        : "max-md:max-h-[min(90dvh,54rem)]";
  const desktopMediaMaxH = isGlobalFeed
    ? "md:max-h-[min(70vh,42rem)]"
    : isDiscover
      ? "md:max-h-[min(62vh,36rem)]"
      : isProfile
        ? "md:max-h-[min(68vh,40rem)]"
        : "md:max-h-[min(82vh,52rem)]";
  const mobileMediaBoxClass = cn(
    mobileMediaInsetClass,
    "flex w-full items-center justify-center",
    // Placeholder frame only until natural ratio is known (then box shrink-wraps the media).
    !mediaAspectRatio && !isolateFocusedPost && "aspect-[2/3]",
  );

  const desktopMediaBoxClass = cn(
    "md:flex md:w-full md:items-center md:justify-center md:overflow-hidden md:rounded-xl",
    !mediaAspectRatio && !isolateFocusedPost && "md:aspect-[3/4]",
  );
  // Multi-image carousel needs a definite height; single media shrink-wraps via the img max-height.
  const mediaBoxStyle: React.CSSProperties | undefined =
    hasMultipleMedia && mediaAspectRatio
      ? { aspectRatio: String(mediaAspectRatio) }
      : undefined;
  /** Full media visible — scale down to width/height caps, never cover-crop. */
  const mediaFitClass = cn(
    "h-auto w-auto max-w-full object-contain object-center",
    mobileMediaMaxH,
    desktopMediaMaxH,
  );
  const portraitMediaObjectClass = mediaFitClass;
  const landscapeMediaObjectClass = mediaFitClass;
  const mediaBoxBgClass = "bg-zinc-100 dark:bg-zinc-900";
  // Feed column is always full width so the header type badge aligns across post types.
  // Portrait media alone shrinks below the header.
  const desktopDiscoverFeedColumnClass = isDiscover
    ? isGlobalFeed
      ? "md:w-full md:max-w-none"
      : discoverWideLayout
      ? "md:w-full md:max-w-none"
      : "md:w-full md:max-w-[820px]"
    : null;
  const desktopDiscoverMediaColumnClass = isGlobalFeed
    ? // Keep global-feed media inset inside the wider card so desktop images/videos
      // do not touch or appear clipped against the right edge.
      "md:mx-3.5 md:w-[calc(100%-1.75rem)] md:max-w-none"
    : isDiscover && hasMedia
      ? discoverWideLayout
        ? "md:w-full md:max-w-none"
        : "md:w-full md:max-w-[820px]"
      : null;
  const mediaCap = isGlobalFeed ? "global" : isDiscover ? "discover" : isProfile ? "profile" : "default";
  // Single image/video: the frame matches the media. Portrait keeps a full-width
  // gray row so only the side bars show; landscape has no bars at all.
  const singleMediaShellClass = cn(
    "post-media-shell relative mt-0 flex items-start justify-center overflow-hidden",
    isolateFocusedPost ? "rounded-2xl" : "md:rounded-xl",
    mobileMediaInsetClass,
    desktopDiscoverMediaColumnClass,
    (fallbackCategoryMediaUrl || (frameRatio && (!mediaAspectRatio || !isLandscape))) &&
      mediaBoxBgClass,
  );
  const singleMediaFrameStyle: React.CSSProperties | undefined =
    !fallbackCategoryMediaUrl && frameRatio
      ? ({ ["--post-media-ratio" as string]: String(frameRatio) } as React.CSSProperties)
      : undefined;
  const singleMediaFillClass = fallbackCategoryMediaUrl
    ? "mx-auto h-full w-auto max-w-[360px] object-contain [mask-image:linear-gradient(to_right,transparent,black_16%,black_84%,transparent)]"
    : frameRatio
      ? isolateFocusedPost
        ? "h-full w-full object-contain"
        : "h-full w-full object-cover"
      : cn(
          "block h-auto w-full max-w-full object-contain object-center",
          mobileMediaMaxH,
          desktopMediaMaxH,
        );

  async function toggleLike() {
    if (!currentUserId) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    if (post.source === "availability") return;
    setLiking(true);
    try {
      if (post.source === "job_request") {
        if (post.liked_by_me) {
          const { error } = await supabase
            .from("job_request_likes")
            .delete()
            .eq("job_id", post.id)
            .eq("user_id", currentUserId);
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("job_request_likes")
            .upsert(
              { job_id: post.id, user_id: currentUserId },
              { onConflict: "job_id,user_id", ignoreDuplicates: true },
            );
          if (error) throw error;
        }
      } else if (post.liked_by_me) {
        const { error } = await supabase
          .from("profile_post_likes")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", currentUserId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("profile_post_likes")
          .upsert(
            { post_id: post.id, user_id: currentUserId },
            { onConflict: "post_id,user_id", ignoreDuplicates: true },
          );
        if (error) throw error;
      }
      onLikeToggle(post.id, !post.liked_by_me);
    } catch (e) {
      console.error("[PostCard] toggleLike", e);
      const description =
        e instanceof Error
          ? e.message
          : e && typeof e === "object" && "message" in e
            ? String((e as { message: unknown }).message)
            : "Please try again.";
      addToast({
        title: post.source === "job_request" ? "Could not like request" : "Could not like post",
        description,
        variant: "error",
      });
    } finally {
      setLiking(false);
    }
  }

  async function undoSavedProfile(e: React.MouseEvent) {
    e.stopPropagation();
    if (!currentUserId) return;
    clearSaveNoticeTimer();
    setSaveNoticeOpen(false);
    setFavoriteBusy(true);
    try {
      const { error } = await supabase
        .from("profile_favorites")
        .delete()
        .eq("user_id", currentUserId)
        .eq("favorite_user_id", post.author_id);
      if (error) throw error;
      setAuthorSaved(false);
      addToast({ title: "Removed from saved profiles", variant: "success" });
    } catch (err) {
      console.error("[PostCard] undoSavedProfile", err);
      addToast({ title: "Could not undo", variant: "error" });
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function toggleSaveAuthor(e: React.MouseEvent) {
    e.stopPropagation();
    if (!currentUserId) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    if (!canSaveAuthor) return;
    setFavoriteBusy(true);
    try {
      if (authorSaved) {
        clearSaveNoticeTimer();
        setSaveNoticeOpen(false);
        const { error } = await supabase
          .from("profile_favorites")
          .delete()
          .eq("user_id", currentUserId)
          .eq("favorite_user_id", post.author_id);
        if (error) throw error;
        setAuthorSaved(false);
        addToast({ title: "Removed from saved profiles", variant: "success" });
      } else {
        const { error } = await supabase.from("profile_favorites").insert({
          user_id: currentUserId,
          favorite_user_id: post.author_id,
        });
        if (error) throw error;
        setAuthorSaved(true);
        setSaveNoticeOpen(true);
      }
    } catch (err) {
      console.error("[PostCard] toggleSaveAuthor", err);
      addToast({ title: "Could not update", variant: "error" });
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function toggleSaveJobRequest(e?: { stopPropagation?: () => void }) {
    e?.stopPropagation?.();
    if (!currentUserId) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    setJobSaveBusy(true);
    try {
      await toggleJobRequestFavorite(currentUserId, post.id, jobSaved);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.jobRequestFavorites(currentUserId),
      });
      addToast({
        title: jobSaved ? "Removed from saved" : "Request saved",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Could not save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setJobSaveBusy(false);
    }
  }

  async function handleOverflowSave() {
    if (!currentUserId) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    if (isJobRequest) {
      await toggleSaveJobRequest();
      return;
    }
    if (post.source !== "post") return;
    const saved = savedPostIds.has(post.id);
    setPostSaveBusy(true);
    try {
      await toggleProfilePostFavorite(currentUserId, post.id, saved);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.profilePostSaves(currentUserId),
      });
      addToast({
        title: saved ? "Removed from saved" : "Post saved",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Could not save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setPostSaveBusy(false);
    }
  }

  async function handlePrimaryFeedAction(e: React.MouseEvent) {
    e.stopPropagation();
    if (isolateFocusedPost && isOwnOfferPost) {
      openEditPostPage();
      return;
    }
    if (
      linkedJobRequestId &&
      currentUserId === post.author_id
    ) {
      navigate(`/client/jobs/${encodeURIComponent(linkedJobRequestId)}/live`);
      return;
    }
    if (isAcceptableHelpRequest) {
      await handleJobRequestAccept(e);
      return;
    }
    await handleActionButtonClick(e);
  }

  async function handleJobRequestAccept(e: React.MouseEvent) {
    e.stopPropagation();
    if (!user?.id) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    if (!canActAsHelperOnJobRequest(viewerProfile)) {
      addToast({
        title: "Enable helper profile",
        description: "Turn on help mode to accept requests.",
        variant: "warning",
      });
      return;
    }
    const jobId = linkedJobRequestId;
    if (!jobId) return;
    setJobAccepting(true);
    try {
      await acceptOpenHelpRequest(jobId);
      setJobAcceptedAt(new Date().toISOString());
      void queryClient.invalidateQueries({
        queryKey: queryKeys.discoverOpenHelpRequests(user.id),
      });
      addToast({
        title: "Accepted",
        description: `Waiting for ${authorName}.`,
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Failed to accept",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setJobAccepting(false);
    }
  }

  async function handleDelete() {
    if (!currentUserId || post.source !== "post") return;
    setDeleting(true);
    try {
      const paths = allProfilePostStoragePaths(post);
      if (paths.length > 0) {
        await supabase.storage.from(PUBLIC_PROFILE_MEDIA_BUCKET).remove(paths);
      }
      const { error } = await supabase.from("profile_posts").delete().eq("id", post.id);
      if (error) throw error;
      addToast({ title: "Post deleted", variant: "success" });
      onDeleted(post.id);
    } catch (e) {
      addToast({ title: "Could not delete", variant: "error" });
    } finally {
      setDeleting(false);
    }
  }

  async function handleListingStatusToggle() {
    if (
      !currentUserId ||
      post.source !== "post" ||
      !listingStatusType ||
      !isProfile
    ) {
      return;
    }
    setListingStatusUpdating(true);
    try {
      const nextMetadata = {
        ...((post.post_metadata as Record<string, unknown> | null | undefined) ??
          {}),
      };
      if (isListingStatusActive) {
        delete nextMetadata.listing_status;
      } else {
        nextMetadata.listing_status = listingStatusType;
      }
      const { error } = await supabase
        .from("profile_posts")
        .update({ post_metadata: nextMetadata })
        .eq("id", post.id);
      if (error) throw error;
      addToast({
        title: isListingStatusActive
          ? t("feed.listingStatus.clear")
          : profilePostListingStatusLabel(t, listingStatusType),
        variant: "success",
      });
      onListingStatusChange(post.id, nextMetadata);
    } catch {
      addToast({ title: "Could not update status", variant: "error" });
    } finally {
      setListingStatusUpdating(false);
    }
  }

  const authorName = post.author?.full_name?.trim() || "User";
  const generatedCopy =
    post.source === "post" || post.source === "job_request"
      ? post.ai_generated_copy ?? null
      : null;
  const isGeneratedListing =
    post.source === "job_request" ||
    (post.source === "post" &&
      (post.post_type_id === "request_help" ||
        post.post_type_id === "offer_service"));
  const captionSource = isGeneratedListing
    ? listingUserNotes(
        post.caption,
        generatedCopy?.short_text,
        generatedCopy?.title,
        post.source === "job_request" ? post.row?.notes : null,
      )
    : preferredPostFreeText(post.caption, generatedCopy?.short_text);
  const effectiveCaption = captionSource;
  const captionLayout = effectiveCaption
    ? bidirectionalTextProps(effectiveCaption)
    : null;
  const isSource = post.source === "availability";
  const eventDateTimeLabel = useMemo(() => {
    if (post.source !== "post" || post.post_type_id !== "event" || !post.post_metadata) {
      return null;
    }
    return feedEventDateTimeLabel(t, i18n.language, post.post_metadata);
  }, [post, t, i18n.language]);

  const whenLabel = useMemo(() => {
    if (post.source === "job_request" && post.post_metadata?.timeframe) {
      return feedWhenLabel(t, post.post_metadata, post.created_at, i18n.language);
    }
    if (post.source !== "post" || !post.post_metadata) return null;
    if (post.post_type_id === "request_help" && post.post_metadata.timeframe) {
      return feedWhenLabel(t, post.post_metadata, post.created_at, i18n.language);
    }
    if (post.post_type_id === "event") {
      return eventDateTimeLabel;
    }
    return null;
  }, [post, t, i18n.language, eventDateTimeLabel]);

  const requestWhenTimeframe = useMemo(() => {
    if (post.source === "job_request") {
      return (post.post_metadata?.timeframe as string | null | undefined) ?? null;
    }
    if (post.source !== "post" || post.post_type_id !== "request_help") return null;
    return (post.post_metadata?.timeframe as string | null | undefined) ?? null;
  }, [post]);

  const whenExpired = useMemo(
    () => isRequestHelpWhenExpired(requestWhenTimeframe, post.created_at),
    [requestWhenTimeframe, post.created_at],
  );

  const feedPostTypeName =
    post.source === "post" || post.source === "job_request"
      ? post.post_types?.name
      : undefined;
  const listingStatusType =
    post.source === "post" ? listingStatusForPostType(postTypeId) : null;
  const activeListingStatus =
    post.source === "post" &&
    isProfilePostListingStatusActive(postTypeId, post.post_metadata)
      ? getProfilePostListingStatus(post.post_metadata)
      : null;
  const isListingStatusActive = activeListingStatus !== null;
  const postLocationRaw = useMemo(() => {
    const address = feedPostLocationAddress(post);
    if (!address) return null;
    return feedLocationDisplayLabel(t, address);
  }, [post, t]);

  const postLocationLine = useMemo(() => {
    if (!postLocationRaw) return null;
    return feedPostLocationLine(t, postLocationRaw, viewerLocation, post);
  }, [post, postLocationRaw, t, viewerLocation]);

  const listingMetadata =
    post.source === "availability" ? null : post.post_metadata;
  const listingLead = useMemo(() => {
    if (!isGeneratedListing) return "";
    const timeframe =
      typeof listingMetadata?.timeframe === "string"
        ? listingMetadata.timeframe
        : null;
    const customWhen =
      typeof listingMetadata?.custom_when === "string"
        ? listingMetadata.custom_when
        : null;
    const durationRaw =
      typeof listingMetadata?.time_duration === "string"
        ? listingMetadata.time_duration
        : null;
    const budgetVal =
      typeof listingMetadata?.budget === "number"
        ? listingMetadata.budget
        : typeof listingMetadata?.rate === "number"
          ? listingMetadata.rate
          : typeof listingMetadata?.rate === "string" && listingMetadata.rate.trim()
            ? Number(listingMetadata.rate)
            : typeof listingMetadata?.budget === "string" && listingMetadata.budget.trim()
              ? Number(listingMetadata.budget)
              : null;
    const rateType =
      typeof listingMetadata?.rate_type === "string"
        ? listingMetadata.rate_type
        : null;
    const budget =
      budgetVal != null
        ? `₪${budgetVal}${rateType === "per_hour" ? "/hr" : ""}`
        : null;
    return localizedListingBody(t, {
      kind: postTypeId === "offer_service" ? "offer" : "request",
      categoryId: serviceCategoryMeta?.id ?? null,
      categoryLabel: serviceCategoryMeta?.label ?? "",
      when:
        postTypeId === "offer_service"
          ? ""
          : listingWhenLabel(t, timeframe, customWhen),
      location: feedLocationDisplayLabel(
        t,
        listingCityPart(feedPostLocationAddress(post)),
      ),
      duration: listingDurationLabel(t, durationRaw),
      budget,
    });
  }, [
    isGeneratedListing,
    listingMetadata,
    postTypeId,
    serviceCategoryMeta,
    t,
  ]);

  const postTitle = useMemo(
    () => feedPostTitle(t, post, generatedCopy, serviceCategoryMeta?.label),
    [generatedCopy, post, serviceCategoryMeta?.label, t],
  );

  const postDescription = useMemo(
    () =>
      feedPostDescription(
        isGeneratedListing ? null : generatedCopy,
        effectiveCaption,
        postTitle,
      ),
    [effectiveCaption, generatedCopy, isGeneratedListing, postTitle],
  );

  async function handleShare() {
    if (post.source !== "post" && post.source !== "job_request") return;

    const shareTitle =
      postTitle ||
      effectiveCaption ||
      (post.source === "job_request" ? "Help request on tebnu" : "Post on tebnu");
    const shareBody = postDescription || effectiveCaption;

    const payload =
      post.source === "job_request"
        ? buildJobRequestSharePayload({
            jobId: post.id,
            authorName,
            caption: effectiveCaption,
            title: shareTitle,
            body: shareBody,
          })
        : buildProfilePostSharePayloadSync({
            postId: post.id,
            authorName,
            caption: post.caption,
            title: shareTitle,
            body: shareBody,
            mediaUrl,
            mediaType: post.media_type,
          });

    let sharedViaNative = false;
    if (isTouchMobileShareEnvironment()) {
      const native = await shareViaNativeSheet(payload);
      if (native === "cancelled") return;
      sharedViaNative = native === "shared";
    }

    if (!sharedViaNative) {
      const copied = await copyTextToClipboard(payload.url);
      setShareModalData({
        ...payload,
        autoCopied: copied,
        preview: {
          imageUrl: mediaUrl,
          eyebrow:
            post.source === "job_request"
              ? t("share.requestEyebrow", { defaultValue: "Request" })
              : postTypeId === "offer_service"
                ? t("share.offerEyebrow", { defaultValue: "Offer" })
                : t("share.postEyebrow", { defaultValue: "Post" }),
          title: shareTitle,
          subtitle: shareBody,
        },
      });
      if (copied) {
        addToast({
          title: "Link copied",
          description:
            post.source === "job_request"
              ? "Paste anywhere to share this request."
              : "Paste anywhere to share this post.",
          variant: "success",
        });
      }
      return;
    }

    await recordPostShare();
  }

  async function recordPostShare() {
    if (!currentUserId) return;
    if (post.source === "job_request") {
      const { error } = await supabase.from("job_request_shares").insert({
        job_id: post.id,
        user_id: currentUserId,
      });
      if (error) {
        console.error("[PostCard] job_request_shares insert", error);
        return;
      }
      void refreshPostShareStats(post.id, "job_request");
      return;
    }
    if (post.source !== "post") return;
    const { error } = await supabase.from("profile_post_shares").insert({
      post_id: post.id,
      user_id: currentUserId,
    });
    if (error) {
      console.error("[PostCard] profile_post_shares insert", error);
      return;
    }
    void refreshPostShareStats(post.id, "post");
  }

  const globalTextOnlyBody = useMemo(() => {
    const fullCaption = effectiveCaption.trim();
    if (
      fullCaption &&
      (!postTitle || fullCaption.toLowerCase() !== postTitle.toLowerCase())
    ) {
      return fullCaption;
    }
    return postDescription;
  }, [effectiveCaption, postDescription, postTitle]);

  const globalFeedContentLayout = useMemo(() => {
    const text = postDescription || postTitle || effectiveCaption;
    return text ? bidirectionalTextProps(text) : null;
  }, [postDescription, postTitle, effectiveCaption]);

  const pickupRoute = useMemo(() => feedPostPickupRoute(post), [post]);

  const isolatedDetails = useMemo(() => {
    if (!isolateFocusedPost) return [];
    const meta =
      post.source === "availability" ? null : (post.post_metadata ?? null);
    return isolatedFeedDetailRows({
      source: post.source,
      postTypeId,
      metadata: meta,
      caption: effectiveCaption || post.caption,
      row: post.source === "job_request" ? post.row : undefined,
      locationLine: postLocationLine,
      whenLabel,
      pickupRoute,
      rateTypeLabel: feedRateTypeLabel(
        t,
        typeof meta?.rate_type === "string" ? meta.rate_type : null,
      ),
    });
  }, [
    isolateFocusedPost,
    post,
    postTypeId,
    postLocationLine,
    whenLabel,
    pickupRoute,
    t,
    effectiveCaption,
  ]);

  const isolatedTaskText = isGeneratedListing
    ? isolatedDetails.find((d) => d.kind === "task")?.value ?? null
    : null;

  const translateContentKind =
    post.source === "job_request" ? "job_request" : "profile_post";
  const postTranslation = useContentTranslation({
    contentKind: translateContentKind,
    contentId: post.id,
    title: isGeneratedListing ? isolatedTaskText : postTitle,
    body: effectiveCaption || null,
    enabled: post.source === "post" || post.source === "job_request",
    autoTranslate: Boolean(
      isGeneratedListing && (effectiveCaption.trim() || isolatedTaskText),
    ),
    precomputed:
      post.source === "post" && (!isGeneratedListing || Boolean(effectiveCaption.trim()))
        ? precomputedFromProfilePostOverlay(post.translation_overlay)
        : null,
  });
  const communityFallbackTitle = (() => {
    if (postTypeId !== "community") return null;
    const metadataTitle =
      post.source === "post" && typeof post.post_metadata?.title === "string"
        ? post.post_metadata.title.trim()
        : "";
    if (metadataTitle) return metadataTitle;
    const text = effectiveCaption.trim();
    if (!text) return null;
    const firstLine = text.split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";
    if (firstLine.length <= 100) return firstLine;
    const firstSentence = firstLine.match(/^.{1,100}?[.!?](?:\s|$)/)?.[0]?.trim();
    return firstSentence || `${firstLine.slice(0, 97).trimEnd()}…`;
  })();
  const displayPostTitle = isGeneratedListing
    ? postTitle
    : postTranslation.displayTitle ?? postTitle ?? communityFallbackTitle;
  const translatedNotes =
    postTranslation.displayBody ??
    (globalTextOnlyBody || effectiveCaption || postDescription);
  const displayTextOnlyBody = isGeneratedListing
    ? joinListingLeadAndNotes(listingLead, translatedNotes)
    : translatedNotes;
  const rawDisplayPostDescription = isGeneratedListing
    ? joinListingLeadAndNotes(
        listingLead,
        postTranslation.displayBody ?? (effectiveCaption.trim() ? effectiveCaption : null),
      )
    : postTranslation.displayBody ??
      (effectiveCaption.trim() ? effectiveCaption : postDescription);
  const displayPostDescription = (() => {
    if (!rawDisplayPostDescription || !displayPostTitle) {
      return rawDisplayPostDescription;
    }
    // On the isolated detail page keep the full free-text body.
    if (isolateFocusedPost) return rawDisplayPostDescription;
    const lines = rawDisplayPostDescription.split(/\r?\n/);
    if (
      lines[0]?.trim().toLocaleLowerCase() ===
      displayPostTitle.trim().toLocaleLowerCase()
    ) {
      return lines.slice(1).join("\n").trim() || null;
    }
    if (
      rawDisplayPostDescription
        .trimStart()
        .toLocaleLowerCase()
        .startsWith(displayPostTitle.trim().toLocaleLowerCase())
    ) {
      return rawDisplayPostDescription
        .trimStart()
        .slice(displayPostTitle.trim().length)
        .trimStart() || null;
    }
    return rawDisplayPostDescription;
  })();
  const displayPostTitleLayout = useMemo(
    () => (displayPostTitle ? bidirectionalTextProps(displayPostTitle) : null),
    [displayPostTitle],
  );

  const authorFirstName = authorName.split(" ")[0] || authorName;

  const globalFeedCtaText = useMemo(
    () => {
      if (linkedJobRequestId && currentUserId === post.author_id) {
        return t("feed.global.viewRequest");
      }
      if (
        isolateFocusedPost &&
        (isJobRequest || postTypeId === "request_help")
      ) {
        return jobAcceptedAt
          ? "Pending confirmation"
          : t("feed.accept", { defaultValue: "Accept" });
      }
      if (isolateFocusedPost && isOwnOfferPost) {
        return t("offerPost.edit", { defaultValue: "Edit" });
      }
      return globalFeedCtaLabel(t, {
        isJobRequest,
        jobAcceptedAt,
        postTypeId,
        authorFirstName,
        isOwnEventPost,
        eventJoinStatus,
      });
    },
    [
      authorFirstName,
      currentUserId,
      eventJoinStatus,
      isolateFocusedPost,
      isJobRequest,
      isOwnEventPost,
      isOwnOfferPost,
      jobAcceptedAt,
      linkedJobRequestId,
      post.author_id,
      postTypeId,
      t,
    ],
  );

  const isGlobalTextOnlyCard =
    isGlobalFeed &&
    !hasMedia &&
    !pickupRoute &&
    (isJobRequest ||
      postTypeId === "request_help" ||
      postTypeId === "offer_service" ||
      postTypeId === "event");

  const canOpenInReelsViewer = isReelsViewerPost(post as ReelFeedPost);

  const ISOLATED_DETAIL_LABELS: Record<string, string> = {
    location: "Location",
    from: "From",
    to: "To",
    when: "When",
    schedule: "Schedule",
    duration: "Duration",
    shift: "Shift",
    careType: "Care type",
    frequency: "Frequency",
    budget: "Budget",
    rate: "Rate",
    availability: "Availability",
    people: "People",
    kids: "Children",
    task: "Task",
    notes: "Notes",
  };

  function isolatedDetailLabel(kind: string, key: string): string {
    if (ISOLATED_DETAIL_LABELS[kind]) {
      return t(`postDetail.labels.${kind}`, {
        defaultValue: ISOLATED_DETAIL_LABELS[kind],
      });
    }
    return key.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  }

  function renderGlobalMetadataLines(
    includeJobRequestBudget: boolean,
    omitWhen = false,
    onLightGlass = false,
  ) {
    const mute = onLightGlass ? "text-zinc-600" : "text-muted-foreground";
    const ink = onLightGlass ? "text-zinc-900" : undefined;
    if (isolateFocusedPost) {
      const isEventOrCommunity = postTypeId === "event" || postTypeId === "community";
      const placeKinds = new Set(["location", "when", "schedule"]);
      const visible = isolatedDetails.filter((item) => !omitWhen || item.kind !== "when");
      const placeItems = isEventOrCommunity
        ? visible.filter((item) => placeKinds.has(item.kind))
        : [];
      if (
        postTypeId === "community" &&
        !placeItems.some((item) => item.kind === "when" || item.kind === "schedule") &&
        post.created_at
      ) {
        const postedAt = new Date(post.created_at);
        if (!Number.isNaN(postedAt.getTime())) {
          placeItems.push({
            key: "posted",
            kind: "when",
            value: format(postedAt, "MMM d, yyyy, h:mm a", {
              locale: dateFnsLocaleFor(i18n.language),
            }),
          });
        }
      }
      const rest = visible
        .filter(
          (item) =>
            !(isEventOrCommunity && placeKinds.has(item.kind)) &&
            !((postTypeId === "request_help" || isJobRequest) && item.kind === "schedule") &&
            item.kind !== "rate",
        )
        .sort((a, b) => (a.kind === "task" ? 1 : 0) - (b.kind === "task" ? 1 : 0));
      return (
        <>
          {placeItems.length > 0 || rest.length > 0 ? (
            <p className="col-span-2 text-sm font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t("common.moreDetails", { defaultValue: "More details" })}
            </p>
          ) : null}
          {placeItems.map((item) => (
            <div key={item.key} className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5", ink)}>
              <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {isolatedDetailLabel(item.kind, item.key)}:
              </span>
              <span className="min-w-0 break-words text-[15px] font-semibold leading-snug sm:text-[16px]">
                {item.value}
              </span>
            </div>
          ))}
          {rest.map((item) => (
            <div
              key={item.key}
              className={cn(
                "flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5",
                ink,
                (item.kind === "notes" || item.kind === "task") && "col-span-2",
                item.kind === "budget" &&
                  (onLightGlass ? "text-orange-700" : requestPostBudgetTextClass),
                item.kind === "rate" &&
                  (onLightGlass ? "text-emerald-700" : "text-emerald-600 dark:text-emerald-400"),
                item.kind === "when" && whenExpired && mute,
              )}
            >
              <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {isolatedDetailLabel(item.kind, item.key)}:
              </span>
              {item.kind === "task" ? (
                <div className="flex min-w-0 flex-wrap gap-1.5">
                  {(isGeneratedListing
                    ? postTranslation.displayTitle ?? item.value
                    : item.value
                  )
                    .split(/[,\u2022·]+/)
                    .map((part) => part.trim())
                    .filter(Boolean)
                    .map((part, idx) => (
                      <span
                        key={`${part}-${idx}`}
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[13px] font-semibold leading-snug",
                          onLightGlass
                            ? "border-black/10 bg-white/80 text-zinc-900"
                            : "border-zinc-200/80 bg-white text-zinc-800 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-100",
                        )}
                      >
                        <span
                          className={cn(
                            "me-0.5 font-bold",
                            postTypeId === "request_help" || isJobRequest
                              ? "text-orange-600 dark:text-orange-400"
                              : "text-emerald-600 dark:text-emerald-400",
                          )}
                          aria-hidden
                        >
                          #
                        </span>
                        {part}
                      </span>
                    ))}
                </div>
              ) : (
                <span
                  className={cn(
                    "min-w-0 text-[15px] font-semibold leading-snug sm:text-[16px]",
                    item.kind === "notes" && "whitespace-pre-wrap",
                    whenExpired && item.kind === "when" && "font-bold",
                  )}
                >
                  {item.kind === "notes"
                    ? postTranslation.displayBody ?? item.value
                    : item.kind === "when" && item.value.trim().toLowerCase() === "now"
                      ? t("postDetail.whenNow", { defaultValue: "Now" })
                      : item.value}
                </span>
              )}
            </div>
          ))}
        </>
      );
    }
    const placeParts = [
      postLocationLine
        ? { key: "location", value: postLocationLine, expired: false }
        : null,
      whenLabel && !omitWhen
        ? { key: "when", value: whenLabel, expired: whenExpired }
        : null,
    ].filter((item): item is { key: string; value: string; expired: boolean } => item != null);
    return (
      <>
        {placeParts.length > 0 ? (
          <div className={cn("col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", ink)}>
            {placeParts.map((item, index) => (
              <span
                key={item.key}
                className={cn(
                  "inline-flex min-w-0 items-center",
                  item.expired && cn("font-bold", mute),
                )}
              >
                {index > 0 ? (
                  <span aria-hidden className="me-2 text-muted-foreground">
                    ·
                  </span>
                ) : null}
                <span className="min-w-0 break-words">{item.value}</span>
              </span>
            ))}
          </div>
        ) : null}
        {post.source === "post" &&
        post.post_type_id === "request_help" &&
        post.post_metadata?.budget ? (
          <div
            className={cn(
              "flex min-w-0 items-center gap-2",
              onLightGlass ? "text-orange-700" : requestPostBudgetTextClass,
            )}
          >
            <Coins className="h-5 w-5 shrink-0" />
            <span>
              ₪{post.post_metadata.budget}{" "}
              <span className={mute}>
                {feedRateTypeLabel(t, post.post_metadata.rate_type)}
              </span>
            </span>
          </div>
        ) : null}
        {includeJobRequestBudget && isJobRequest && post.post_metadata?.budget ? (
          <div
            className={cn(
              "flex min-w-0 items-center gap-2",
              onLightGlass ? "text-orange-700" : requestPostBudgetTextClass,
            )}
          >
            <Coins className="h-5 w-5 shrink-0" />
            <span>
              ₪{post.post_metadata.budget}{" "}
              <span className={mute}>
                {feedRateTypeLabel(t, post.post_metadata.rate_type)}
              </span>
            </span>
          </div>
        ) : null}
        {post.source === "post" &&
        post.post_type_id === "offer_service" &&
        Number(post.post_metadata?.rate) > 0 ? (
          <div
            className={cn(
              "flex min-w-0 items-center gap-2",
              onLightGlass ? "text-emerald-700" : "text-emerald-600 dark:text-emerald-400",
            )}
          >
            <Coins className="h-5 w-5 shrink-0" />
            <span>
              ₪{post.post_metadata.rate}{" "}
              <span className={mute}>
                {feedRateTypeLabel(t, post.post_metadata.rate_type)}
              </span>
            </span>
          </div>
        ) : null}
        {isEventPost && eventHelpersNeeded != null ? (
          <div className={cn("flex min-w-0 items-center gap-2", ink)}>
            <Users className={cn("h-5 w-5 shrink-0", mute)} />
            <span>
              {t("feed.event.helpersBadge", {
                accepted: eventAcceptedHelpers,
                needed: eventHelpersNeeded,
              })}
            </span>
          </div>
        ) : null}
      </>
    );
  }

  const canOpenPostDetail =
    post.source === "post" || post.source === "job_request";

  function openPostFromCard() {
    if (isolateFocusedPost) return;
    if (isGlobalFeed && canOpenPostDetail) {
      if (post.source === "post") {
        queryClient.setQueryData(queryKeys.profilePostCore(post.id), post);
      }
      navigate(
        post.source === "job_request"
          ? isolatedOpenRequestPath(post.id)
          : isolatedOfferPostPath(post.id),
      );
      return;
    }
    if (!canOpenInReelsViewer) return;
    onOpenMediaReels(post.id);
  }

  function openEditPostPage() {
    if (post.source === "job_request") {
      navigate(editOpenRequestPath(post.id));
      return;
    }
    if (post.source === "post") {
      navigate(editProfilePostPath(post.id));
    }
  }

  const canShowOwnerMenu =
    Boolean(currentUserId) &&
    currentUserId === post.author_id &&
    (post.source === "post" || post.source === "job_request");
  const canSharePost = post.source === "post" || post.source === "job_request";
  const canReportPost =
    (post.source === "post" || post.source === "job_request") &&
    currentUserId !== post.author_id;

  function openReportDialog() {
    if (!currentUserId) {
      openGuestAuthPrompt({ variant: "engage" });
      return;
    }
    setReportOpen(true);
  }

  function handleCardClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!isGlobalFeed || !canOpenPostDetail || isolateFocusedPost) return;
    const target = e.target;
    if (!(target instanceof Element)) return;
    if (
      target.closest(
        "a, button, input, textarea, select, video, [data-feed-interactive]",
      )
    ) {
      return;
    }
    openPostFromCard();
  }

  function toggleInlineVideoMute(e: React.MouseEvent) {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !el.muted;
    onGlobalVideoUnmutedChange(!nextMuted);
    el.muted = nextMuted;
    if (!nextMuted) {
      const p = el.play();
      if (p && typeof (p as Promise<void>).catch === "function") {
        (p as Promise<void>).catch(() => {
          /* ignore */
        });
      }
    }
  }
  const postedLabel = useMemo(
    () =>
      formatDistanceToNow(new Date(post.created_at), {
        addSuffix: true,
        locale: dateFnsLocaleFor(i18n.language),
      }),
    [post.created_at, i18n.language],
  );

  const postDetailHref =
    post.source === "job_request"
      ? `/requests/${encodeURIComponent(post.id)}`
      : isolatedOfferPostPath(post.id);

  const postedTimeNode =
    isGlobalFeed && canOpenPostDetail && !isolateFocusedPost ? (
      <Link
        to={postDetailHref}
        onClick={(e) => {
          e.stopPropagation();
          if (post.source === "post") {
            queryClient.setQueryData(queryKeys.profilePostCore(post.id), post);
          }
        }}
        className="hover:underline"
      >
        <time className="tabular-nums">{postedLabel}</time>
      </Link>
    ) : (
      <time className="tabular-nums">{postedLabel}</time>
    );

  useEffect(() => {
    if (!mediaUrl || post.media_type !== "video") return;
    const el = videoRef.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        // Play whenever any part is visible; pause only once scrolled past (not intersecting).
        // Avoids stopping mid-scroll while the card is still on screen; `loop` keeps playback continuous in view.
        if (entry.isIntersecting) {
          if (!videoUnmutedByUser) el.muted = true;
          const p = el.play();
          if (p && typeof (p as Promise<void>).catch === "function") {
            (p as Promise<void>).catch(() => {
              // Autoplay can be blocked; ignore.
            });
          }
        } else {
          try {
            el.pause();
          } catch {
            /* ignore */
          }
        }
      },
      { threshold: [0, 0.05, 0.15, 0.35, 0.55, 0.75, 1] },
    );

    obs.observe(el);
    return () => {
      obs.disconnect();
    };
  }, [mediaUrl, post.media_type, videoUnmutedByUser]);

  function renderEngagementRow(overlayOnMedia = false) {
    const pinEngagementToMobileBottom = false;
    const engagementUnderMedia =
      isGlobalFeed && !pinEngagementToMobileBottom;
    const btnPad = overlayOnMedia
      ? "py-1.5"
      : isGlobalFeed
      ? pinEngagementToMobileBottom
        ? "py-2 md:py-2.5"
        : engagementUnderMedia
          ? "py-1.5"
          : "py-2 md:py-1"
      : hasMedia
        ? isProfile
          ? "py-1.5"
          : "py-2"
        : isProfile
          ? "py-2.5"
          : "py-3";
    const iconClass = overlayOnMedia
      ? "h-4 w-4"
      : isGlobalFeed
      ? pinEngagementToMobileBottom
        ? "h-5 w-5 md:h-6 md:w-6"
        : engagementUnderMedia
          ? "h-6 w-6"
          : "h-5 w-5 md:h-4 md:w-4"
      : "h-6 w-6 md:h-7 md:w-7";
    const engagementTextClass = overlayOnMedia
      ? "text-xs font-bold"
      : isGlobalFeed
      ? pinEngagementToMobileBottom
        ? "text-[13px] font-bold md:text-[15px]"
        : engagementUnderMedia
          ? "text-[15px] font-semibold"
          : "text-[13px] font-bold md:text-[12.5px] md:font-semibold"
      : "text-[15px] font-semibold md:text-[17px]";
    const engagementBtnPx = overlayOnMedia
      ? "px-3"
      : isGlobalFeed
      ? pinEngagementToMobileBottom
        ? "px-2.5 md:px-3"
        : engagementUnderMedia
          ? "px-2.5"
          : "px-2.5 md:px-2"
      : "px-3 md:px-3.5";
    const engagementGapClass = overlayOnMedia
      ? "gap-1.5"
      : isGlobalFeed && !pinEngagementToMobileBottom ? "gap-1.5 md:gap-1" : "gap-1.5 md:gap-2";
    const engagementLabelClass = isolateFocusedPost
      ? "inline text-[10px] font-medium leading-none md:text-[13px]"
      : "hidden md:inline";
    const iconStrokeWidth = isolateFocusedPost && !overlayOnMedia ? 1.75 : 2.75;
    const engagementDisabled = post.source === "availability";
    // Idle engagement icons: black in light mode, white in dark mode (or frosted pill on media).
    const engagementIdleClass = overlayOnMedia
      ? "bg-white/90 text-zinc-900 shadow-sm ring-1 ring-black/[0.08] backdrop-blur-md hover:bg-white dark:bg-zinc-900/80 dark:text-white dark:ring-white/15 dark:hover:bg-zinc-900"
      : "text-zinc-900 hover:bg-black/5 dark:text-white dark:hover:bg-white/10";
    const row = (
      <div
        onClick={overlayOnMedia ? (e) => e.stopPropagation() : undefined}
        className={cn(
          overlayOnMedia
            ? "pointer-events-auto absolute top-3 end-3 z-[9] flex flex-wrap items-center justify-end gap-1.5"
            : isolateFocusedPost
              ? "flex w-fit flex-row items-center justify-center gap-4 rounded-full border border-zinc-200/85 bg-zinc-50/95 px-4 py-1.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/85 md:gap-1.5 md:px-2 md:py-1.5"
              : "flex items-center justify-between",
          overlayOnMedia
            ? undefined
            : pinEngagementToMobileBottom
            ? cn(
                "fixed inset-x-0 bottom-0 z-[80] mt-0 border-0 px-2 pt-1.5",
                "bg-white pb-[max(0.45rem,var(--app-safe-bottom,env(safe-area-inset-bottom,0px)))]",
                "dark:bg-[#181b1f]",
              )
            : isGlobalFeed
            ? cn(
                isolateFocusedPost
                  ? "max-md:mx-auto md:ms-3.5 mt-3"
                  : cardPadX,
                engagementUnderMedia
                  ? isolateFocusedPost
                    ? "mt-3 pb-0 pt-0"
                    : !hasMedia
                      ? "mt-3 pb-3 pt-1"
                      : "mt-0 pb-1 pt-0.5"
                  : "mt-1 pb-3.5 pt-2",
                !isolateFocusedPost && globalFeedMobileEngagementRowClassForMedia(hasMedia),
              )
            : cn("mt-1.5 bg-transparent", cardMarginX, isProfile ? "pb-3 pt-0" : "pb-3.5 pt-0"),
        )}
      >
        <div
          className={cn(
            "flex items-center",
            overlayOnMedia ? "gap-1.5" : isolateFocusedPost ? "gap-4 md:gap-1" : "gap-0",
          )}
        >
          {!hidePostLikeButton ? (
            <button
              type="button"
              disabled={liking || engagementDisabled}
              onClick={() => void toggleLike()}
              className={cn(
                "flex items-center rounded-full transition-all",
                engagementGapClass,
                engagementTextClass,
                engagementBtnPx,
                btnPad,
                isolateFocusedPost && !overlayOnMedia && "h-12 w-14 flex-col justify-center gap-1 px-0 py-0 md:h-9 md:w-auto md:flex-row md:gap-1.5 md:px-3",
                post.liked_by_me
                  ? overlayOnMedia
                    ? "bg-rose-500/90 text-white shadow-sm ring-1 ring-white/25 backdrop-blur-md"
                    : "text-rose-500"
                  : cn(engagementIdleClass, !overlayOnMedia && "hover:text-rose-500 dark:hover:text-rose-400"),
                (liking || engagementDisabled) && "pointer-events-none opacity-50",
              )}
              aria-label={post.liked_by_me ? "Unlike" : "Like"}
            >
              {isolateFocusedPost && !overlayOnMedia ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <Heart
                      className={cn(iconClass, "transition-transform", post.liked_by_me && "scale-110 fill-rose-500")}
                      strokeWidth={iconStrokeWidth}
                    />
                    {post.like_count > 0 ? (
                      <span className="text-[13px] font-bold leading-none tabular-nums md:text-[14px]">
                        {post.like_count}
                      </span>
                    ) : null}
                  </span>
                  <span className={engagementLabelClass}>
                    {t("feed.global.like", { defaultValue: "Like" })}
                  </span>
                </>
              ) : (
                <>
                  <Heart
                    className={cn(iconClass, "transition-transform", post.liked_by_me && "scale-110 fill-rose-500")}
                    strokeWidth={iconStrokeWidth}
                  />
                  {post.like_count > 0 ? (
                    <span className="min-w-[1ch] tabular-nums">{post.like_count}</span>
                  ) : null}
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className={cn(
              "flex items-center rounded-full transition-colors",
              engagementGapClass,
              engagementIdleClass,
              "hover:text-orange-600 dark:hover:text-orange-400",
              engagementTextClass,
              engagementBtnPx,
              btnPad,
              isolateFocusedPost && !overlayOnMedia && "h-12 w-14 flex-col justify-center gap-1 px-0 py-0 md:h-9 md:w-auto md:flex-row md:gap-1.5 md:px-3",
            )}
            aria-label="Comments"
          >
            {isolateFocusedPost && !overlayOnMedia ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className={iconClass} strokeWidth={iconStrokeWidth} />
                  {(isJobRequest ? jobCommentCount : commentCount) > 0 ? (
                    <span className="text-[13px] font-bold leading-none tabular-nums md:text-[14px]">
                      {isJobRequest ? jobCommentCount : commentCount}
                    </span>
                  ) : null}
                </span>
                <span className={engagementLabelClass}>{t("feed.global.comment")}</span>
              </>
            ) : (
              <>
                <MessageCircle className={iconClass} strokeWidth={iconStrokeWidth} />
                {isGlobalFeed ? (
                  <>
                    <span className={engagementLabelClass}>{t("feed.global.comment")}</span>
                    {(isJobRequest ? jobCommentCount : commentCount) > 0 && (
                      <span className="min-w-[1ch] tabular-nums">
                        {isJobRequest ? jobCommentCount : commentCount}
                      </span>
                    )}
                  </>
                ) : (isJobRequest ? jobCommentCount : commentCount) > 0 ? (
                  <span className="min-w-[1ch] tabular-nums">
                    {isJobRequest ? jobCommentCount : commentCount}
                  </span>
                ) : null}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            title={
              post.source === "post"
                ? `${post.share_click_count} share taps · ${post.share_distinct_user_count} people`
                : undefined
            }
            className={cn(
              "flex items-center rounded-full transition-colors",
              engagementGapClass,
              engagementIdleClass,
              "hover:text-orange-600 dark:hover:text-orange-400",
              engagementTextClass,
              engagementBtnPx,
              btnPad,
              isolateFocusedPost && !overlayOnMedia && "h-12 w-14 flex-col justify-center gap-1 px-0 py-0 md:h-9 md:w-auto md:flex-row md:gap-1.5 md:px-3",
            )}
            aria-label="Share"
          >
            {isolateFocusedPost && !overlayOnMedia ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <Send className={iconClass} strokeWidth={iconStrokeWidth} />
                  {post.share_click_count > 0 ? (
                    <span className="text-[13px] font-bold leading-none tabular-nums md:text-[14px]">
                      {post.share_click_count}
                    </span>
                  ) : null}
                </span>
                <span className={engagementLabelClass}>{t("feed.global.share")}</span>
              </>
            ) : (
              <>
                <Send className={iconClass} strokeWidth={iconStrokeWidth} />
                {isGlobalFeed ? (
                  <>
                    <span className={engagementLabelClass}>{t("feed.global.share")}</span>
                    {post.share_click_count > 0 && (
                      <span className="min-w-[1ch] tabular-nums">
                        {post.share_click_count}
                      </span>
                    )}
                  </>
                ) : post.share_click_count > 0 ? (
                  <span className="min-w-[1ch] tabular-nums">{post.share_click_count}</span>
                ) : null}
              </>
            )}
          </button>
        </div>

        <div className={cn("flex shrink-0 items-center gap-2", isolateFocusedPost && !overlayOnMedia && "gap-4 md:gap-1")}>
        {isolateFocusedPost && !overlayOnMedia && (canSaveJobRequest || canSaveAuthor) ? (
          <span className="mx-0.5 block h-5 w-px bg-zinc-200 dark:bg-white/15" aria-hidden />
        ) : null}
        {canSaveJobRequest ? (
          <button
            type="button"
            disabled={jobSaveBusy}
            onClick={(e) => {
              e.stopPropagation();
              void toggleSaveJobRequest(e);
            }}
            title={jobSaved ? "Remove from saved requests" : "Save request"}
            aria-label={jobSaved ? "Remove from saved requests" : "Save request"}
            aria-pressed={jobSaved}
            className={cn(
              "flex items-center rounded-full transition-colors",
              engagementGapClass,
              engagementTextClass,
              engagementBtnPx,
              btnPad,
              isolateFocusedPost && !overlayOnMedia && "h-12 w-14 flex-col justify-center gap-1 px-0 py-0 md:h-9 md:w-auto md:flex-row md:gap-1.5 md:px-3",
              jobSaved
                ? overlayOnMedia
                  ? "bg-amber-500/90 text-white shadow-sm ring-1 ring-white/25 backdrop-blur-md"
                  : "text-amber-600 hover:text-amber-700 dark:text-amber-400"
                : cn(engagementIdleClass, !overlayOnMedia && "hover:text-orange-600 dark:hover:text-orange-400"),
            )}
          >
            {jobSaveBusy ? (
              <Loader2 className={cn(iconClass, "animate-spin")} aria-hidden />
            ) : (
              <Bookmark
                className={cn(
                  iconClass,
                  jobSaved && "fill-amber-500 text-amber-700 dark:fill-amber-400 dark:text-amber-200",
                )}
                strokeWidth={jobSaved ? 0 : iconStrokeWidth}
                aria-hidden
              />
            )}
            {isGlobalFeed ? (
              <span className={engagementLabelClass}>{t("feed.global.save")}</span>
            ) : null}
          </button>
        ) : null}
        {canSaveAuthor ? (
          <button
            type="button"
            disabled={favoriteBusy}
            onClick={(e) => {
              e.stopPropagation();
              void toggleSaveAuthor(e);
            }}
            title={authorSaved ? "Remove from saved profiles" : "Save profile"}
            aria-label={authorSaved ? "Remove author from saved profiles" : "Save author to saved profiles"}
            aria-pressed={authorSaved}
            className={cn(
              "flex items-center rounded-full transition-colors",
              engagementGapClass,
              engagementTextClass,
              engagementBtnPx,
              btnPad,
              isolateFocusedPost && !overlayOnMedia && "h-12 w-14 flex-col justify-center gap-1 px-0 py-0 md:h-9 md:w-auto md:flex-row md:gap-1.5 md:px-3",
              authorSaved
                ? "text-amber-600 hover:text-amber-700 dark:text-amber-400"
                : cn(engagementIdleClass, "hover:text-orange-600 dark:hover:text-orange-400"),
            )}
          >
            {favoriteBusy ? (
              <Loader2 className={cn(iconClass, "animate-spin")} aria-hidden />
            ) : (
              <Bookmark
                className={cn(
                  iconClass,
                  authorSaved && "fill-amber-500 text-amber-700 dark:fill-amber-400 dark:text-amber-200",
                )}
                strokeWidth={authorSaved ? 0 : iconStrokeWidth}
                aria-hidden
              />
            )}
            {isGlobalFeed ? (
              <span className={engagementLabelClass}>{t("feed.global.save")}</span>
            ) : null}
          </button>
        ) : null}
        </div>
      </div>
    );
    if (pinEngagementToMobileBottom && typeof document !== "undefined") {
      return (
        <>
          <div
            className="h-[calc(3.75rem+var(--app-safe-bottom,env(safe-area-inset-bottom,0px)))]"
            aria-hidden
          />
          {createPortal(row, document.body)}
        </>
      );
    }
    return row;
  }

  const showFeedMetadataBox =
    (post.source === "post" || post.source === "job_request") &&
    post.post_metadata &&
    post.post_type_id !== "community" &&
    Object.keys(post.post_metadata).length > 0;

  const hideEventJoinOnFeed =
    isEventPost && isGlobalFeed && !isolateFocusedPost;

  const showFeedActionButton =
    !hideEventJoinOnFeed &&
    ((isJobRequest && currentUserId !== post.author_id) ||
    (post.source === "post" &&
      post.post_types &&
      post.post_types.id === "request_help" &&
      (currentUserId !== post.author_id || Boolean(linkedJobRequestId))) ||
    (post.source === "post" &&
      post.post_types &&
      post.post_types.id !== "community" &&
      post.post_types.id !== "request_help" &&
      !(post.post_types.id === "offer_service" && isOwnOfferPost && !isolateFocusedPost)));

  const feedActionButtonClass = cn(
    "inline-flex h-9 w-full md:w-[10.75rem] md:self-end shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[11px] font-bold uppercase tracking-wide transition-all duration-200 active:scale-95 disabled:opacity-65 shadow-none border-0",
    (post.source === "post" && post.post_types?.id === "request_help") || isJobRequest
      ? jobAcceptedAt
        ? requestPostCtaPendingClass
        : requestPostCtaClass
      : null,
    post.source === "post" &&
      post.post_types?.id === "offer_service" &&
      "bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-700 dark:hover:bg-emerald-600",
    post.source === "post" &&
      post.post_types?.id === "event" &&
      (eventJoinStatus === "accepted"
        ? "bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-300/80 dark:bg-emerald-950/30 dark:text-emerald-200 dark:ring-emerald-800/80"
        : eventJoinStatus === "declined"
          ? "bg-muted text-muted-foreground ring-1 ring-border/80"
          : eventJoinStatus === "pending"
            ? "bg-violet-500/15 text-violet-700 ring-1 ring-violet-300/80 dark:bg-violet-950/30 dark:text-violet-200 dark:ring-violet-800/80"
            : "bg-violet-600 hover:bg-violet-700 text-white dark:bg-violet-700 dark:hover:bg-violet-600"),
  );

  const postStatusBadgesRow =
    activeListingStatus ||
    (isEventPost && (eventHelpersNeeded != null || eventAcceptedHelpers > 0)) ? (
      <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
        {isEventPost && (eventHelpersNeeded != null || eventAcceptedHelpers > 0) ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {eventHelpersNeeded != null
              ? t("feed.event.helpersBadge", {
                  accepted: eventAcceptedHelpers,
                  needed: eventHelpersNeeded,
                })
              : t("feed.event.helpersAcceptedOnly", {
                  count: eventAcceptedHelpers,
                })}
          </span>
        ) : null}
        {activeListingStatus ? (
          <ProfilePostListingStatusBadge status={activeListingStatus} size="compact" />
        ) : null}
      </div>
    ) : null;

  const showPortraitMediaMeta =
    isolateFocusedPost ? isolatedDetails.length > 0 : showFeedMetadataBox;
  const showPortraitMediaOverlay =
    isGlobalFeed &&
    !isolateFocusedPost &&
    hasMedia &&
    !hideEventJoinOnFeed &&
    (mediaOrientation !== "landscape" || isEventPost || postTypeId === "community") &&
    Boolean(showFeedActionButton || showPortraitMediaMeta);
  const useSimpleSocialMediaOverlay =
    isEventPost || postTypeId === "community";

  const rawListingPriceLabel =
    isolateFocusedPost &&
    (postTypeId === "offer_service" || postTypeId === "request_help" || isJobRequest)
      ? isolatedDetails.find((item) => item.kind === "budget" || item.kind === "rate")?.value ?? null
      : null;
  const fixedPriceLabel = t("feed.budget.fixedPrice");
  const listingPriceLabel = rawListingPriceLabel
    ? rawListingPriceLabel.replace(
        fixedPriceLabel,
        t("feed.budget.fixedShort", { defaultValue: "fixed" }),
      )
    : null;

  const globalFeedCtaButton = showFeedActionButton ? (
    <button
      type="button"
      onClick={(e) => {
        handlePrimaryFeedAction(e);
      }}
      disabled={
        isAcceptableHelpRequest
          ? jobAccepting || Boolean(jobAcceptedAt)
          : chatOpening ||
            eventJoinBusy ||
            eventJoinStatus === "accepted" ||
            eventJoinStatus === "declined"
      }
      className={cn(
        "inline-flex h-10 w-auto min-w-[10rem] max-w-full shrink-0 items-center justify-center gap-1.5 self-end px-6 text-[13px] font-bold transition-all duration-200 active:scale-[0.99] disabled:opacity-65 shadow-none border-0 md:h-12 md:min-w-0 md:max-w-[12rem] md:px-5 md:text-[16px]",
        isolateFocusedPost ? "rounded-full" : "rounded-xl md:rounded-xl",
        useSimpleSocialMediaOverlay && "self-start",
        globalFeedPrimaryCtaClass(
          postTypeId,
          isJobRequest && jobAcceptedAt
            ? "accepted"
            : eventJoinStatus === "accepted"
              ? "accepted"
              : eventJoinStatus === "declined"
                ? "declined"
                : eventJoinStatus === "pending"
                  ? "pending"
                  : undefined,
        ),
      )}
    >
      {isJobRequest && jobAccepting ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      ) : chatOpening || eventJoinBusy ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      ) : isolateFocusedPost && isOwnOfferPost ? (
        <Pencil className="h-4 w-4 shrink-0" strokeWidth={2.25} />
      ) : isolateFocusedPost && !isAcceptableHelpRequest && !isEventPost ? (
        <MessageCircle className="h-5 w-5 shrink-0" strokeWidth={2.25} />
      ) : null}
      <span>{globalFeedCtaText}</span>
    </button>
  ) : null;

  const ownerOfferActions =
    isolateFocusedPost && isOwnOfferPost ? (
      <div className="flex w-full items-center gap-2">
        {globalFeedCtaButton}
      </div>
    ) : null;

  const portraitMediaGlassOverlay = showPortraitMediaOverlay ? (
    <div
      className={cn(
        "pointer-events-none absolute z-[6] p-3",
        useSimpleSocialMediaOverlay ? "inset-0" : "inset-x-0 bottom-0",
      )}
    >
      <div
        className={cn(
          "pointer-events-auto flex flex-col gap-2",
          useSimpleSocialMediaOverlay
            ? "h-full bg-transparent p-0"
            : "rounded-2xl bg-white/55 px-3 py-2.5 shadow-none backdrop-blur-2xl backdrop-saturate-150",
        )}
      >
        {showPortraitMediaMeta && !useSimpleSocialMediaOverlay ? (
          <div
            className={cn(
              "grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px] font-medium text-zinc-900",
              globalFeedContentLayout?.className,
            )}
            dir={globalFeedContentLayout?.dir}
          >
            {renderGlobalMetadataLines(false, true, true)}
          </div>
        ) : null}
        {(!useSimpleSocialMediaOverlay && whenLabel) || globalFeedCtaButton ? (
          <div
            className={cn(
              "flex items-center gap-2",
              useSimpleSocialMediaOverlay
                ? "mt-auto justify-start"
                : "justify-between",
            )}
          >
            {whenLabel && !useSimpleSocialMediaOverlay ? (
              <span
                className={cn(
                  whenBadgeClassForTimeframe(requestWhenTimeframe, whenExpired),
                  "shrink-0 px-3 py-1.5 text-[12px] shadow-none",
                )}
              >
                <CalendarDays
                  className={whenBadgeIconClassForTimeframe(
                    requestWhenTimeframe,
                    whenExpired,
                  )}
                />
                {whenLabel}
              </span>
            ) : (
              <span />
            )}
            {globalFeedCtaButton}
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  const titleByline = !isolateFocusedPost && hasMedia ? (
    <span className="ms-auto inline-flex max-w-[46%] shrink-0 items-center gap-1 ps-3 text-sm font-medium text-muted-foreground">
      <span className="truncate">by {authorName}</span>
      {post.author?.is_verified ? (
        <BadgeCheck
          className="h-4 w-4 shrink-0"
          fill="#0ea5e9"
          color="#ffffff"
          aria-label="Verified"
        />
      ) : null}
    </span>
  ) : null;

  // Public profile posts tab: offers + requests use the compact home-tab box layout.
  if (isProfile && isProfileOfferOrRequestPost(post) && !isolateFocusedPost) {
    return (
      <div
        id={
          post.source === "post" || post.source === "job_request"
            ? feedItemDomId(post.source, post.id)
            : undefined
        }
        className={cn("relative h-full min-w-0", isFocused && "scroll-mt-24 scroll-mb-28")}
      >
        <ProfileOfferRequestListRow
          post={post}
          onOpen={openPostFromCard}
        />
        {canShowOwnerMenu || canReportPost || canSharePost ? (
          <div className="absolute bottom-3 end-3 z-10">
            <PostOverflowMenu
              size="sm"
              onEdit={canShowOwnerMenu ? openEditPostPage : undefined}
              onShare={canSharePost ? () => void handleShare() : undefined}
              onSave={canSavePost ? () => void handleOverflowSave() : undefined}
              saved={postSaved}
              saving={saveBusy}
              onDelete={
                canShowOwnerMenu && post.source === "post"
                  ? () => void handleDelete()
                  : undefined
              }
              deleting={deleting}
              onReport={canReportPost ? openReportDialog : undefined}
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      id={
        post.source === "post" || post.source === "job_request"
          ? feedItemDomId(post.source, post.id)
          : undefined
      }
      onClick={handleCardClick}
      role={
        isGlobalFeed && canOpenPostDetail && !isolateFocusedPost
          ? "link"
          : undefined
      }
      tabIndex={
        isGlobalFeed && canOpenPostDetail && !isolateFocusedPost
          ? 0
          : undefined
      }
      onKeyDown={
        isGlobalFeed && canOpenPostDetail && !isolateFocusedPost
          ? (e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              if (e.target !== e.currentTarget) return;
              e.preventDefault();
              openPostFromCard();
            }
          : undefined
      }
      className={cn(
        isolateFocusedPost ? "overflow-visible" : "overflow-hidden",
        "transition-all duration-300 border-0",
        isProfile && "md:col-span-full",
        isGlobalFeed
            ? cn(
                "rounded-2xl",
                globalFeedMobileCardClassForMedia(hasMedia),
                globalFeedCardSurfaceForMedia(hasMedia),
              )
          : isDiscover || isPlainCard
          ? "bg-transparent shadow-none ring-0 outline-none rounded-none dark:bg-transparent"
          : "bg-white shadow-none dark:bg-zinc-950/20 md:rounded-2xl md:shadow-md",
        isFocused && "scroll-mt-24 scroll-mb-28",
        desktopDiscoverFeedColumnClass,
        isGlobalFeed &&
          canOpenPostDetail &&
          !isolateFocusedPost &&
          "cursor-pointer",
      )}
    >
      {/* Header — always rendered outside the media block */}
      {isGlobalFeed ? (
        <div
          className={cn(
            headerRowClass,
            !isolateFocusedPost && "items-center",
            headerPadX,
            !hasMedia && !isolateFocusedPost ? "pt-4 pb-1" : "pt-3.5 pb-1",
            isVideoHeaderOverlay && "hidden",
          )}
        >
          <GuestAwareProfileLink
            userId={post.author_id}
            className="shrink-0 self-center"
            aria-label={`View ${authorName} profile`}
          >
            <PostAuthorAvatar
              authorName={authorName}
              photoUrl={post.author?.photo_url ?? undefined}
              liveUntil={post.author?.live_until}
              variant="card"
              compact={!isolateFocusedPost}
            />
          </GuestAwareProfileLink>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0 flex flex-col gap-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <GuestAwareProfileLink
                    userId={post.author_id}
                    className={cn(
                      "truncate font-bold text-foreground hover:underline underline-offset-2",
                      isolateFocusedPost ? "text-[19px] leading-tight" : "text-[15px] leading-none",
                    )}
                    aria-label={`View ${authorName} profile`}
                  >
                    {authorName}
                  </GuestAwareProfileLink>
                  {post.author?.is_verified ? (
                    <BadgeCheck
                      className={cn("shrink-0", isolateFocusedPost ? "h-5 w-5" : "h-4 w-4")}
                      fill="#0ea5e9"
                      color="#ffffff"
                      aria-label="Verified"
                    />
                  ) : null}
                </div>
                <p className={cn(
                  "font-medium text-muted-foreground",
                  isolateFocusedPost ? "text-[15px] leading-tight" : "mt-0.5 text-[13px] leading-tight",
                )}>
                  {postedTimeNode}
                  {postLocationLine ? (
                    <>
                      <span aria-hidden> · </span>
                      <span>{postLocationLine}</span>
                    </>
                  ) : null}
                </p>
              </div>
            </div>
          </div>
          <PostTypeCategorySubtitle
            postTypeId={postTypeId}
            typeName={feedPostTypeName}
            categoryLabel={serviceCategoryMeta?.label}
            whenExpired={whenExpired}
            expiredOnLabel={whenLabel}
            className="ms-auto shrink-0"
          />
          <div className="flex shrink-0 items-center gap-0.5">
              {canShowOwnerMenu && isProfile && listingStatusType && post.source === "post" ? (
                <button
                  type="button"
                  disabled={listingStatusUpdating || deleting}
                  onClick={handleListingStatusToggle}
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50",
                    isListingStatusActive
                      ? profilePostListingStatusButtonActiveClass(listingStatusType)
                      : "text-muted-foreground hover:bg-muted/60",
                  )}
                  aria-label={
                    isListingStatusActive
                      ? t("feed.listingStatus.clear")
                      : profilePostListingStatusMarkLabel(t, listingStatusType)
                  }
                  title={
                    isListingStatusActive
                      ? t("feed.listingStatus.clear")
                      : profilePostListingStatusMarkLabel(t, listingStatusType)
                  }
                >
                  {listingStatusUpdating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ProfilePostListingStatusIcon
                      status={listingStatusType}
                      className="h-4 w-4"
                    />
                  )}
                </button>
              ) : null}
              <PostOverflowMenu
                size="sm"
                onEdit={canShowOwnerMenu ? openEditPostPage : undefined}
                onShare={canSharePost ? () => void handleShare() : undefined}
                onSave={canSavePost ? () => void handleOverflowSave() : undefined}
                saved={postSaved}
                saving={saveBusy}
                onDelete={
                  canShowOwnerMenu && post.source === "post"
                    ? () => void handleDelete()
                    : undefined
                }
                deleting={deleting}
                onReport={canReportPost ? openReportDialog : undefined}
              />
            </div>
        </div>
      ) : (
      <div
        className={cn(
          headerRowClass,
          headerPadX,
          isProfile
            ? "pt-3 pb-1.5"
            : isGlobalFeed
              ? "pt-4 pb-0"
              : "pt-4 pb-2",
          isVideoHeaderOverlay && "hidden",
        )}
      >
        <GuestAwareProfileLink
          userId={post.author_id}
          className="shrink-0 self-start"
          aria-label={`View ${authorName} profile`}
        >
          <PostAuthorAvatar
            authorName={authorName}
            photoUrl={post.author?.photo_url ?? undefined}
            liveUntil={post.author?.live_until}
            variant="card"
          />
        </GuestAwareProfileLink>
        <div className="min-w-0 flex-1 flex flex-col gap-0 pt-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <GuestAwareProfileLink
              userId={post.author_id}
              className="truncate text-[21px] font-black leading-tight text-foreground hover:underline underline-offset-2"
              aria-label={`View ${authorName} profile`}
            >
              {authorName}
            </GuestAwareProfileLink>
            {post.author?.is_verified ? (
              <BadgeCheck
                className="h-5 w-5 shrink-0"
                fill="#0ea5e9"
                color="#ffffff"
                aria-label="Verified"
              />
            ) : null}
            <PostTypeCategorySubtitle
              postTypeId={postTypeId}
              typeName={feedPostTypeName}
              categoryLabel={serviceCategoryMeta?.label}
              whenExpired={whenExpired}
              expiredOnLabel={whenLabel}
            />
          </div>
          <p className="text-[14px] font-medium leading-tight text-muted-foreground">
            {postedTimeNode}
            {postLocationLine ? (
              <>
                <span aria-hidden> · </span>
                <span>{postLocationLine}</span>
              </>
            ) : null}
            {isSource ? (
              <>
                <span aria-hidden> · </span>
                <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide text-orange-600 dark:text-orange-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  {feedCategoryLabel(t, (post as AvailabilityPost).category)}
                </span>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-start pt-0.5">
          {canShowOwnerMenu && isProfile && listingStatusType && post.source === "post" ? (
            <button
              type="button"
              disabled={listingStatusUpdating || deleting}
              onClick={handleListingStatusToggle}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/80 transition-colors disabled:opacity-50",
                isListingStatusActive
                  ? profilePostListingStatusButtonActiveClass(listingStatusType)
                  : "bg-muted/40 text-muted-foreground hover:bg-muted/60",
              )}
              aria-label={
                isListingStatusActive
                  ? t("feed.listingStatus.clear")
                  : profilePostListingStatusMarkLabel(t, listingStatusType)
              }
              title={
                isListingStatusActive
                  ? t("feed.listingStatus.clear")
                  : profilePostListingStatusMarkLabel(t, listingStatusType)
              }
            >
              {listingStatusUpdating ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ProfilePostListingStatusIcon
                  status={listingStatusType}
                  className="h-5 w-5"
                />
              )}
            </button>
          ) : null}
          <PostOverflowMenu
            size="sm"
            onEdit={canShowOwnerMenu ? openEditPostPage : undefined}
            onShare={canSharePost ? () => void handleShare() : undefined}
            onSave={canSavePost ? () => void handleOverflowSave() : undefined}
            saved={postSaved}
            saving={saveBusy}
            onDelete={
              canShowOwnerMenu && post.source === "post"
                ? () => void handleDelete()
                : undefined
            }
            deleting={deleting}
            onReport={canReportPost ? openReportDialog : undefined}
          />
        </div>
      </div>
      )}
      {isGlobalFeed && pickupRoute ? (
        <FeedPickupRouteMedia postId={post.id} route={pickupRoute} />
      ) : null}
      {/* Media */}
      <div className={cn(isolateFocusedPost && hasMedia && isGlobalFeed && "md:relative")}>
      <div className={cn(isolateFocusedPost && hasMedia && isGlobalFeed && "min-w-0 w-full")}>
      {hasMedia && hasMultipleMedia && isolateFocusedPost ? (
        <div className="relative hidden md:block">
          <div
            className={cn(
              "grid w-full gap-2 overflow-hidden rounded-2xl",
              postMediaItems.length === 2
                ? "h-[360px] lg:h-[420px] grid-cols-2"
                : "h-[380px] lg:h-[440px] grid-cols-2 grid-rows-2",
            )}
          >
            {postMediaItems.slice(0, 4).map((item, idx) => {
              const url = publicProfileMediaPublicUrl(item.storage_path);
              const imageUrl =
                item.media_type === "image" ? optimizedMediaUrl.hero(url) : url;
              const isHeroThree = postMediaItems.length === 3 && idx === 0;
              const extraCount = idx === 3 ? postMediaItems.length - 4 : 0;
              return (
                <button
                  key={item.storage_path}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setGalleryIndex(idx);
                    setGalleryOpen(true);
                  }}
                  className={cn(
                    "group/tile relative h-full w-full overflow-hidden bg-zinc-100 focus-visible:outline-none dark:bg-zinc-900",
                    isHeroThree && "row-span-2",
                  )}
                  aria-label={`View media ${idx + 1} of ${postMediaItems.length}`}
                >
                  {item.media_type === "video" ? (
                    <PosterVideo
                      src={url}
                      muted
                      playsInline
                      preload="auto"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover/tile:scale-[1.03]"
                    />
                  ) : (
                    <FeedPostImage
                      src={imageUrl}
                      placeholderSrc={null}
                      eager={idx === 0}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover/tile:scale-[1.03]"
                    />
                  )}
                  {extraCount > 0 ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xl font-extrabold text-white backdrop-blur-[2px]">
                      +{extraCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {hasMedia && hasMultipleMedia ? (
        <div
          className={cn(
            "relative mt-0 overflow-hidden",
            mediaBoxBgClass,
            mobileMediaBoxClass,
            isolateFocusedPost ? "md:hidden" : desktopMediaBoxClass,
            !isolateFocusedPost && desktopDiscoverMediaColumnClass,
            mobileMediaMaxH,
            !isolateFocusedPost && desktopMediaMaxH,
          )}
          style={mediaBoxStyle}
        >
          <PostMediaCarousel
            items={postMediaItems}
            portraitMediaObjectClass={portraitMediaObjectClass}
            landscapeMediaObjectClass={landscapeMediaObjectClass}
            videoUnmuted={videoUnmutedByUser}
            eagerFirst={priority || isolateFocusedPost}
            fillBlur={!isolateFocusedPost}
            onFirstSlideAspectRatio={(ratio, orientation) => {
              setMediaAspectRatio(ratio);
              setMediaOrientation(orientation);
            }}
            onActiveVideoRef={(el) => {
              videoRef.current = el;
            }}
            onActiveIndexChange={setMediaCarouselIndex}
            onOpenReels={openPostFromCard}
          />

          {isVideoHeaderOverlay ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[5]">
              <div
                className={videoHeaderOverlayGradientClass}
                aria-hidden
              />
              <div className="relative max-md:px-1 max-md:pe-2 px-4 pb-4 pt-3.5 md:px-5 md:pt-4">
                <div className={cn(headerRowClass, "pr-12 md:pr-14")}>
                  <GuestAwareProfileLink
                    userId={post.author_id}
                    className="pointer-events-auto shrink-0 self-start"
                    aria-label={`View ${authorName} profile`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <PostAuthorAvatar
                      authorName={authorName}
                      photoUrl={post.author?.photo_url ?? undefined}
                      liveUntil={post.author?.live_until}
                      variant="card"
                    />
                  </GuestAwareProfileLink>
                  <div className="min-w-0 flex-1 flex flex-col gap-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GuestAwareProfileLink
                        userId={post.author_id}
                        className="pointer-events-auto truncate text-[17px] font-bold leading-tight text-white hover:underline underline-offset-2 md:text-[19px]"
                        aria-label={`View ${authorName} profile`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {authorName}
                      </GuestAwareProfileLink>
                      {post.author?.is_verified ? (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 md:h-5 md:w-5"
                          fill="#0ea5e9"
                          color="#ffffff"
                          aria-label="Verified"
                        />
                      ) : null}
                      <PostTypeCategorySubtitle
                        postTypeId={postTypeId}
                        typeName={feedPostTypeName}
                        categoryLabel={serviceCategoryMeta?.label}
                        whenExpired={whenExpired}
                        expiredOnLabel={whenLabel}
                        variant="overlay"
                      />
                      <PostOverflowMenu
                        size="sm"
                        overlay
                        className="ms-auto"
                        onEdit={canShowOwnerMenu ? openEditPostPage : undefined}
                        onShare={canSharePost ? () => void handleShare() : undefined}
                        onSave={canSavePost ? () => void handleOverflowSave() : undefined}
                        saved={postSaved}
                        saving={saveBusy}
                        onDelete={
                          canShowOwnerMenu && post.source === "post"
                            ? () => void handleDelete()
                            : undefined
                        }
                        deleting={deleting}
                        onReport={canReportPost ? openReportDialog : undefined}
                      />
                    </div>
                    <p className="text-[14px] font-medium leading-tight text-white/80 md:text-[15px]">
                      {postedTimeNode}
                      {postLocationLine ? (
                        <>
                          <span aria-hidden> · </span>
                          <span>{postLocationLine}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {activeCarouselItem?.media_type === "video" ? (
            <div className="absolute top-3 right-3 z-[8]">
              <button
                type="button"
                onClick={toggleInlineVideoMute}
                className={videoMuteMediaClass}
                aria-label={videoUnmutedByUser ? "Mute video" : "Unmute video"}
                title={videoUnmutedByUser ? "Mute" : "Unmute"}
              >
                {videoUnmutedByUser ? (
                  <Volume2 className="h-6 w-6" aria-hidden />
                ) : (
                  <VolumeX className="h-6 w-6" aria-hidden />
                )}
              </button>
            </div>
          ) : null}

          <div className={cn(isVideoHeaderOverlay && "hidden")}>
            <MediaTopBadges
              whenLabel={whenLabel}
              whenTimeframe={requestWhenTimeframe}
              whenExpired={whenExpired}
              hideWhenLabel={isGlobalFeed || whenExpired}
            />
          </div>

          {post.tagged_profiles.length > 0 ? (
            <div className={cn("pointer-events-none absolute left-3 z-[3] flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2", showPortraitMediaOverlay ? "bottom-28" : "bottom-3")}>
              <span className={mediaTaggedAtBadgeClass}>
                <AtSign className="h-5 w-5" aria-hidden />
              </span>
              {(showAllTagged ? post.tagged_profiles : post.tagged_profiles.slice(0, 3)).map((t) => (
                <GuestAwareProfileLink
                  key={t.id}
                  userId={t.id}
                  onClick={(e) => e.stopPropagation()}
                  className={mediaTaggedUserBadgeClass}
                  aria-label={`View tagged user ${t.full_name ?? "member"}`}
                >
                  <Avatar className={mediaTaggedAvatarClass}>
                    <AvatarImage src={t.photo_url ?? undefined} />
                    <AvatarFallback className="bg-white/10 text-[10px] font-black text-white">
                      {(t.full_name ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{t.full_name ?? "Member"}</span>
                </GuestAwareProfileLink>
              ))}
              {!showAllTagged && post.tagged_profiles.length > 3 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllTagged(true);
                  }}
                  className={mediaTaggedMoreBadgeClass}
                  aria-label="Show all tagged users"
                >
                  <Plus className="h-5 w-5" strokeWidth={3} aria-hidden />
                  {post.tagged_profiles.length - 3}
                </button>
              ) : null}
            </div>
          ) : null}
          {portraitMediaGlassOverlay}
        </div>
      ) : null}
      {hasMedia && !hasMultipleMedia && mediaUrl && effectiveMediaType === "image" && (
        <div
          className={singleMediaShellClass}
          data-media-cap={fallbackCategoryMediaUrl ? undefined : mediaCap}
        >
          {detailMediaSizing ? (
            <div
              className="post-media-frame animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800"
              style={{ ["--post-media-ratio" as string]: "4 / 5" }}
              aria-hidden
            />
          ) : null}
          {!detailMediaSizing && (fallbackCategoryMediaUrl || !mediaAspectRatio || !isLandscape) ? (
            <img
              src={isolateFocusedPost ? mediaUrl : mediaPlaceholderUrl || mediaUrl}
              alt=""
              aria-hidden
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl dark:opacity-45"
            />
          ) : null}
          <div
            className={cn(
              fallbackCategoryMediaUrl
                ? "relative z-[1] h-[220px] sm:h-[250px] w-full"
                : frameRatio
                  ? "post-media-frame relative z-[1]"
                  : "relative z-[1] w-full",
              isolateFocusedPost && "overflow-hidden rounded-2xl",
              detailMediaSizing && "hidden",
            )}
            style={singleMediaFrameStyle}
          >
          <button
            type="button"
            onClick={openPostFromCard}
            className={cn(
              "overflow-hidden focus-visible:outline-none",
              isolateFocusedPost && "rounded-2xl",
              fallbackCategoryMediaUrl || frameRatio
                ? "absolute inset-0 block h-full w-full"
                : "flex w-full items-center justify-center",
            )}
            aria-label={isGlobalFeed ? "View post" : "View image full screen"}
          >
            {!detailMediaSizing ? (
            <FeedPostImage
              src={mediaUrl}
              placeholderSrc={mediaPlaceholderUrl}
              className={cn(singleMediaFillClass, isolateFocusedPost && "rounded-2xl")}
              eager={priority || isolateFocusedPost}
              onLoad={(e) => {
                const el = e.currentTarget;
                const w = el.naturalWidth || 0;
                const h = el.naturalHeight || 0;
                if (!w || !h) return;
                const ratio = w / h;
                rememberRawMediaRatio(rawMediaUrl, ratio);
                setMediaAspectRatio(ratio);
                setMediaOrientation(ratio >= 1.05 ? "landscape" : "portrait");
              }}
            />
            ) : null}
          </button>

          <div className={cn(isVideoHeaderOverlay && "hidden")}>
            <MediaTopBadges
              whenLabel={whenLabel}
              whenTimeframe={requestWhenTimeframe}
              whenExpired={whenExpired}
              hideWhenLabel={isGlobalFeed || whenExpired}
            />
          </div>

          {/* Tagged users — bottom-left overlay on media */}
          {post.tagged_profiles.length > 0 ? (
            <div className={cn("pointer-events-none absolute left-3 z-[3] flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2", showPortraitMediaOverlay ? "bottom-28" : "bottom-3")}>
              <span className={mediaTaggedAtBadgeClass}>
                <AtSign className="h-5 w-5" aria-hidden />
              </span>
              {(showAllTagged ? post.tagged_profiles : post.tagged_profiles.slice(0, 3)).map((t) => (
                <GuestAwareProfileLink
                  key={t.id}
                  userId={t.id}
                  onClick={(e) => e.stopPropagation()}
                  className={mediaTaggedUserBadgeClass}
                  aria-label={`View tagged user ${t.full_name ?? "member"}`}
                >
                  <Avatar className={mediaTaggedAvatarClass}>
                    <AvatarImage src={t.photo_url ?? undefined} />
                    <AvatarFallback className="bg-white/10 text-[10px] font-black text-white">
                      {(t.full_name ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{t.full_name ?? "Member"}</span>
                </GuestAwareProfileLink>
              ))}
              {!showAllTagged && post.tagged_profiles.length > 3 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllTagged(true);
                  }}
                  className={mediaTaggedMoreBadgeClass}
                  aria-label="Show all tagged users"
                >
                  <Plus className="h-5 w-5" strokeWidth={3} aria-hidden />
                  {post.tagged_profiles.length - 3}
                </button>
              ) : null}
            </div>
          ) : null}
          {portraitMediaGlassOverlay}
          </div>
        </div>
      )}
      {hasMedia && !hasMultipleMedia && mediaUrl && effectiveMediaType === "video" && (
        <div className={singleMediaShellClass} data-media-cap={mediaCap}>
          {detailMediaSizing ? (
            <div
              className="post-media-frame animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800"
              style={{ ["--post-media-ratio" as string]: "4 / 5" }}
              aria-hidden
            />
          ) : null}
          {!detailMediaSizing && (!mediaAspectRatio || !isLandscape) ? (
            <PosterVideo
              src={mediaUrl}
              muted
              playsInline
              autoPlay
              loop
              preload="auto"
              aria-hidden
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-2xl dark:opacity-65"
            />
          ) : null}
          <div
            className={cn(
              frameRatio ? "post-media-frame relative z-[1]" : "relative z-[1] w-full",
              isolateFocusedPost && "overflow-hidden rounded-2xl",
            )}
            style={singleMediaFrameStyle}
          >
          <PosterVideo
            ref={videoRef}
            src={mediaUrl}
            // Remove native browser controls bar (we provide our own mute + fullscreen).
            playsInline
            loop
            muted={!videoUnmutedByUser}
            preload={isolateFocusedPost ? "auto" : "metadata"}
            className={cn(
              singleMediaFillClass,
              frameRatio && "absolute inset-0",
              isolateFocusedPost && "rounded-2xl",
              detailMediaSizing && "pointer-events-none absolute h-px w-px opacity-0",
            )}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              const w = el.videoWidth || 0;
              const h = el.videoHeight || 0;
              if (!w || !h) return;
              const ratio = w / h;
              setMediaAspectRatio(ratio);
              setMediaOrientation(ratio >= 1.05 ? "landscape" : "portrait");
            }}
            onClick={(e) => {
              e.stopPropagation();
              try {
                videoRef.current?.pause();
              } catch {
                /* ignore */
              }
              openPostFromCard();
            }}
          />

          {isVideoHeaderOverlay ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[5]">
              <div
                className={videoHeaderOverlayGradientClass}
                aria-hidden
              />
              <div className="relative max-md:px-1 max-md:pe-2 px-4 pb-4 pt-3.5 md:px-5 md:pt-4">
                <div className={cn(headerRowClass, "pr-12 md:pr-14")}>
                  <GuestAwareProfileLink
                    userId={post.author_id}
                    className="pointer-events-auto shrink-0 self-start"
                    aria-label={`View ${authorName} profile`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <PostAuthorAvatar
                      authorName={authorName}
                      photoUrl={post.author?.photo_url ?? undefined}
                      liveUntil={post.author?.live_until}
                      variant="card"
                    />
                  </GuestAwareProfileLink>
                  <div className="min-w-0 flex-1 flex flex-col gap-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GuestAwareProfileLink
                        userId={post.author_id}
                        className="pointer-events-auto truncate text-[17px] font-bold leading-tight text-white hover:underline underline-offset-2 md:text-[19px]"
                        aria-label={`View ${authorName} profile`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {authorName}
                      </GuestAwareProfileLink>
                      {post.author?.is_verified ? (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 md:h-5 md:w-5"
                          fill="#0ea5e9"
                          color="#ffffff"
                          aria-label="Verified"
                        />
                      ) : null}
                      <PostTypeCategorySubtitle
                        postTypeId={postTypeId}
                        typeName={feedPostTypeName}
                        categoryLabel={serviceCategoryMeta?.label}
                        whenExpired={whenExpired}
                        expiredOnLabel={whenLabel}
                        variant="overlay"
                      />
                      <PostOverflowMenu
                        size="sm"
                        overlay
                        className="ms-auto"
                        onEdit={canShowOwnerMenu ? openEditPostPage : undefined}
                        onShare={canSharePost ? () => void handleShare() : undefined}
                        onSave={canSavePost ? () => void handleOverflowSave() : undefined}
                        saved={postSaved}
                        saving={saveBusy}
                        onDelete={
                          canShowOwnerMenu && post.source === "post"
                            ? () => void handleDelete()
                            : undefined
                        }
                        deleting={deleting}
                        onReport={canReportPost ? openReportDialog : undefined}
                      />
                    </div>
                    <p className="text-[14px] font-medium leading-tight text-white/80 md:text-[15px]">
                      {postedTimeNode}
                      {postLocationLine ? (
                        <>
                          <span aria-hidden> · </span>
                          <span>{postLocationLine}</span>
                        </>
                      ) : null}
                      {isSource ? (
                        <>
                          <span aria-hidden> · </span>
                          <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide text-orange-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            {feedCategoryLabel(t, (post as AvailabilityPost).category)}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className="absolute top-3 right-3 z-[6]">
            <button
              type="button"
              onClick={toggleInlineVideoMute}
              className={videoMuteMediaClass}
              aria-label={videoUnmutedByUser ? "Mute video" : "Unmute video"}
              title={videoUnmutedByUser ? "Mute" : "Unmute"}
            >
              {videoUnmutedByUser ? (
                <Volume2 className="h-6 w-6" aria-hidden />
              ) : (
                <VolumeX className="h-6 w-6" aria-hidden />
              )}
            </button>
          </div>

          <div className={cn(isVideoHeaderOverlay && "hidden")}>
            <MediaTopBadges
              whenLabel={whenLabel}
              whenTimeframe={requestWhenTimeframe}
              whenExpired={whenExpired}
              hideWhenLabel={isGlobalFeed || whenExpired}
            />
          </div>

          {/* Tagged users — bottom-left overlay on media */}
          {post.tagged_profiles.length > 0 ? (
            <div className={cn("pointer-events-none absolute left-3 z-[3] flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2", showPortraitMediaOverlay ? "bottom-28" : "bottom-3")}>
              <span className={mediaTaggedAtBadgeClass}>
                <AtSign className="h-5 w-5" aria-hidden />
              </span>
              {(showAllTagged ? post.tagged_profiles : post.tagged_profiles.slice(0, 3)).map((t) => (
                <GuestAwareProfileLink
                  key={t.id}
                  userId={t.id}
                  onClick={(e) => e.stopPropagation()}
                  className={mediaTaggedUserBadgeClass}
                  aria-label={`View tagged user ${t.full_name ?? "member"}`}
                >
                  <Avatar className={mediaTaggedAvatarClass}>
                    <AvatarImage src={t.photo_url ?? undefined} />
                    <AvatarFallback className="bg-white/10 text-[10px] font-black text-white">
                      {(t.full_name ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{t.full_name ?? "Member"}</span>
                </GuestAwareProfileLink>
              ))}
              {!showAllTagged && post.tagged_profiles.length > 3 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllTagged(true);
                  }}
                  className={mediaTaggedMoreBadgeClass}
                  aria-label="Show all tagged users"
                >
                  <Plus className="h-5 w-5" strokeWidth={3} aria-hidden />
                  {post.tagged_profiles.length - 3}
                </button>
              ) : null}
            </div>
          ) : null}
          {portraitMediaGlassOverlay}
          </div>
        </div>
      )}
      </div>

      {isGlobalFeed && hasMedia && (!isolateFocusedPost || currentUserId)
        ? renderEngagementRow()
        : null}
      </div>

      {isGlobalFeed ? (() => {
        const focusedContactBox =
          isolateFocusedPost && !showPortraitMediaOverlay
            ? (() => {
                const authorPhone =
                  post.author?.whatsapp_number_e164?.trim() || null;
                const hideOwnContact = currentUserId === post.author_id;
                const showWa =
                  !hideOwnContact &&
                  Boolean(post.author?.share_whatsapp && authorPhone);
                const showTg =
                  !hideOwnContact &&
                  Boolean(
                    post.author?.share_telegram && post.author?.telegram_username?.trim(),
                  );
                const waHref =
                  showWa && authorPhone ? getWhatsAppLink(authorPhone) : null;
                const tgHref =
                  showTg && post.author?.telegram_username
                    ? getTelegramLink(post.author.telegram_username)
                    : null;
                const callHref =
                  showWa && authorPhone
                    ? `tel:${authorPhone.replace(/[^\d+]/g, "")}`
                    : null;
                const guestContactTeaser = !currentUserId && !hideOwnContact;
                const guestPhoneLabel =
                  showWa && authorPhone ? authorPhone : "+972 •• ••• ••••";
                const guestTelegramLabel =
                  showTg && post.author?.telegram_username?.trim()
                    ? `@${post.author.telegram_username.trim().replace(/^@/, "")}`
                    : "@••••••";
                const openGuestContactSignup = (e: ReactMouseEvent) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContactSignupOpen(true);
                };
                const boxRatingRaw =
                  post.author?.average_rating ??
                  (post.source === "job_request" ? post.row.client_average_rating : null);
                const boxRating =
                  boxRatingRaw != null && Number(boxRatingRaw) > 0
                    ? Number(boxRatingRaw)
                    : null;
                const boxRatingCount =
                  post.author?.total_ratings ??
                  (post.source === "job_request" ? post.row.client_total_ratings : null) ??
                  0;
                const rawBoxLocation = post.author?.city?.trim() || null;
                const boxLocation = rawBoxLocation
                  ? rawBoxLocation
                      .split(",")[0]
                      .replace(/\s+District$/i, "")
                      .trim() || rawBoxLocation
                  : null;
                const summaryText = (post.author?.bio || "")
                  .replace(/\s+/g, " ")
                  .trim();

                const isDemoOffer =
                  postTypeId === "offer_service" &&
                  !isOwnOfferPost &&
                  (listingMetadata?.is_demo === true ||
                    /\b(don['’]?t|do\s+not)\s+(message|book)\b/i.test(effectiveCaption) ||
                    /\bdemo\b/i.test(postTitle ?? ""));

                return (
                  <>
                  <aside className="mt-6 w-full shrink-0 md:mt-0 md:w-[260px] lg:w-[290px] xl:w-[320px]">
                    <div className="rounded-2xl bg-white p-4 shadow-lg shadow-zinc-900/[0.07] dark:bg-zinc-800/90 dark:shadow-none">
                      {postStatusBadgesRow || listingPriceLabel ? (
                        <div className="flex items-center justify-between gap-2.5">
                          {listingPriceLabel ? (
                            <span
                              className={cn(
                                "text-[18px] font-extrabold leading-tight tracking-tight",
                                postTypeId === "offer_service"
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : requestPostBudgetTextClass,
                              )}
                            >
                              {listingPriceLabel}
                            </span>
                          ) : <span />}
                          {postStatusBadgesRow ? (
                            <div className="flex shrink-0 justify-end">{postStatusBadgesRow}</div>
                          ) : null}
                        </div>
                      ) : null}

                      {!isDemoOffer && (ownerOfferActions || globalFeedCtaButton || waHref || tgHref || callHref || guestContactTeaser) ? (
                        <>
                          {postStatusBadgesRow || listingPriceLabel ? (
                            <div className="my-3.5 border-t border-zinc-200/80 dark:border-zinc-700/80" />
                          ) : null}
                          <div className="flex flex-col gap-2">
                            {ownerOfferActions ? (
                              <div className="flex w-full items-center gap-2 [&>div]:w-full [&>div>button]:h-11 [&>div>button]:min-w-0 [&>div>button]:flex-1 [&>div>button]:max-w-none [&>div>button]:rounded-full [&>div>button]:px-4 [&>div>button]:text-[14px]">
                                {ownerOfferActions}
                              </div>
                            ) : globalFeedCtaButton || callHref ? (
                              <div className="flex w-full items-center gap-2 [&>button]:h-11 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:max-w-none [&>button]:rounded-full [&>button]:px-4 [&>button]:text-[14px]">
                                {isEventPost && !hasMedia ? null : globalFeedCtaButton}
                                {callHref && !guestContactTeaser ? (
                                  <a
                                    href={callHref}
                                    onClick={(e) => e.stopPropagation()}
                                    className={cn(
                                      "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-[14px] font-bold text-zinc-900 shadow-sm transition hover:bg-zinc-100 active:scale-[0.98] dark:border-zinc-600 dark:bg-zinc-700/90 dark:text-zinc-100 dark:hover:bg-zinc-600",
                                      !(isEventPost && !hasMedia) && globalFeedCtaButton
                                        ? "shrink-0"
                                        : "flex-1",
                                    )}
                                  >
                                    <Phone className="h-4 w-4 shrink-0" />
                                    <span>Call</span>
                                  </a>
                                ) : null}
                              </div>
                            ) : null}
                            {(isJobRequest || postTypeId === "request_help") &&
                            globalFeedCtaButton ? (
                              <p className="pt-0.5 text-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                {t("postDetail.readyToHelpPrompt", {
                                  defaultValue: "Ready to help out?",
                                })}
                              </p>
                            ) : postTypeId === "offer_service" &&
                              globalFeedCtaButton &&
                              !isOwnOfferPost ? (
                              <p className="pt-0.5 text-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                {t("postDetail.askMoreInfoPrompt", {
                                  defaultValue: "Ask for more information.",
                                })}
                              </p>
                            ) : null}
                            {guestContactTeaser ? (
                              <>
                                <button
                                  type="button"
                                  onClick={openGuestContactSignup}
                                  className="flex w-full flex-col items-stretch gap-1"
                                >
                                  <span className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-emerald-500/70 bg-transparent px-4 text-sm font-bold text-emerald-700 md:h-11 dark:border-emerald-500/60 dark:text-emerald-300">
                                    <WhatsAppIcon className="h-5 w-5 shrink-0" />
                                    <span>WhatsApp</span>
                                  </span>
                                  <span className="select-none text-center text-[13px] font-semibold tracking-wide text-zinc-600 blur-[5px] dark:text-zinc-300" aria-hidden>
                                    {guestPhoneLabel}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={openGuestContactSignup}
                                  className="flex w-full flex-col items-stretch gap-1"
                                >
                                  <span className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-[14px] font-bold text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-700/90 dark:text-zinc-100">
                                    <Phone className="h-4 w-4 shrink-0" />
                                    <span>Call</span>
                                  </span>
                                  <span className="select-none text-center text-[13px] font-semibold tracking-wide text-zinc-600 blur-[5px] dark:text-zinc-300" aria-hidden>
                                    {guestPhoneLabel}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={openGuestContactSignup}
                                  className="flex w-full flex-col items-stretch gap-1"
                                >
                                  <span className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-sky-500/70 bg-transparent px-4 text-sm font-bold text-sky-700 md:h-11 dark:border-sky-500/60 dark:text-sky-300">
                                    <TelegramIcon className="h-5 w-5 shrink-0" />
                                    <span>Telegram</span>
                                  </span>
                                  <span className="select-none text-center text-[13px] font-semibold tracking-wide text-zinc-600 blur-[5px] dark:text-zinc-300" aria-hidden>
                                    {guestTelegramLabel}
                                  </span>
                                </button>
                              </>
                            ) : (
                              <>
                            {waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-emerald-500/70 bg-transparent px-4 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50/70 active:scale-[0.98] md:h-11 dark:border-emerald-500/60 dark:bg-zinc-700/35 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                              >
                                <WhatsAppIcon className="h-5 w-5 shrink-0" />
                                <span>WhatsApp</span>
                              </a>
                            ) : null}
                            {tgHref ? (
                              <a
                                href={tgHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-sky-500/70 bg-transparent px-4 text-sm font-bold text-sky-700 transition hover:bg-sky-50/70 active:scale-[0.98] md:h-11 dark:border-sky-500/60 dark:bg-zinc-700/35 dark:text-sky-300 dark:hover:bg-sky-950/50"
                              >
                                <TelegramIcon className="h-5 w-5 shrink-0" />
                                <span>Telegram</span>
                              </a>
                            ) : null}
                              </>
                            )}
                          </div>
                        </>
                      ) : null}

                      <div
                        className={cn(
                          !isDemoOffer &&
                            (postStatusBadgesRow ||
                              listingPriceLabel ||
                              ownerOfferActions ||
                              globalFeedCtaButton ||
                              waHref ||
                              tgHref ||
                              callHref ||
                              guestContactTeaser) &&
                            "mt-4 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-700/80",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <Avatar className="h-11 w-11 shrink-0 ring-1 ring-black/5">
                              <AvatarImage src={post.author?.photo_url ?? undefined} alt="" />
                              <AvatarFallback className="text-sm font-bold">
                                {authorName.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 leading-tight">
                                <span className="truncate text-[15px] font-bold leading-tight text-zinc-950 dark:text-zinc-50">
                                  {authorName}
                                </span>
                                {post.author?.is_verified === true ? (
                                  <BadgeCheck
                                    className="h-4 w-4 shrink-0"
                                    fill="#0ea5e9"
                                    color="#ffffff"
                                    aria-label="Verified"
                                  />
                                ) : null}
                              </div>
                              {boxLocation ? (
                                <p className="truncate text-xs leading-tight text-zinc-500 dark:text-zinc-400">
                                  {boxLocation}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          {boxRating != null ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50/90 px-2.5 py-0.5 text-[13px] font-bold text-zinc-900 ring-1 ring-amber-400/30 dark:bg-amber-500/15 dark:text-zinc-50 dark:ring-amber-400/25">
                              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                              <span>{boxRating.toFixed(1)}</span>
                              <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                                ({boxRatingCount})
                              </span>
                            </span>
                          ) : null}
                        </div>
                        {summaryText ? (
                          <p className="mt-2.5 line-clamp-2 text-xs font-medium text-zinc-600 sm:text-[13px] dark:text-zinc-300">
                            {summaryText}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {post.author_id ? (
                      <GuestAwareProfileLink
                        userId={post.author_id}
                        className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-zinc-200/90 bg-white px-4 text-sm font-bold text-zinc-700 shadow-sm transition hover:bg-zinc-50 hover:text-zinc-950 active:scale-[0.98] md:h-11 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100 dark:hover:bg-zinc-700"
                      >
                        <span>
                          {t("postDetail.viewProfile", {
                            defaultValue: "View profile",
                          })}
                        </span>
                      </GuestAwareProfileLink>
                    ) : null}
                    {postedLabel ? (
                      <p className="mt-2.5 text-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        {t("postDetail.postedAgo", {
                          time: postedLabel,
                          defaultValue: `Posted ${postedLabel}`,
                        })}
                      </p>
                    ) : null}
                    {!currentUserId ? (
                      <PostDetailPromoCarousel
                        guest
                        categoryId={serviceCategoryMeta?.iconId ?? serviceCategoryMeta?.id ?? null}
                        categoryLabel={serviceCategoryMeta?.label ?? null}
                      />
                    ) : !isIdentityVerified(viewerProfile) ? (
                      <section className="mt-4 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_8px_28px_-12px_rgba(15,23,42,0.12)] dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                          <img
                            src="/images/id-card-scan.png"
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                          <div className="absolute bottom-3 start-3.5 end-3.5 flex items-center gap-1.5">
                            <h4 className="text-[15px] font-bold tracking-tight text-white drop-shadow-sm">
                              {t("profile.identity.title")}
                            </h4>
                            <BadgeCheck
                              className="h-4 w-4 shrink-0 drop-shadow-sm"
                              fill="#0ea5e9"
                              color="#ffffff"
                              aria-hidden
                            />
                          </div>
                        </div>
                        <div className="p-4">
                          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                            {t("profile.identity.description")}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentUserId) {
                                openGuestAuthPrompt({ variant: "engage" });
                                return;
                              }
                              navigate(roleAccountVerifyPath(viewerProfile?.role ?? "client"));
                            }}
                            className="mt-3.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-zinc-950 px-4 text-[13px] font-bold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100"
                          >
                            <span>{t("profile.identity.verifyYourself")}</span>
                          </button>
                        </div>
                      </section>
                    ) : (
                      <PostDetailPromoCarousel />
                    )}
                  </aside>
                  {guestContactTeaser ? (
                    <LandingSignupDialog
                      open={contactSignupOpen}
                      onOpenChange={setContactSignupOpen}
                      idPrefix="post-contact-"
                    />
                  ) : null}
                  </>
                );
              })()
            : null;

        return (
        <>
          {isGlobalTextOnlyCard ? (
            <div
              className={cn(
                "pb-1",
                isGlobalFeed
                  ? focusedContactBox
                    ? cardPadX
                    : "max-md:px-0 px-3 md:px-3.5"
                  : cardPadX,
                focusedContactBox && "pt-4 md:flex md:items-start md:gap-6",
              )}
            >
              <div className="min-w-0 flex-1 w-full space-y-5">
              <div
                className={cn(
                  "min-w-0 w-full",
                  focusedContactBox
                    ? "rounded-2xl bg-zinc-50 p-5 dark:bg-zinc-900/75"
                    : cn(
                        "px-4",
                        isolateFocusedPost ? "pb-4 pt-6" : "pb-2 pt-0",
                        isGlobalFeed ? "max-md:rounded-2xl md:rounded-xl" : "rounded-xl",
                      ),
                  globalFeedContentLayout?.className,
                )}
                dir={globalFeedContentLayout?.dir}
              >
                <button
                  type="button"
                  onClick={openPostFromCard}
                  className="w-full cursor-pointer text-left transition-opacity active:opacity-90"
                  aria-label="View post"
                >
                  <div
                    className={cn(
                      !isolateFocusedPost &&
                        "max-h-[calc(1.45em*5)] overflow-hidden text-[15px] leading-[1.45] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:5]",
                    )}
                  >
                  {displayPostTitle ? (
                    <h3
                      className={cn(
                        "flex items-center gap-2 font-normal leading-[1.45]",
                        isolateFocusedPost ? "text-[17px] text-zinc-500 dark:text-zinc-400" : "text-[15px] text-foreground",
                        displayPostTitleLayout?.className,
                      )}
                      dir={displayPostTitleLayout?.dir}
                    >
                      {!hideTitleCategoryIcon && (serviceCategoryMeta?.iconId || serviceCategoryMeta?.id) ? (
                        <CategoryIcon
                          categoryId={serviceCategoryMeta.iconId ?? serviceCategoryMeta.id}
                          className="h-6 w-6 shrink-0"
                        />
                      ) : null}
                      <span className="min-w-0 flex-1">{displayPostTitle}</span>
                      {titleByline}
                    </h3>
                  ) : null}
                  {displayTextOnlyBody ? (
                    <FeedExpandableFreeText
                      text={displayTextOnlyBody}
                      fullText
                      className={cn(
                        isolateFocusedPost ? "mt-4 text-[17px]" : "mt-1 text-[15px]",
                      )}
                    />
                  ) : null}
                  </div>
                </button>
                {postTranslation.showControl ? (
                  <div className="relative z-10 mt-0.5 text-left">
                    <TranslateLinkButton
                      loading={postTranslation.loading}
                      label={postTranslation.controlLabel}
                      onClick={(event) => {
                        event.stopPropagation();
                        event.preventDefault();
                        void postTranslation.toggle();
                      }}
                    />
                  </div>
                ) : null}
              </div>
                <div
                  className={cn(
                    "grid grid-cols-2 gap-x-4 gap-y-4 text-start text-[14px] font-medium text-foreground/85",
                    !focusedContactBox &&
                      "mt-6 border-t border-zinc-200/75 px-4 pt-5 dark:border-zinc-800",
                    focusedContactBox && "px-1 pt-1",
                  )}
                  dir={i18n.dir(i18n.language)}
                >
                  {renderGlobalMetadataLines(true)}
                </div>
              </div>
              {focusedContactBox}
            </div>
          ) : (
            <div
              className={cn(
                focusedContactBox &&
                  cn(cardPadX, "pt-6 md:flex md:items-start md:gap-6"),
              )}
            >
              <div className={cn("min-w-0 flex-1", focusedContactBox && "space-y-5")}>
              <div
                className={cn(
                  "min-w-0",
                  focusedContactBox &&
                    "rounded-2xl bg-zinc-50 p-5 dark:bg-zinc-900/75",
                )}
              >
              {(displayPostTitle || displayPostDescription) && (
                <div
                  className={cn(
                    !focusedContactBox && cardPadX,
                    !focusedContactBox && (
                    isGlobalFeed
                      ? hasMedia
                        ? isolateFocusedPost
                          ? "pt-6"
                          : "pt-0"
                        : isolateFocusedPost
                          ? "pt-6"
                          : "pt-0"
                      : hasMedia
                        ? isolateFocusedPost
                          ? "pt-6"
                          : "pt-2.5"
                        : isolateFocusedPost
                          ? "pt-6"
                          : "pt-2"
                    ),
                    globalFeedContentLayout?.className,
                  )}
                  dir={globalFeedContentLayout?.dir}
                >
                  <div
                    role={!hasMedia ? "button" : undefined}
                    tabIndex={!hasMedia ? 0 : undefined}
                    onClick={!hasMedia ? openPostFromCard : undefined}
                    onKeyDown={
                      !hasMedia
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openPostFromCard();
                            }
                          }
                        : undefined
                    }
                    className={cn(
                      "w-full text-left",
                      !hasMedia && "cursor-pointer active:opacity-90",
                    )}
                    aria-label={!hasMedia ? "View post" : undefined}
                  >
                    {hasMedia ? (
                      <>
                        {displayPostTitle ? (
                          <h3
                            className={cn(
                              "flex items-center gap-2 font-bold leading-snug",
                              isolateFocusedPost ? "text-[17px] text-zinc-500 dark:text-zinc-400" : "text-[15px] text-foreground",
                              displayPostTitleLayout?.className,
                            )}
                            dir={displayPostTitleLayout?.dir}
                          >
                            {!hideTitleCategoryIcon && (serviceCategoryMeta?.iconId || serviceCategoryMeta?.id) ? (
                              <CategoryIcon
                                categoryId={serviceCategoryMeta.iconId ?? serviceCategoryMeta.id}
                                className="h-6 w-6 shrink-0"
                              />
                            ) : null}
                            <span className="min-w-0 flex-1">{displayPostTitle}</span>
                            {titleByline}
                          </h3>
                        ) : null}
                        {displayPostDescription ? (
                          <FeedExpandableFreeText
                            text={displayPostDescription}
                            fullText={isolateFocusedPost}
                            className={cn(
                              isolateFocusedPost ? "text-[17px]" : "text-[15px] line-clamp-1",
                              displayPostTitle && (isolateFocusedPost ? "mt-4" : "mt-1"),
                            )}
                          />
                        ) : null}
                      </>
                    ) : (
                    <div
                      className={cn(
                        !isolateFocusedPost &&
                          "max-h-[calc(1.45em*5)] overflow-hidden text-[15px] leading-[1.45] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:5]",
                      )}
                    >
                    {displayPostTitle ? (
                      <h3
                        className={cn(
                          "flex items-center gap-2 font-normal leading-[1.45]",
                          isolateFocusedPost ? "text-[17px] text-zinc-500 dark:text-zinc-400" : "text-[15px] text-foreground",
                          displayPostTitleLayout?.className,
                        )}
                        dir={displayPostTitleLayout?.dir}
                      >
                        {!hideTitleCategoryIcon && (serviceCategoryMeta?.iconId || serviceCategoryMeta?.id) ? (
                          <CategoryIcon
                            categoryId={serviceCategoryMeta.iconId ?? serviceCategoryMeta.id}
                            className="h-6 w-6 shrink-0"
                          />
                        ) : null}
                        <span className="min-w-0 flex-1">{displayPostTitle}</span>
                        {titleByline}
                      </h3>
                    ) : null}
                    {displayPostDescription ? (
                      <FeedExpandableFreeText
                        text={displayPostDescription}
                        fullText
                        className={cn(
                          isolateFocusedPost ? "text-[17px]" : "text-[15px]",
                          displayPostTitle && (isolateFocusedPost ? "mt-4" : "mt-1"),
                        )}
                      />
                    ) : null}
                    </div>
                    )}
                  </div>
                  {postTranslation.showControl ? (
                    <div className="relative z-10 mt-0.5 text-left">
                      <TranslateLinkButton
                        loading={postTranslation.loading}
                        label={postTranslation.controlLabel}
                        onClick={(event) => {
                          event.stopPropagation();
                          event.preventDefault();
                          void postTranslation.toggle();
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              )}
              </div>
              {showPortraitMediaMeta && !showPortraitMediaOverlay ? (
                <div
                  className={cn(
                    !focusedContactBox &&
                      cn(
                        cardPadX,
                        "mt-6 border-t border-zinc-200/75 pt-5 dark:border-zinc-800",
                      ),
                    focusedContactBox && "px-1 pt-1",
                    "grid grid-cols-2 gap-x-4 gap-y-4 text-[14px] font-medium text-foreground/90",
                    globalFeedContentLayout?.className,
                  )}
                  dir={globalFeedContentLayout?.dir}
                >
                  {renderGlobalMetadataLines(false)}
                </div>
              ) : null}
              </div>
              {focusedContactBox}
            </div>
          )}

          {!isolateFocusedPost && !showPortraitMediaOverlay && ((showFeedActionButton && !(isEventPost && !hasMedia)) || postStatusBadgesRow || listingPriceLabel) ? (
            <div className={cn(cardPadX, "mt-3 flex flex-col items-end gap-2 pb-1")}>
              {postStatusBadgesRow}
              <div className="flex flex-wrap items-center justify-end gap-3">
                {listingPriceLabel ? (
                  <span
                    className={cn(
                      "text-[16px] font-bold",
                      postTypeId === "offer_service"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : requestPostBudgetTextClass,
                    )}
                  >
                    {listingPriceLabel}
                  </span>
                ) : null}
                {isEventPost && !hasMedia ? null : globalFeedCtaButton}
              </div>
            </div>
          ) : postStatusBadgesRow && showPortraitMediaOverlay ? (
            <div className={cn(cardPadX, "mt-3 flex flex-col items-end gap-2 pb-1")}>
              {postStatusBadgesRow}
            </div>
          ) : null}
          {isolateFocusedPost && !hasMedia && currentUserId ? renderEngagementRow() : null}
        </>
        );
      })() : (
        <>
      {/* Community title — shown above caption as a heading */}
      {post.source === "post" && post.post_type_id === "community" && (generatedCopy?.title || post.post_metadata?.title) && (
        <div className={cn(cardPadX, hasMedia ? "pt-1" : "pt-3")}>
          <h3
            {...bidirectionalTextProps(
              generatedCopy?.title || post.post_metadata?.title || "",
              "text-lg font-extrabold leading-snug text-blue-600 dark:text-blue-400",
            )}
          >
            {generatedCopy?.title || post.post_metadata.title}
          </h3>
        </div>
      )}

      {effectiveCaption && (
        <div
          className={cn(
            cardPadX,
            !hasMedia ? "w-full cursor-pointer pb-0 pt-2 active:opacity-90 md:pt-3 md:pb-1" : "pb-0 pt-0 md:pt-0.5 md:pb-1",
            captionLayout?.className,
          )}
          dir={captionLayout?.dir}
          role={!hasMedia ? "button" : undefined}
          tabIndex={!hasMedia ? 0 : undefined}
          onClick={!hasMedia ? openPostFromCard : undefined}
          onKeyDown={
            !hasMedia
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openPostFromCard();
                  }
                }
              : undefined
          }
          aria-label={!hasMedia ? "View post" : undefined}
        >
          <div className={cn("flex-1", captionLayout?.className)} dir={captionLayout?.dir}>
            <p
              {...bidirectionalTextProps(
                effectiveCaption,
                "text-[18px] break-words",
              )}
            >
              <span className="text-[19px] font-black lowercase text-foreground">
                {authorName}
              </span>{" "}
              <span className="mx-1 inline-block align-middle text-[13px] text-muted-foreground">
                •
              </span>{" "}
              <span className={cn("text-[18px]", postFreeTextClassName)}>
                {renderCaptionWithMentions(effectiveCaption)}
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Tagged users (only when there is no media overlay) */}
      {!hasMedia && post.tagged_profiles.length > 0 ? (
        <div className={cn("flex flex-wrap items-center gap-3 pt-2", cardPadX)}>
          <AtSign className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          {post.tagged_profiles.map((t) => (
            <GuestAwareProfileLink
              key={t.id}
              userId={t.id}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            >
              <Avatar className="h-7 w-7">
                <AvatarImage src={t.photo_url ?? undefined} />
                <AvatarFallback className="text-[10px] font-bold">{(t.full_name ?? "?").charAt(0)}</AvatarFallback>
              </Avatar>
              <span>{t.full_name}</span>
            </GuestAwareProfileLink>
          ))}
        </div>
      ) : null}

      {/* Post metadata + compact action button (community posts show title above caption) */}
      {(showFeedMetadataBox || showFeedActionButton || postStatusBadgesRow) && (
        <div className={cn("mt-2 rounded-2xl bg-zinc-100/90 p-3.5 dark:bg-zinc-800/55", cardMarginX, !showFeedMetadataBox && "bg-transparent p-0")}>
          {showFeedMetadataBox ? (
          <div className="space-y-2">
          {post.post_type_id === "request_help" && (
            <>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {post.post_metadata.category ? (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <CategoryIcon
                      categoryId={
                        serviceCategoryMeta?.iconId ??
                        post.post_metadata.category
                      }
                      className="h-4 w-4 shrink-0"
                    />
                    <span>
                      {serviceCategoryMeta?.label ??
                        feedCategoryLabel(
                          t,
                          post.post_metadata.category,
                          post.post_metadata.custom_category ??
                            post.post_metadata.other_type,
                        )}
                    </span>
                  </div>
                ) : null}
                {post.post_metadata.location && (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <MapPinned className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{feedLocationDisplayLabel(t, post.post_metadata.location)}</span>
                  </div>
                )}
                {post.post_metadata.timeframe ? (
                  <div
                    className={cn(
                      "flex items-center gap-1.5 font-bold",
                      whenExpired
                        ? "text-muted-foreground"
                        : isRequestHelpWhenUrgent(post.post_metadata.timeframe)
                          ? requestPostAccentTextClass
                          : "text-foreground",
                    )}
                  >
                    <CalendarDays
                      className={cn(
                        "h-4 w-4 shrink-0",
                        whenExpired
                          ? "text-muted-foreground"
                          : isRequestHelpWhenUrgent(post.post_metadata.timeframe)
                            ? requestPostAccentTextStrongClass
                            : "text-muted-foreground",
                      )}
                    />
                    <span
                      className={cn(
                        !whenExpired &&
                          isRequestHelpWhenUrgent(post.post_metadata.timeframe) &&
                          "uppercase tracking-wide",
                      )}
                    >
                      {feedWhenLabel(t, post.post_metadata, post.created_at, i18n.language) ?? ""}
                    </span>
                  </div>
                ) : null}
              </div>
              {post.post_metadata.budget && (
                <div className={cn("flex items-center gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/50 text-[15px] font-black", requestPostBudgetTextClass)}>
                  <Coins className="h-4 w-4 shrink-0" />
                  <span>₪{post.post_metadata.budget}</span>
                  <span className="text-xs text-muted-foreground font-semibold">
                    {feedRateTypeLabel(t, post.post_metadata.rate_type)}
                  </span>
                </div>
              )}
            </>
          )}

          {post.post_type_id === "offer_service" && (
            <>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {post.post_metadata.service ? (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <CategoryIcon
                      categoryId={
                        serviceCategoryMeta?.iconId ?? post.post_metadata.service
                      }
                      className="h-4 w-4 shrink-0"
                    />
                    <span>
                      {serviceCategoryMeta?.label ??
                        feedCategoryLabel(
                          t,
                          post.post_metadata.service,
                          post.post_metadata.custom_category ??
                            post.post_metadata.other_type,
                        )}
                    </span>
                  </div>
                ) : null}
                {post.post_metadata.location && (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <MapPinned className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{feedLocationDisplayLabel(t, post.post_metadata.location)}</span>
                  </div>
                )}
              </div>
              {post.post_metadata.rate && (
                <div className="flex items-center gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/50 text-[15px] font-black text-emerald-600 dark:text-emerald-400">
                  <Coins className="h-4 w-4 shrink-0" />
                  <span>₪{post.post_metadata.rate}</span>
                  <span className="text-xs text-muted-foreground font-semibold">
                    {feedRateTypeLabel(t, post.post_metadata.rate_type)}
                  </span>
                </div>
              )}
            </>
          )}

          {post.post_type_id === "event" && (
            <div className="space-y-1.5 text-sm">
              {post.post_metadata.event_name && (
                <div className="flex items-center gap-1.5 font-extrabold text-[15px] text-violet-600 dark:text-violet-400">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{post.post_metadata.event_name}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {eventDateTimeLabel ? (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{eventDateTimeLabel}</span>
                  </div>
                ) : null}
                {post.post_metadata.location && (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <MapPinned className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{feedLocationDisplayLabel(t, post.post_metadata.location)}</span>
                  </div>
                )}
                {eventHelpersNeeded != null ? (
                  <div className="flex items-center gap-1.5 text-foreground font-bold">
                    <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>
                      {t("feed.event.helpersNeededLabel", { count: eventHelpersNeeded })}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          )}
          </div>
          ) : null}

          {showFeedActionButton || postStatusBadgesRow ? (
            <div className={cn("flex flex-col items-stretch gap-2 md:items-end", showFeedMetadataBox && "mt-3")}>
              {postStatusBadgesRow}
              {showFeedActionButton ? (
              <button
                type="button"
                onClick={handlePrimaryFeedAction}
                disabled={
                  isAcceptableHelpRequest
                    ? jobAccepting || Boolean(jobAcceptedAt)
                    : chatOpening ||
                      eventJoinBusy ||
                      eventJoinStatus === "accepted" ||
                      eventJoinStatus === "declined"
                }
                className={feedActionButtonClass}
              >
                {isJobRequest ? (
                  jobAccepting ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : null
                ) : chatOpening || eventJoinBusy ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : null}
                <span className="truncate">
                  {isAcceptableHelpRequest ? (
                    jobAcceptedAt ? "Pending confirmation" : t("feed.iCanHelp")
                  ) : null}
                  {!isJobRequest && post.source === "post" && post.post_types && post.post_types.id !== "request_help" ? (
                    <>
                      {post.post_types.id === "offer_service" &&
                        feedContactLabel(t, post.author?.full_name)}
                      {post.post_types.id === "event" &&
                        (isOwnEventPost
                          ? t("feed.event.viewInterestedUsers")
                          : eventJoinStatus === "accepted"
                            ? t("feed.event.selectedHelper")
                            : eventJoinStatus === "declined"
                              ? t("feed.event.declined")
                              : eventJoinStatus === "pending"
                                ? t("feed.event.interested")
                                : t("feed.event.wantToJoin"))}
                    </>
                  ) : null}
                </span>
              </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
        </>
      )}

      {isGlobalFeed && hasMedia
        ? null
        : isolateFocusedPost
          ? null
          : renderEngagementRow()}

      {/* Comments dialog */}
      {!isJobRequest ? (
      <CommentsDialog
        postId={post.id}
        open={commentsOpen}
        postPreview={buildCommentsPostPreview(post)}
        onClose={() => {
          setCommentsOpen(false);
          // Refresh comment count
          void supabase
            .from("profile_post_comments")
            .select("*", { count: "exact", head: true })
            .eq("post_id", post.id)
            .then(({ count }) => {
              if (count != null) setCommentCount(count);
            });
        }}
      />
      ) : (
      <JobRequestCommentsModal
        jobId={post.id}
        isOpen={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCommentAdded={() => {
          void supabase
            .from("job_request_comments")
            .select("*", { count: "exact", head: true })
            .eq("job_request_id", post.id)
            .then(({ count }) => {
              if (count != null) setJobCommentCount(count);
            });
        }}
      />
      )}

      {postMediaItems.length > 0 ? (
        <PostMediaGalleryModal
          open={galleryOpen}
          onClose={() => setGalleryOpen(false)}
          items={postMediaItems}
          initialIndex={galleryIndex}
        />
      ) : null}

      <ShareLinkModal
        open={Boolean(shareModalData)}
        onOpenChange={(open) => {
          if (!open) setShareModalData(null);
        }}
        url={shareModalData?.url ?? ""}
        title={shareModalData?.title ?? ""}
        text={shareModalData?.text ?? ""}
        autoCopied={shareModalData?.autoCopied ?? false}
        preview={shareModalData?.preview}
        onShared={() => void recordPostShare()}
      />

      {saveNoticeOpen ? (
        <div
          className="fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[260] flex justify-center px-4 pointer-events-none"
          aria-live="polite"
        >
          <div className="pointer-events-auto w-full max-w-sm animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-300">
            <div className="rounded-2xl border border-white/10 bg-black/75 p-4 text-white shadow-2xl backdrop-blur-xl ring-1 ring-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                Saved to
              </p>
              <p className="mt-1 text-[15px] font-semibold leading-snug text-white/95">
                <span className="inline-flex items-center gap-1 align-middle">
                  <span className="font-bold text-white">{authorName}</span>
                  {post.author?.is_verified ? (
                    <BadgeCheck
                      className="h-[18px] w-[18px] shrink-0"
                      fill="#0ea5e9"
                      color="#ffffff"
                      aria-label="Verified account"
                    />
                  ) : null}
                </span>
                <span className="font-normal text-white/75">
                  {" "}
                  was added to your{" "}
                  <Link
                    to={savedProfilesHref}
                    className="font-semibold text-amber-300/95 underline decoration-amber-400/50 underline-offset-2 hover:text-amber-200"
                    onClick={() => {
                      clearSaveNoticeTimer();
                      setSaveNoticeOpen(false);
                    }}
                  >
                    saved profiles
                  </Link>
                  .
                </span>
              </p>
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <Avatar className="h-11 w-11 shrink-0 ring-2 ring-white/15">
                  <AvatarImage src={post.author?.photo_url ?? undefined} className="object-cover" alt="" />
                  <AvatarFallback className="bg-white/10 text-sm font-bold text-white">
                    {authorName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-bold tracking-tight">{authorName}</p>
                    {post.author?.is_verified ? (
                      <BadgeCheck
                        className="h-[18px] w-[18px] shrink-0"
                        fill="#0ea5e9"
                        color="#ffffff"
                        aria-label="Verified account"
                      />
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={favoriteBusy}
                  className="w-full rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/12 hover:text-white"
                  onClick={(e) => void undoSavedProfile(e)}
                >
                  Undo
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      <ReportPostDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        reporterId={currentUserId}
        postId={post.source === "post" ? post.id : null}
        jobRequestId={post.source === "job_request" ? post.id : null}
      />
    </div>
  );
}

// ─── Main Feed Component ──────────────────────────────────────────────────────

interface ProfilePostsFeedProps {
  userId?: string;
  isOwnProfile?: boolean;
  filterTaggedUserId?: string;
  filterAuthorId?: string;
  authorNameFilter?: string;
  /** Match post captions/keywords or author names. */
  searchFilter?: string;
  sortOrder?: "newest" | "oldest";
  /** Show only posts liked by this user (new social feed). */
  filterLikedByUserId?: string;
  limit?: number;
  /** Visual context for layout tweaks (e.g. Discover home feed). */
  appearance?: "default" | "discover" | "profile";
  /**
   * What to render in the right-side panel when `appearance === "discover"`.
   *  - "comments" (default): per-post live comments (used by Community Feed page)
   *  - "favorites": YouTube-style "From your favorites" + "Most liked" sidebar
   *    rendered once next to the first post (used by Discovery Home)
   */
  discoverSidePanel?: "comments" | "favorites";
  /** Deep link from share URLs (`/community/feed?post=`). */
  focusPostId?: string | null;
  /** Deep link from shared help requests (`/community/feed?request=`). */
  focusRequestId?: string | null;
  /** Wider post + comments columns for guest community feed on desktop. */
  expandDiscoverLayout?: boolean;
  /** Render posts on the page background (no card surface). */
  plainCards?: boolean;
  /** Filter global feed to a single post type (e.g. request_help). */
  filterPostTypeId?: string | null;
  /** Filter feed to multiple post types (Discover home hire/work tabs). */
  filterPostTypeIds?: string[] | null;
  /** Keep live-availability posts when a post-type filter is also set. */
  includeAvailabilityPosts?: boolean;
  /** Post types shown in the favorites side panel (defaults to feed filter). */
  sidePanelPostTypeIds?: string[] | null;
  /** Pin favorites panel to viewport; scroll panel independently (community feed page). */
  fixedFavoritesSidePanel?: boolean;
  /** Navigate away or handle side-panel post click (Discover home → community feed). */
  onSidePanelPostOpen?: (postId: string) => void;
  /** Scroll to a post in the feed after navigation (no pin-to-top). */
  scrollToPostId?: string | null;
  onScrollToPostDone?: () => void;
  /** Show only the viewer's posts that received comments. */
  filterCommentedOwnPosts?: boolean;
  /** Show only open help requests the viewer accepted. */
  filterAcceptedRequests?: boolean;
  /** Advanced community feed filters (when, budget, my posts, favorites). */
  feedAdvancedFilters?: CommunityFeedAdvancedFilters;
  /**
   * Hide the signed-in user's own open job requests (Discover "Help others").
   * Default: true only when `discoverSidePanel === "favorites"`.
   */
  excludeOwnJobRequests?: boolean;
  /** Unified community feed card layout (Global Posts page). */
  globalFeedLayout?: boolean;
  /** Guest global feed on desktop light mode: grey feed column + white post cards. */
  guestDesktopLightLayout?: boolean;
  /** Side panel rendered by the page wrapper (guest desktop layout). */
  externalFavoritesSidePanel?: boolean;
  /** Viewer location for distance labels on global feed cards. */
  viewerLocation?: ViewerLocation | null;
  /** Filter posts by job / service category. */
  filterCategoryId?: string | null;
  /** When category is `other_help`, further filter by a subcategory id. */
  filterOtherSubcategoryId?: string | null;
  /** Show only the focused post/request — used by isolated offer/request pages. */
  isolateFocusedPost?: boolean;
  /** Reports the resolved focused item to isolated-detail page chrome. */
  onFocusedPostResolved?: (post: FeedPost | null) => void;
  /** Stack comments below the centered post on isolated detail pages. */
  detailStackLayout?: boolean;
  rankingSort?: "most_liked" | "most_commented" | "most_shared" | "near_me" | null;
  /** Increment to open the compose dialog once. Used by the own-profile checklist. */
  openComposeNonce?: number;
  onOwnPostPublished?: () => void;
}

export function ProfilePostsFeed({
  userId,
  isOwnProfile = false,
  filterTaggedUserId,
  filterAuthorId,
  authorNameFilter,
  searchFilter,
  sortOrder = "newest",
  filterLikedByUserId,
  limit,
  appearance = "default",
  discoverSidePanel = "comments",
  focusPostId = null,
  focusRequestId = null,
  expandDiscoverLayout = false,
  plainCards = false,
  filterPostTypeId = null,
  filterPostTypeIds = null,
  includeAvailabilityPosts = false,
  sidePanelPostTypeIds = null,
  fixedFavoritesSidePanel = false,
  onSidePanelPostOpen,
  scrollToPostId = null,
  onScrollToPostDone,
  filterCommentedOwnPosts = false,
  filterAcceptedRequests = false,
  feedAdvancedFilters,
  excludeOwnJobRequests,
  globalFeedLayout = false,
  guestDesktopLightLayout = false,
  externalFavoritesSidePanel = false,
  viewerLocation = null,
  filterCategoryId = null,
  filterOtherSubcategoryId = null,
  isolateFocusedPost = false,
  onFocusedPostResolved,
  detailStackLayout = false,
  rankingSort = null,
  openComposeNonce = 0,
  onOwnPostPublished,
}: ProfilePostsFeedProps) {
  const { t, i18n } = useTranslation();
  const hideOwnJobRequests = excludeOwnJobRequests ?? discoverSidePanel === "favorites";
  const effectivePostTypeFilter = useMemo(() => {
    if (filterPostTypeIds?.length) return filterPostTypeIds;
    if (filterPostTypeId) return [filterPostTypeId];
    return null;
  }, [filterPostTypeId, filterPostTypeIds]);
  const resolvedSidePanelPostTypeIds =
    sidePanelPostTypeIds ?? effectivePostTypeFilter;
  const normalizedFocusPostId = parseProfilePostShareId(focusPostId);
  const normalizedFocusRequestId = parseJobRequestShareId(focusRequestId);
  const normalizedScrollToPostId = parseProfilePostShareId(scrollToPostId);
  const { user, profile: currentProfile } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const [globalVideoUnmuted, setGlobalVideoUnmuted] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);

  const openCompose = useCallback(() => {
    if (!user) {
      openGuestAuthPrompt({ variant: "create" });
      return;
    }
    setComposeOpen(true);
  }, [openGuestAuthPrompt, user]);

  const seenComposeNonceRef = useRef(0);
  useEffect(() => {
    if (!openComposeNonce || openComposeNonce === seenComposeNonceRef.current) return;
    seenComposeNonceRef.current = openComposeNonce;
    openCompose();
  }, [openCompose, openComposeNonce]);
  const [reelsOpenPostId, setReelsOpenPostId] = useState<string | null>(null);
  const [reelCommentsPostId, setReelCommentsPostId] = useState<string | null>(null);
  const deepLinkHandledRef = useRef<string | null>(null);
  const requestDeepLinkHandledRef = useRef<string | null>(null);
  const scrollToPostHandledRef = useRef<string | null>(null);
  const queryClient = useQueryClient();

  const advancedFilters = feedAdvancedFilters;
  const pagedFeed =
    globalFeedLayout && !isolateFocusedPost && limit == null;
  const [visibleCount, setVisibleCount] = useState(FEED_PAGE_SIZE);
  const [fetchCount, setFetchCount] = useState(FEED_PAGE_SIZE * 2);
  const loadMoreLockRef = useRef(false);

  const feedPagingResetKey = [
    userId,
    user?.id,
    filterTaggedUserId,
    filterAuthorId,
    authorNameFilter,
    searchFilter,
    sortOrder,
    filterLikedByUserId,
    filterPostTypeId,
    effectivePostTypeFilter?.join(",") ?? "",
    includeAvailabilityPosts,
    filterCommentedOwnPosts,
    filterAcceptedRequests,
    advancedFilters?.when,
    advancedFilters?.myPostsOnly,
    advancedFilters?.budgetMin,
    advancedFilters?.budgetMax,
    advancedFilters?.favoriteProfilesOnly,
    filterCategoryId,
    filterOtherSubcategoryId,
    rankingSort,
    hideOwnJobRequests,
    i18n.language,
  ].join("|");

  useEffect(() => {
    if (!pagedFeed) return;
    setVisibleCount(FEED_PAGE_SIZE);
    setFetchCount(FEED_PAGE_SIZE * 2);
    loadMoreLockRef.current = false;
  }, [pagedFeed, feedPagingResetKey]);

  const pageLimit = pagedFeed ? fetchCount : limit;

  // Stable query key — used to invalidate/update the cache in realtime handlers.
  const qk = useMemo(() => queryKeys.profilePostsFeed({
    userId,
    viewerUserId: user?.id,
    filterTaggedUserId,
    filterAuthorId,
    authorNameFilter,
    sortOrder,
    filterLikedByUserId,
    filterPostTypeId,
    filterPostTypeIds: effectivePostTypeFilter,
    includeAvailability: includeAvailabilityPosts,
    filterCommentedOwnPosts,
    filterAcceptedRequests,
    feedWhen: advancedFilters?.when ?? null,
    feedMyPostsOnly: advancedFilters?.myPostsOnly ?? false,
    feedBudgetMin: advancedFilters?.budgetMin ?? null,
    feedBudgetMax: advancedFilters?.budgetMax ?? null,
    feedFavoriteProfilesOnly: advancedFilters?.favoriteProfilesOnly ?? false,
    filterCategoryId: filterCategoryId ?? null,
    filterOtherSubcategoryId: filterOtherSubcategoryId ?? null,
    limit: pageLimit,
    viewerLocale: i18n.language,
  }), [
    userId,
    user?.id,
    filterTaggedUserId,
    filterAuthorId,
    authorNameFilter,
    sortOrder,
    filterLikedByUserId,
    filterPostTypeId,
    effectivePostTypeFilter,
    includeAvailabilityPosts,
    filterCommentedOwnPosts,
    filterAcceptedRequests,
    advancedFilters?.when,
    advancedFilters?.myPostsOnly,
    advancedFilters?.budgetMin,
    advancedFilters?.budgetMax,
    advancedFilters?.favoriteProfilesOnly,
    filterCategoryId,
    filterOtherSubcategoryId,
    pageLimit,
    i18n.language,
  ]);

  useProfilePostsFeedRealtime({
    queryClient,
    queryKey: qk,
    viewerUserId: user?.id ?? null,
    viewerLocale: i18n.language,
    userId,
    filterTaggedUserId,
    filterAuthorId,
    authorNameFilter,
    sortOrder,
    filterLikedByUserId,
    filterPostTypeId: filterPostTypeId ?? undefined,
    filterPostTypeIds: effectivePostTypeFilter ?? undefined,
    includeAvailability: includeAvailabilityPosts,
    filterCommentedOwnPosts,
    feedAdvancedFilters: advancedFilters,
    limit: pageLimit,
  });

  // Likes + comments: patch cache in place (no full refetch).
  useRealtimeSubscription(
    { table: "profile_post_likes", event: "*" },
    (payload) => {
      const row = (payload?.new ?? payload?.old) as { post_id?: string; user_id?: string } | undefined;
      const postId = row?.post_id;
      if (!postId) return;
      queryClient.setQueryData<FeedPost[]>(qk, (prev) => {
        if (!prev) return prev;
        const idx = prev.findIndex((p) => p.source === "post" && p.id === postId);
        if (idx === -1) return prev;
        const next = [...prev];
        const p = next[idx] as ProfilePost;
        const isMe = Boolean(user?.id && row?.user_id === user.id);
        if (payload?.eventType === "INSERT") {
          next[idx] = { ...p, like_count: p.like_count + 1, liked_by_me: isMe ? true : p.liked_by_me };
        } else if (payload?.eventType === "DELETE") {
          next[idx] = { ...p, like_count: Math.max(0, p.like_count - 1), liked_by_me: isMe ? false : p.liked_by_me };
        } else {
          void queryClient.invalidateQueries({ queryKey: qk, refetchType: "active" });
          return prev;
        }
        return next;
      });
    },
  );

  useRealtimeSubscription(
    { table: "profile_post_comments", event: "*" },
    (payload) => {
      const row = (payload?.new ?? payload?.old) as { post_id?: string } | undefined;
      const postId = row?.post_id;
      if (!postId) return;
      queryClient.setQueryData<FeedPost[]>(qk, (prev) => {
        if (!prev) return prev;
        const idx = prev.findIndex((p) => p.source === "post" && p.id === postId);
        if (idx === -1) return prev;
        const next = [...prev];
        const p = next[idx] as ProfilePost;
        if (payload?.eventType === "INSERT") {
          next[idx] = { ...p, comment_count: p.comment_count + 1 };
        } else if (payload?.eventType === "DELETE") {
          next[idx] = { ...p, comment_count: Math.max(0, p.comment_count - 1) };
        } else {
          void queryClient.invalidateQueries({ queryKey: qk, refetchType: "active" });
          return prev;
        }
        return next;
      });
    },
  );

  useRealtimeSubscription({ table: "job_requests", event: "*" }, () => {
    if (!userId) {
      void queryClient.invalidateQueries({ queryKey: qk, refetchType: "active" });
    }
  });

  const authorProfile: ProfileSnippet = {
    id: user?.id ?? "",
    full_name: currentProfile?.full_name ?? null,
    photo_url: currentProfile?.photo_url ?? null,
  };

  const { data: fetchedOfferCarouselPosts = [] } = useQuery({
    queryKey: ["feed-offer-carousel-posts"],
    enabled: globalFeedLayout && !isolateFocusedPost,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_posts")
        .select(
          "id, caption, storage_path, media_type, post_type_id, custom_category, post_metadata, ai_generated_copy, created_at, author_id",
        )
        .eq("post_type_id", "offer_service")
        .order("created_at", { ascending: false })
        .limit(24);
      if (error || !Array.isArray(data)) return [];
      const authorIds = [
        ...new Set(data.map((r) => r.author_id).filter(Boolean)),
      ] as string[];
      const ratingByAuthor = new Map<
        string,
        { average_rating?: number | null; total_ratings?: number | null }
      >();
      if (authorIds.length > 0) {
        const { data: authors } = await supabase
          .from("profiles")
          .select("id, average_rating, total_ratings")
          .in("id", authorIds);
        for (const a of (authors ?? []) as Array<{
          id: string;
          average_rating?: number | null;
          total_ratings?: number | null;
        }>) {
          ratingByAuthor.set(a.id, a);
        }
      }
      return data.map((row) => ({
        ...row,
        author: row.author_id ? ratingByAuthor.get(row.author_id) ?? null : null,
        source: "post" as const,
        like_count: 0,
        comment_count: 0,
        liked_by_me: false,
      })) as unknown as Extract<FeedPost, { source: "post" }>[];
    },
  });

  const { data: fetchedHelperCarouselProfiles = [] } = useQuery({
    queryKey: ["feed-helper-carousel-profiles"],
    enabled: globalFeedLayout && !isolateFocusedPost,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, city, categories, average_rating, total_ratings")
        .or("is_admin.is.null,is_admin.eq.false")
        .not("full_name", "is", null)
        .not("categories", "is", null)
        .order("updated_at", { ascending: false, nullsFirst: false })
        .limit(24);
      if (error || !Array.isArray(data)) return [];
      return (data as FeedCarouselHelperProfile[]).filter(
        (p) =>
          Boolean(p.full_name?.trim()) &&
          Array.isArray(p.categories) &&
          p.categories.length > 0,
      );
    },
  });

  const fetchPosts = useCallback(async (): Promise<FeedPost[]> => {
    try {
      const currentUserId = user?.id ?? null;
      // 0. Resolve author search if name provided
      let resolvedAuthorIds: string[] = [];
      if (authorNameFilter && authorNameFilter.trim().length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id")
          .ilike("full_name", `%${authorNameFilter.trim()}%`)
          .limit(10);
        if (profiles) resolvedAuthorIds = profiles.map((p) => p.id);
      }
      if (searchFilter && searchFilter.trim().length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id")
          .ilike("full_name", `%${searchFilter.trim()}%`)
          .limit(25);
        if (profiles) resolvedAuthorIds = profiles.map((p) => p.id);
      }

      // 1. Optional: liked-only filter (per user)
      let likedPostIds: string[] | null = null;
      if (filterLikedByUserId) {
        const { data: likedRows, error: likedErr } = await supabase
          .from("profile_post_likes")
          .select("post_id, created_at")
          .eq("user_id", filterLikedByUserId)
          .order("created_at", { ascending: false })
          .limit(200);
        if (likedErr) throw likedErr;
        likedPostIds = (likedRows ?? []).map((r) => r.post_id as string);
        if (likedPostIds.length === 0) {
          return [];
        }
      }

      let commentedOwnPostIds: string[] | null = null;
      if (filterCommentedOwnPosts && currentUserId) {
        const { data: ownPosts, error: ownErr } = await supabase
          .from("profile_posts")
          .select("id")
          .eq("author_id", currentUserId);
        if (ownErr) throw ownErr;
        const ownIds = (ownPosts ?? []).map((p) => p.id as string);
        if (ownIds.length === 0) return [];

        const { data: commentRows, error: commentErr } = await supabase
          .from("profile_post_comments")
          .select("post_id")
          .in("post_id", ownIds);
        if (commentErr) throw commentErr;
        commentedOwnPostIds = [
          ...new Set((commentRows ?? []).map((r) => r.post_id as string)),
        ];
        if (commentedOwnPostIds.length === 0) return [];
      }

      let favoriteAuthorIds: string[] | null = null;
      if (advancedFilters?.favoriteProfilesOnly && currentUserId) {
        const { data: favRows, error: favErr } = await supabase
          .from("profile_favorites")
          .select("favorite_user_id")
          .eq("user_id", currentUserId);
        if (favErr) throw favErr;
        favoriteAuthorIds = (favRows ?? []).map((r) => r.favorite_user_id as string);
        if (favoriteAuthorIds.length === 0) return [];
      }

      const effectiveAuthorId =
        advancedFilters?.myPostsOnly && currentUserId
          ? currentUserId
          : filterAuthorId;

      if (filterAcceptedRequests) {
        if (!currentUserId) return [];

        let jobRequestRows = await fetchAcceptedJobRequestsForFeed(
          currentUserId,
          sortOrder,
        );

        if (effectiveAuthorId) {
          jobRequestRows = jobRequestRows.filter(
            (r) => r.client_id === effectiveAuthorId,
          );
        } else if (favoriteAuthorIds) {
          jobRequestRows = jobRequestRows.filter(
            (r) => r.client_id && favoriteAuthorIds.includes(r.client_id),
          );
        }

        if (advancedFilters) {
          jobRequestRows = jobRequestRows.filter((r) =>
            jobRequestMatchesFeedFilters(r, {
              when: advancedFilters.when,
              budgetMin: advancedFilters.budgetMin,
              budgetMax: advancedFilters.budgetMax,
            }),
          );
        }

        if (jobRequestRows.length === 0) return [];

        const profileIds = new Set<string>([currentUserId]);
        jobRequestRows.forEach((r) => {
          if (r.client_id) profileIds.add(r.client_id);
        });

        const idList = [...profileIds].slice(0, 200);
        const { data: profilesData, error: profErr } = await supabase
          .from("profiles")
          .select("id, full_name, photo_url, is_verified, telegram_username, role, city, bio, whatsapp_number_e164, share_whatsapp, share_telegram, average_rating, total_ratings")
          .in("id", idList);
        if (profErr) throw profErr;

        const profileMap = new Map<string, ProfileSnippet>(
          (profilesData ?? []).map((p) => [p.id as string, p as ProfileSnippet]),
        );

        const jobRequestFeedRaw: JobRequestFeedPost[] = jobRequestRows.map((r) =>
          mapOpenHelpRequestToFeedPost(r, profileMap.get(r.client_id ?? "")),
        );
        const jobRequestEngagement = await fetchJobRequestEngagement(
          jobRequestFeedRaw.map((p) => p.id),
          currentUserId,
        );
        return applyJobRequestEngagement(jobRequestFeedRaw, jobRequestEngagement);
      }

      // 2. Fetch profile posts
      let query = supabase
        .from("profile_posts")
        .select("id, author_id, caption, media_type, storage_path, tagged_user_ids, created_at, post_type_id, post_metadata, custom_category, ai_generated_copy, original_language, post_types (id, name, emoji, color)");

      if (filterLikedByUserId && likedPostIds) {
        query = query.in("id", likedPostIds);
      } else if (commentedOwnPostIds) {
        query = query.in("id", commentedOwnPostIds);
      } else {
        let authorIds: string[] | null = null;
        if (userId) {
          authorIds = [userId];
        } else if (
          authorNameFilter &&
          authorNameFilter.trim().length > 0 &&
          !searchFilter?.trim()
        ) {
          if (resolvedAuthorIds.length === 0) return [];
          authorIds = resolvedAuthorIds;
        } else if (effectiveAuthorId && favoriteAuthorIds) {
          authorIds = favoriteAuthorIds.includes(effectiveAuthorId)
            ? [effectiveAuthorId]
            : [];
          if (authorIds.length === 0) return [];
        } else if (effectiveAuthorId) {
          authorIds = [effectiveAuthorId];
        } else if (favoriteAuthorIds) {
          authorIds = favoriteAuthorIds;
        }

        if (authorIds?.length === 1) {
          query = query.eq("author_id", authorIds[0]);
        } else if (authorIds && authorIds.length > 1) {
          query = query.in("author_id", authorIds);
        }
      }

      if (filterTaggedUserId) {
        query = query.contains("tagged_user_ids", [filterTaggedUserId]);
      }

      if (searchFilter?.trim()) {
        const term = searchFilter.trim().replace(/[%_,()]/g, " ");
        const authorClause = resolvedAuthorIds.length
          ? `,author_id.in.(${resolvedAuthorIds.join(",")})`
          : "";
        query = query.or(`caption.ilike.%${term}%${authorClause}`);
      }

      if (effectivePostTypeFilter?.length) {
        query = query.in("post_type_id", effectivePostTypeFilter);
      } else if (filterPostTypeId) {
        query = query.eq("post_type_id", filterPostTypeId);
      }

      const includesRequestHelp =
        !effectivePostTypeFilter?.length ||
        effectivePostTypeFilter.includes("request_help");
      const hasPostTypeFilter = Boolean(effectivePostTypeFilter?.length);

      const limitPosts = pageLimit ?? (userId ? 50 : 100);
      const limitAvail = pageLimit ?? (userId ? 20 : 50);
      const skipAvailability =
        Boolean(filterLikedByUserId) ||
        Boolean(filterCommentedOwnPosts) ||
        Boolean(advancedFilters?.myPostsOnly) ||
        Boolean(advancedFilters?.favoriteProfilesOnly) ||
        (hasPostTypeFilter && !includeAvailabilityPosts) ||
        (Boolean(filterPostTypeId) && filterPostTypeId !== "request_help") ||
        (advancedFilters?.when !== "any" && !includesRequestHelp) ||
        (advancedFilters?.budgetMin != null && !includesRequestHelp) ||
        (advancedFilters?.budgetMax != null && !includesRequestHelp);

      const skipJobRequests =
        Boolean(filterLikedByUserId) ||
        Boolean(filterCommentedOwnPosts) ||
        Boolean(filterTaggedUserId) ||
        (hasPostTypeFilter && !includesRequestHelp) ||
        (Boolean(filterPostTypeId) &&
          filterPostTypeId !== "request_help" &&
          filterPostTypeId !== null);
      const profilePostsPromise = query
        .order("created_at", { ascending: sortOrder === "oldest" })
        .limit(limitPosts);

      const nowIso = new Date().toISOString();
      const availPromise = !skipAvailability
        ? (() => {
          let availQuery = supabase
            .from("community_posts")
            .select(
              "id, category, title, note, expires_at, availability_payload, created_at, author_id",
            )
            .eq("status", "active")
            .gt("expires_at", nowIso);
          if (userId) {
            availQuery = availQuery.eq("author_id", userId);
          } else if (filterAuthorId) {
            availQuery = availQuery.eq("author_id", filterAuthorId);
          } else if (authorNameFilter && authorNameFilter.trim().length > 0) {
            if (resolvedAuthorIds.length > 0) {
              availQuery = availQuery.in("author_id", resolvedAuthorIds);
            } else {
              availQuery = availQuery.eq(
                "author_id",
                "00000000-0000-0000-0000-000000000000",
              );
            }
          }
          return availQuery
            .order("created_at", { ascending: sortOrder === "oldest" })
            .limit(limitAvail);
        })()
        : Promise.resolve({ data: [] as Record<string, unknown>[], error: null });

      const jobRequestsPromise = !skipJobRequests
        ? userId
          ? fetchClientOpenJobRequestsForFeed(userId)
              .then((data) => ({ data, error: null }))
              .catch((error: unknown) => ({
                data: [] as DiscoverOpenHelpRequestRow[],
                error,
              }))
          : supabase.rpc("get_discover_open_help_requests", { p_limit: limitPosts })
        : Promise.resolve({ data: [] as DiscoverOpenHelpRequestRow[], error: null });

      const [{ data: profilePostRows, error: ppErr }, availRes, jobRes] =
        await Promise.all([profilePostsPromise, availPromise, jobRequestsPromise]);

      if (ppErr) throw ppErr;
      if (availRes.error) throw availRes.error;
      const availRows = !skipAvailability ? (availRes.data ?? []) : [];
      let jobRequestRows =
        !skipJobRequests && !jobRes.error
          ? ((jobRes.data ?? []) as DiscoverOpenHelpRequestRow[]).filter((r) => {
              if (r.status == null || r.status === "") return true;
              return isJobOpenForDiscoverListing(String(r.status));
            })
          : [];

      if (currentUserId && hideOwnJobRequests) {
        jobRequestRows = jobRequestRows.filter(
          (r) =>
            !r.client_id ||
            r.client_id !== currentUserId ||
            r.id === normalizedFocusRequestId,
        );
      }

      if (advancedFilters?.myPostsOnly && currentUserId) {
        jobRequestRows = jobRequestRows.filter(
          (r) => r.client_id === currentUserId,
        );
      }

      if (effectiveAuthorId) {
        jobRequestRows = jobRequestRows.filter((r) => r.client_id === effectiveAuthorId);
      } else if (favoriteAuthorIds) {
        jobRequestRows = jobRequestRows.filter(
          (r) => r.client_id && favoriteAuthorIds.includes(r.client_id),
        );
      }

      if (advancedFilters) {
        jobRequestRows = jobRequestRows.filter((r) =>
          jobRequestMatchesFeedFilters(r, {
            when: advancedFilters.when,
            budgetMin: advancedFilters.budgetMin,
            budgetMax: advancedFilters.budgetMax,
          }),
        );
      }

      const rawPosts = (profilePostRows ?? []) as {
        id: string;
        author_id: string;
        caption: string | null;
        media_type: "image" | "video" | null;
        storage_path: string | null;
        tagged_user_ids: string[];
        created_at: string;
        post_type_id?: string | null;
        post_types?: any | null;
        post_metadata?: any | null;
        custom_category?: string | null;
        ai_generated_copy?: unknown;
      }[];

      // Keep liked page order stable (by like time) when requested.
      if (filterLikedByUserId && likedPostIds) {
        const idx = new Map(likedPostIds.map((id, i) => [id, i]));
        rawPosts.sort((a, b) => (idx.get(a.id) ?? 0) - (idx.get(b.id) ?? 0));
      }

      // 3. Collect all user IDs to resolve profiles
      const allTaggedIds = new Set<string>();
      rawPosts.forEach((p) => p.tagged_user_ids.forEach((id) => allTaggedIds.add(id)));

      const profileIds = new Set<string>();
      if (userId) profileIds.add(userId);
      if (currentUserId) profileIds.add(currentUserId);

      rawPosts.forEach((p) => profileIds.add(p.author_id));
      availRows.forEach((r) => profileIds.add(r.author_id as string));
      jobRequestRows.forEach((r) => {
        if (r.client_id) profileIds.add(r.client_id);
      });

      const idList = [...profileIds, ...allTaggedIds].slice(0, 200);
      const postIds = rawPosts.map((p) => p.id);
      const eventPostIds = rawPosts
        .filter((p) => p.post_type_id === "event")
        .map((p) => p.id);

      const [profRes, likedRes, engRes, shareRes, fpRes, eventHelperRes] =
        await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, photo_url, is_verified, telegram_username, role, city, bio, whatsapp_number_e164, share_whatsapp, share_telegram, average_rating, total_ratings")
          .in("id", idList),
        currentUserId && postIds.length > 0
          ? supabase
            .from("profile_post_likes")
            .select("post_id")
            .eq("user_id", currentUserId)
            .in("post_id", postIds)
          : Promise.resolve({ data: [] as { post_id: string }[], error: null }),
        postIds.length > 0
          ? supabase.rpc("get_profile_post_engagement_counts", {
            p_post_ids: postIds,
          })
          : Promise.resolve({
            data: [] as {
              post_id: string;
              like_count: number | string;
              comment_count: number | string;
            }[],
            error: null,
          }),
        postIds.length > 0
          ? supabase.rpc("get_profile_post_share_stats", { p_post_ids: postIds })
          : Promise.resolve({ data: [] as unknown[], error: null }),
        idList.length > 0
          ? supabase.from("freelancer_profiles").select("user_id, live_until").in("user_id", idList)
          : Promise.resolve({
            data: [] as { user_id: string; live_until: string | null }[],
            error: null,
          }),
        eventPostIds.length > 0
          ? fetchEventPostHelperCounts(supabase, eventPostIds)
          : Promise.resolve(new Map()),
      ]);

      if (fpRes.error) {
        console.warn("[ProfilePostsFeed] freelancer_profiles live_until:", fpRes.error);
      }

      const liveUntilByUser = new Map<string, string | null>();
      for (const row of fpRes.data ?? []) {
        liveUntilByUser.set(row.user_id as string, (row as { live_until: string | null }).live_until);
      }

      const profilesData = profRes.data;
      const profileMap = new Map<string, ProfileSnippet>(
        (profilesData ?? []).map((p) => {
          const id = p.id as string;
          const snippet: ProfileSnippet = {
            ...(p as ProfileSnippet),
            live_until: liveUntilByUser.get(id) ?? null,
          };
          return [id, snippet];
        }),
      );

      const myLikedPostIds = new Set<string>(
        (likedRes.data ?? []).map((r) => r.post_id as string),
      );

      const likeCountMap = new Map<string, number>();
      const commentCountMap = new Map<string, number>();
      if (engRes.error) {
        console.warn(
          "[ProfilePostsFeed] get_profile_post_engagement_counts",
          engRes.error,
        );
      } else {
        for (const row of engRes.data ?? []) {
          const r = row as {
            post_id: string;
            like_count: number | string;
            comment_count: number | string;
          };
          likeCountMap.set(r.post_id, Number(r.like_count));
          commentCountMap.set(r.post_id, Number(r.comment_count));
        }
      }

      const shareStatsMap = new Map<
        string,
        { click: number; distinct: number }
      >();
      if (shareRes.error) {
        console.warn("[ProfilePostsFeed] get_profile_post_share_stats", shareRes.error);
      } else {
        for (const row of shareRes.data ?? []) {
          const r = row as {
            post_id: string;
            click_count: number | string;
            distinct_user_count: number | string;
          };
          shareStatsMap.set(r.post_id, {
            click: Number(r.click_count),
            distinct: Number(r.distinct_user_count),
          });
        }
      }

      const eventHelperCountMap =
        eventHelperRes instanceof Map
          ? eventHelperRes
          : new Map<string, { accepted_count: number }>();

      // 7. Build profile posts
      const profilePostsFeed: ProfilePost[] = await withProfilePostTranslationOverlays(
        rawPosts.map((p) => ({
        id: p.id,
        author_id: p.author_id,
        caption: p.caption,
        media_type: p.media_type,
        storage_path: p.storage_path,
        tagged_user_ids: p.tagged_user_ids,
        created_at: p.created_at,
        author: profileMap.get(p.author_id),
        like_count: likeCountMap.get(p.id) ?? 0,
        comment_count: commentCountMap.get(p.id) ?? 0,
        share_click_count: shareStatsMap.get(p.id)?.click ?? 0,
        share_distinct_user_count: shareStatsMap.get(p.id)?.distinct ?? 0,
        liked_by_me: myLikedPostIds.has(p.id),
        tagged_profiles: p.tagged_user_ids
          .map((id) => profileMap.get(id))
          .filter(Boolean) as ProfileSnippet[],
        source: "post" as const,
        post_type_id: p.post_type_id,
        post_types: Array.isArray(p.post_types) ? p.post_types[0] : (p.post_types || null),
        post_metadata: mergeProfilePostMetadata(
          p.post_metadata as Record<string, unknown> | null | undefined,
          p.custom_category,
        ),
        ai_generated_copy: parseGeneratedPostCopy(p.ai_generated_copy),
        event_accepted_helpers_count:
          p.post_type_id === "event"
            ? (eventHelperCountMap.get(p.id)?.accepted_count ?? 0)
            : undefined,
        original_language: (p as { original_language?: string | null }).original_language ?? null,
        translation_overlay: null,
      })),
        i18n.language,
      );

      const filteredProfilePosts = advancedFilters
        ? profilePostsFeed.filter((p) =>
            postMatchesAdvancedFeedFilters(p, advancedFilters),
          )
        : profilePostsFeed;

      // 8. Build availability posts (merged as regular posts)
      const availFeed: AvailabilityPost[] = (availRows ?? []).map((r) => ({
        id: r.id as string,
        author_id: r.author_id as string,
        caption: (r.note as string | null) ?? (r.title as string | null),
        media_type: null,
        storage_path: null,
        tagged_user_ids: [],
        created_at: r.created_at as string,
        author: profileMap.get(r.author_id as string),
        like_count: 0,
        comment_count: 0,
        share_click_count: 0,
        share_distinct_user_count: 0,
        liked_by_me: false,
        tagged_profiles: [],
        source: "availability",
        category: r.category as string,
        availability_payload: (r.availability_payload as AvailabilityPayload | null) ?? null,
      }));

      // 9. Merge job requests (create-flow open help) into global feed
      const jobRequestFeedRaw: JobRequestFeedPost[] = jobRequestRows.map((r) =>
        mapOpenHelpRequestToFeedPost(r, profileMap.get(r.client_id ?? "")),
      );
      const jobRequestEngagement = await fetchJobRequestEngagement(
        jobRequestFeedRaw.map((p) => p.id),
        currentUserId,
      );
      const jobRequestFeed = applyJobRequestEngagement(
        jobRequestFeedRaw,
        jobRequestEngagement,
      );

      const linkedJobIdsFromProfilePosts = collectLinkedJobRequestIdsFromProfilePosts(
        filteredProfilePosts,
      );
      const pickupDetailsByJobId = new Map<string, Record<string, unknown>>();
      for (const row of jobRequestRows) {
        if (row.service_type === "pickup_delivery" && row.service_details) {
          pickupDetailsByJobId.set(row.id, row.service_details);
        }
      }
      const missingPickupJobIds = [...linkedJobIdsFromProfilePosts].filter(
        (id) => !pickupDetailsByJobId.has(id),
      );
      if (missingPickupJobIds.length > 0) {
        const { data: extraJobs } = await supabase
          .from("job_requests")
          .select("id, service_type, service_details")
          .in("id", missingPickupJobIds);
        for (const extra of extraJobs ?? []) {
          const extraRow = extra as {
            id: string;
            service_type: string | null;
            service_details: Record<string, unknown> | null;
          };
          if (
            extraRow.service_type === "pickup_delivery" &&
            extraRow.service_details &&
            typeof extraRow.service_details === "object"
          ) {
            pickupDetailsByJobId.set(extraRow.id, extraRow.service_details);
          }
        }
      }
      const profilePostsWithPickup = filteredProfilePosts.map((p) => {
        const jobId = linkedJobRequestIdFromPost(p);
        if (!jobId) return p;
        const details = pickupDetailsByJobId.get(jobId);
        if (!details) return p;
        return {
          ...p,
          post_metadata: {
            ...(p.post_metadata ?? {}),
            from_address: details.from_address ?? p.post_metadata?.from_address,
            from_lat: details.from_lat ?? p.post_metadata?.from_lat,
            from_lng: details.from_lng ?? p.post_metadata?.from_lng,
            to_address: details.to_address ?? p.post_metadata?.to_address,
            to_lat: details.to_lat ?? p.post_metadata?.to_lat,
            to_lng: details.to_lng ?? p.post_metadata?.to_lng,
          },
        };
      });
      const dedupedJobRequestFeed = jobRequestFeed.filter(
        (j) => !linkedJobIdsFromProfilePosts.has(j.id),
      );

      // 10. Merge and sort by created_at
      let merged: FeedPost[] = [...profilePostsWithPickup, ...availFeed, ...dedupedJobRequestFeed].sort(
        (a, b) => {
          const timeA = new Date(a.created_at).getTime();
          const timeB = new Date(b.created_at).getTime();
          return sortOrder === "oldest" ? timeA - timeB : timeB - timeA;
        }
      );

      // Client-side category filtering
      if (filterCategoryId && filterCategoryId !== "all" && filterCategoryId !== "all_help") {
        const target = filterCategoryId;
        merged = merged.filter((post) => {
          if (post.source === "availability") {
            return (post as any).category === target;
          }
          if (post.source === "job_request") {
            return post.post_metadata?.category === target;
          }
          if (post.source === "post") {
            const typeId = post.post_type_id ?? post.post_types?.id ?? null;
            if (typeId === "community" || typeId === "event") {
              return true;
            }
            if (typeId === "request_help") {
              return post.post_metadata?.category === target;
            }
            if (typeId === "offer_service") {
              const meta = post.post_metadata as Record<string, unknown> | null | undefined;
              return meta?.service === target || meta?.category === target;
            }
            return false;
          }
          return false;
        });

        // Narrow "Other help" by the chosen subcategory.
        if (target === "other_help" && filterOtherSubcategoryId) {
          const sub = filterOtherSubcategoryId;
          merged = merged.filter((post) => {
            if (post.source === "job_request") {
              return (post.post_metadata as any)?.other_type === sub;
            }
            if (post.source === "post") {
              const typeId = post.post_type_id ?? post.post_types?.id ?? null;
              if (typeId === "community" || typeId === "event") {
                return true;
              }
              return (post.post_metadata as any)?.custom_category === sub;
            }
            // Availability (live helpers) have no subcategory tagging.
            return false;
          });
        }
      }

      if (effectivePostTypeFilter?.length) {
        merged = merged.filter((post) => {
          if (post.source === "job_request") {
            return effectivePostTypeFilter.includes("request_help");
          }
          if (post.source === "availability") return includeAvailabilityPosts;
          if (post.source === "post") {
            const typeId = post.post_type_id ?? post.post_types?.id ?? null;
            return typeId != null && effectivePostTypeFilter.includes(typeId);
          }
          return false;
        });
      }

      if (pageLimit != null) {
        merged = merged.slice(0, pageLimit);
      }

      return merged;
    } catch (e) {
      console.error("[ProfilePostsFeed] fetchPosts", e);
      return [];
    }
  }, [
    userId,
    user?.id,
    filterTaggedUserId,
    filterAuthorId,
    authorNameFilter,
    searchFilter,
    sortOrder,
    filterLikedByUserId,
    filterPostTypeId,
    effectivePostTypeFilter,
    includeAvailabilityPosts,
    filterCommentedOwnPosts,
    filterAcceptedRequests,
    advancedFilters,
    filterCategoryId,
    filterOtherSubcategoryId,
    pageLimit,
    hideOwnJobRequests,
    normalizedFocusRequestId,
    i18n.language,
  ]);

  const {
    data: posts = [],
    isPending: feedPending,
    isFetching: feedFetching,
  } = useQuery({
    queryKey: qk,
    staleTime: 0,
    gcTime: 10 * 60 * 1000,
    queryFn: fetchPosts,
    enabled: !isolateFocusedPost,
    placeholderData: pagedFeed
      ? (previousData, previousQuery) => {
          if (previousData == null || !previousQuery) return undefined;
          const prevKey = previousQuery.queryKey;
          if (!Array.isArray(prevKey) || prevKey.length !== qk.length) return undefined;
          const sameFilters = qk.slice(0, -1).every((part, i) => Object.is(part, prevKey[i]));
          return sameFilters ? previousData : undefined;
        }
      : undefined,
  });

  const focusedPostCoreKey = useMemo(
    () => queryKeys.profilePostCore(normalizedFocusPostId),
    [normalizedFocusPostId],
  );

  const {
    data: focusedPostCore,
    isPending: focusedPostPending,
  } = useQuery({
    queryKey: focusedPostCoreKey,
    enabled: Boolean(normalizedFocusPostId),
    staleTime: 60_000,
    queryFn: () => fetchProfilePostCore(normalizedFocusPostId!),
  });

  const { data: focusedPostExtras } = useQuery({
    queryKey: queryKeys.profilePostExtras(
      normalizedFocusPostId,
      user?.id,
      i18n.language,
    ),
    enabled: Boolean(focusedPostCore?.id),
    staleTime: 60_000,
    queryFn: () =>
      fetchProfilePostExtras(
        focusedPostCore as FetchedProfilePost,
        user?.id ?? null,
        i18n.language,
      ),
  });

  const focusedPost = useMemo(() => {
    if (!focusedPostCore) return focusedPostCore;
    if (!focusedPostExtras) return focusedPostCore;
    return applyProfilePostExtras(
      focusedPostCore as FetchedProfilePost,
      focusedPostExtras,
    );
  }, [focusedPostCore, focusedPostExtras]);

  const allowRequestDeepLink =
    Boolean(normalizedFocusRequestId) &&
    (!effectivePostTypeFilter?.length ||
      effectivePostTypeFilter.includes("request_help")) &&
    (!filterPostTypeId || filterPostTypeId === "request_help") &&
    !filterAcceptedRequests;

  const allowPostDeepLink =
    Boolean(normalizedFocusPostId) && !filterAcceptedRequests;

  const handleSidePanelPostOpen = useCallback(
    (postId: string) => {
      if (onSidePanelPostOpen) {
        onSidePanelPostOpen(postId);
        return;
      }
      scrollToFeedItemWhenReady(postId, "post", {
        topInset: appearance === "discover" ? 96 : 12,
      });
    },
    [appearance, onSidePanelPostOpen],
  );

  const {
    data: focusedRequest,
    isPending: focusedRequestPending,
  } = useQuery({
    queryKey: queryKeys.jobRequestById(normalizedFocusRequestId, user?.id),
    enabled: allowRequestDeepLink,
    staleTime: 60_000,
    queryFn: () =>
      fetchJobRequestForFeedById(normalizedFocusRequestId!, user?.id ?? null),
  });

  const isFocusedFeedItem = useCallback(
    (post: FeedPost) => {
      if (
        allowPostDeepLink &&
        normalizedFocusPostId &&
        post.id === normalizedFocusPostId &&
        post.source === "post"
      ) {
        return true;
      }
      if (
        allowRequestDeepLink &&
        normalizedFocusRequestId &&
        post.id === normalizedFocusRequestId &&
        post.source === "job_request"
      ) {
        return true;
      }
      return false;
    },
    [
      allowPostDeepLink,
      allowRequestDeepLink,
      normalizedFocusPostId,
      normalizedFocusRequestId,
    ],
  );

  const displayPosts = useMemo(() => {
    if (isolateFocusedPost) {
      if (normalizedFocusPostId) {
        const match =
          focusedPost?.id === normalizedFocusPostId && focusedPost.source === "post"
            ? focusedPost
            : null;
        return match ? [match] : [];
      }
      if (normalizedFocusRequestId) {
        const match =
          focusedRequest?.id === normalizedFocusRequestId &&
          focusedRequest.source === "job_request"
            ? focusedRequest
            : null;
        return match ? [match] : [];
      }
      return [];
    }

    let result = posts;

    if (allowPostDeepLink && normalizedFocusPostId) {
      const inFeed = result.find(
        (p) => p.id === normalizedFocusPostId && p.source === "post",
      );
      const focusedCandidate =
        focusedPost?.id === normalizedFocusPostId ? focusedPost : null;
      const match = inFeed ?? focusedCandidate;
      if (match) {
        result = [
          match,
          ...result.filter(
            (p) => !(p.id === normalizedFocusPostId && p.source === "post"),
          ),
        ];
        debugProfilePostDeepLink("displayPosts: pinned shared post", {
          focusPostId: normalizedFocusPostId,
          matchSource: inFeed ? "feed" : "focusedPostQuery",
          displayCount: result.length,
          firstPostId: result[0]?.id ?? null,
        });
      }
    }

    if (allowRequestDeepLink && normalizedFocusRequestId) {
      const match =
        result.find(
          (p) =>
            p.id === normalizedFocusRequestId && p.source === "job_request",
        ) ??
        (focusedRequest?.id === normalizedFocusRequestId ? focusedRequest : null);
      if (match) {
        result = [
          match,
          ...result.filter(
            (p) =>
              !(
                p.id === normalizedFocusRequestId && p.source === "job_request"
              ),
          ),
        ];
      }
    }

    if (rankingSort) {
      result = [...result].sort((a, b) => {
        if (rankingSort === "most_liked") return b.like_count - a.like_count;
        if (rankingSort === "most_commented") return b.comment_count - a.comment_count;
        if (rankingSort === "most_shared") {
          return b.share_click_count - a.share_click_count;
        }
        const distance = (post: FeedPost) => {
          if (viewerLocation?.lat == null || viewerLocation?.lng == null) return Number.POSITIVE_INFINITY;
          const source = post as FeedPost & {
            location_lat?: number | null;
            location_lng?: number | null;
            post_metadata?: Record<string, unknown> | null;
          };
          const lat = Number(source.location_lat ?? source.post_metadata?.location_lat);
          const lng = Number(source.location_lng ?? source.post_metadata?.location_lng);
          return Number.isFinite(lat) && Number.isFinite(lng)
            ? haversineDistanceKm(viewerLocation.lat, viewerLocation.lng, lat, lng)
            : Number.POSITIVE_INFINITY;
        };
        return distance(a) - distance(b);
      });
    }

    return result;
  }, [
    posts,
    focusedPost,
    focusedRequest,
    isolateFocusedPost,
    normalizedFocusPostId,
    normalizedFocusRequestId,
    allowPostDeepLink,
    allowRequestDeepLink,
    rankingSort,
    viewerLocation,
    filterPostTypeId,
    effectivePostTypeFilter,
  ]);

  const renderedPosts = pagedFeed
    ? displayPosts.slice(0, Math.min(displayPosts.length, visibleCount + FEED_PAGE_SIZE))
    : displayPosts;
  const lookaheadSkeletonCount =
    pagedFeed && feedFetching
      ? Math.max(
          0,
          Math.min(FEED_PAGE_SIZE, visibleCount + FEED_PAGE_SIZE - displayPosts.length),
        )
      : 0;
  const fetchedAll = displayPosts.length < fetchCount;
  const canLoadMore =
    pagedFeed &&
    displayPosts.length > 0 &&
    (visibleCount < displayPosts.length || !fetchedAll);

  const loadMore = useCallback(() => {
    if (!pagedFeed || loadMoreLockRef.current) return;
    loadMoreLockRef.current = true;
    setVisibleCount((shown) => {
      const nextShown = shown + FEED_PAGE_SIZE;
      if (!fetchedAll) {
        setFetchCount((fetched) => Math.max(fetched, nextShown + FEED_PAGE_SIZE));
      }
      return nextShown;
    });
  }, [pagedFeed, fetchedAll]);

  useEffect(() => {
    if (feedFetching) return;
    loadMoreLockRef.current = false;
  }, [feedFetching, visibleCount, fetchCount]);

  useEffect(() => {
    if (!pagedFeed) return;
    const upcoming = renderedPosts.slice(Math.max(0, visibleCount));
    for (const post of upcoming) {
      if (post.media_type !== "image" || !post.storage_path) continue;
      const href = optimizedMediaUrl.hero(
        publicProfileMediaPublicUrl(post.storage_path),
      );
      if (href) preloadProfilePostImage(href);
    }
  }, [pagedFeed, renderedPosts, visibleCount]);

  useEffect(() => {
    if (!isolateFocusedPost || !onFocusedPostResolved) return;
    onFocusedPostResolved(displayPosts[0] ?? null);
  }, [displayPosts, isolateFocusedPost, onFocusedPostResolved]);

  useEffect(() => {
    const first = displayPosts[0];
    if (!first?.storage_path || first.media_type !== "image") return;
    const href = optimizedMediaUrl.hero(
      publicProfileMediaPublicUrl(first.storage_path),
    );
    if (!href) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = href;
    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, [displayPosts]);

  const focusedPostFetching = focusedPostPending;
  const focusedRequestFetching = focusedRequestPending;
  const isPending = isolateFocusedPost
    ? normalizedFocusRequestId
      ? focusedRequestPending
      : focusedPostPending
    : feedPending;

  const reelCommentsPreview = useMemo(() => {
    if (!reelCommentsPostId) return null;
    const post = displayPosts.find((p) => p.id === reelCommentsPostId);
    return post ? buildCommentsPostPreview(post) : null;
  }, [displayPosts, reelCommentsPostId]);

  /** Deep link from shared URLs: scroll the matching post into view. */
  useEffect(() => {
    if (isolateFocusedPost) return;
    if (!allowPostDeepLink || !normalizedFocusPostId) {
      deepLinkHandledRef.current = null;
      return;
    }

    debugProfilePostDeepLink("deepLink effect: tick", {
      focusPostId: normalizedFocusPostId,
      isPending,
      focusedPostFetching,
      postsCount: posts.length,
      displayPostsCount: displayPosts.length,
      displayFirstId: displayPosts[0]?.id ?? null,
      focusedPostLoaded: Boolean(focusedPost),
      focusedPostId: focusedPost?.id ?? null,
      alreadyHandled: deepLinkHandledRef.current === normalizedFocusPostId,
      feedHasFocusId: posts.some((p) => p.id === normalizedFocusPostId),
    });

  if (isPending) {
      debugProfilePostDeepLink("deepLink effect: wait — feed loading");
      return;
    }

    const post = displayPosts.find(
      (p) => p.id === normalizedFocusPostId && p.source === "post",
    );
    const availability = displayPosts.find(
      (p) => p.id === normalizedFocusPostId && p.source === "availability",
    );
    if (!post && !availability) {
      if (focusedPostFetching) {
        debugProfilePostDeepLink("deepLink effect: wait — focusedPost query");
        return;
      }
      warnProfilePostDeepLink("deepLink effect: post not in displayPosts", {
        focusPostId: normalizedFocusPostId,
        feedPostIds: posts.map((p) => `${p.id}:${p.source}`).slice(0, 12),
        focusedPostId: focusedPost?.id ?? null,
      });
      return;
    }
    if (deepLinkHandledRef.current === normalizedFocusPostId) {
      debugProfilePostDeepLink("deepLink effect: skip — already handled");
      return;
    }

    const topInset = appearance === "discover" ? 96 : 12;

    if (availability) {
      debugProfilePostDeepLink("deepLink effect: start availability scroll", {
        focusPostId: normalizedFocusPostId,
        topInset,
      });
      const cancelScroll = scrollToFeedItemWhenReady(
        normalizedFocusPostId,
        "availability",
        {
          topInset,
          onDone: (found) => {
            if (found) {
              deepLinkHandledRef.current = normalizedFocusPostId;
            }
          },
        },
      );
      return cancelScroll;
    }

    debugProfilePostDeepLink("deepLink effect: start scroll", {
      focusPostId: normalizedFocusPostId,
      topInset,
      hasMedia: Boolean(post!.media_type && post!.storage_path),
    });

    const cancelScroll = scrollToProfilePostWhenReady(
      normalizedFocusPostId,
      {
        topInset,
        onDone: (found) => {
          debugProfilePostDeepLink("deepLink effect: scroll finished", {
            focusPostId: normalizedFocusPostId,
            found,
          });
          if (found) {
            deepLinkHandledRef.current = normalizedFocusPostId;
          } else {
            warnProfilePostDeepLink("deepLink effect: scroll failed", {
              focusPostId: normalizedFocusPostId,
            });
          }
        },
      },
    );

    return cancelScroll;
  }, [
    allowPostDeepLink,
    normalizedFocusPostId,
    isPending,
    focusedPostFetching,
    displayPosts,
    posts,
    focusedPost,
    appearance,
    isolateFocusedPost,
  ]);

  /** Deep link from shared request URLs: scroll the matching request into view. */
  useEffect(() => {
    if (isolateFocusedPost) return;
    if (!allowRequestDeepLink || !normalizedFocusRequestId) {
      requestDeepLinkHandledRef.current = null;
      return;
    }

    if (isPending) return;

    const item = displayPosts.find(
      (p) => p.id === normalizedFocusRequestId && p.source === "job_request",
    );
    if (!item) {
      if (focusedRequestFetching) return;
      return;
    }
    if (requestDeepLinkHandledRef.current === normalizedFocusRequestId) return;

    const cancelScroll = scrollToFeedItemWhenReady(
      normalizedFocusRequestId,
      "job_request",
      {
        topInset: appearance === "discover" ? 96 : 12,
        onDone: (found) => {
          if (found) {
            requestDeepLinkHandledRef.current = normalizedFocusRequestId;
          }
        },
      },
    );

    return cancelScroll;
  }, [
    allowRequestDeepLink,
    normalizedFocusRequestId,
    isPending,
    focusedRequestFetching,
    displayPosts,
    appearance,
    isolateFocusedPost,
  ]);

  /** Scroll to a post after navigating from Discover home (no pin-to-top). */
  useEffect(() => {
    if (!normalizedScrollToPostId) {
      scrollToPostHandledRef.current = null;
      return;
    }
    if (isPending) return;
    if (scrollToPostHandledRef.current === normalizedScrollToPostId) return;

    const cancelScroll = scrollToProfilePostWhenReady(normalizedScrollToPostId, {
      topInset: appearance === "discover" ? 96 : 12,
      onDone: (found) => {
        if (found) {
          scrollToPostHandledRef.current = normalizedScrollToPostId;
          onScrollToPostDone?.();
        }
      },
    });

    return cancelScroll;
  }, [
    normalizedScrollToPostId,
    isPending,
    posts,
    appearance,
    onScrollToPostDone,
  ]);

  function handleLikeToggle(postId: string, newLiked: boolean) {
    const patchLike = <T extends { id: string; liked_by_me?: boolean; like_count?: number }>(
      item: T | null | undefined,
    ): T | null | undefined => {
      if (!item || item.id !== postId) return item;
      const currentLiked = Boolean(item.liked_by_me);
      if (currentLiked === newLiked) return item;
      return {
        ...item,
        liked_by_me: newLiked,
        like_count: Math.max(0, (item.like_count ?? 0) + (newLiked ? 1 : -1)),
      };
    };

    queryClient.setQueryData<FeedPost[]>(qk, (prev) =>
      Array.isArray(prev) ? prev.map((p) => patchLike(p) ?? p) : prev,
    );
    if (normalizedFocusPostId === postId) {
      queryClient.setQueryData(focusedPostCoreKey, (prev: FetchedProfilePost | null | undefined) =>
        patchLike(prev),
      );
      queryClient.setQueryData(
        queryKeys.profilePostExtras(normalizedFocusPostId, user?.id, i18n.language),
        (prev: Record<string, unknown> | null | undefined) =>
          prev
            ? {
                ...prev,
                liked_by_me: newLiked,
                ...(typeof prev.like_count === "number"
                  ? {
                      like_count: Math.max(
                        0,
                        prev.like_count + (Boolean(prev.liked_by_me) === newLiked ? 0 : newLiked ? 1 : -1),
                      ),
                    }
                  : {}),
              }
            : prev,
      );
    }
    if (normalizedFocusRequestId === postId) {
      queryClient.setQueryData(
        queryKeys.jobRequestById(normalizedFocusRequestId, user?.id),
        (prev: FeedPost | null | undefined) => patchLike(prev),
      );
    }
  }

  function handleDeleted(postId: string) {
    queryClient.setQueryData<FeedPost[]>(qk, (prev) => prev?.filter((p) => p.id !== postId));
  }

  function handleListingStatusChange(
    postId: string,
    metadata: Record<string, unknown> | null,
  ) {
    queryClient.setQueryData<FeedPost[]>(qk, (prev) =>
      prev?.map((p) =>
        p.id === postId && p.source === "post"
          ? { ...p, post_metadata: metadata }
          : p,
      ),
    );
  }

  const refreshPostShareStats = useCallback(
    async (postId: string, source: FeedPost["source"] = "post") => {
      if (source === "job_request") {
        const engagement = await fetchJobRequestEngagement(
          [postId],
          user?.id ?? null,
        );
        const stats = engagement.get(postId);
        if (!stats) return;
        queryClient.setQueryData<FeedPost[]>(qk, (prev) =>
          prev?.map((p) =>
            p.id === postId && p.source === "job_request"
              ? { ...p, share_click_count: stats.share_click_count }
              : p,
          ),
        );
        return;
      }

      const { data, error } = await supabase.rpc(
        "get_profile_post_share_stats",
        { p_post_ids: [postId] },
      );
      if (error) {
        console.error("[ProfilePostsFeed] refreshPostShareStats", error);
        return;
      }
      const row = (data ?? [])[0] as
        | {
          post_id: string;
          click_count: number | string;
          distinct_user_count: number | string;
        }
        | undefined;
      const click = Number(row?.click_count ?? 0);
      const distinct = Number(row?.distinct_user_count ?? 0);
      queryClient.setQueryData<FeedPost[]>(qk, (prev) =>
        prev?.map((p) =>
          p.id === postId && p.source === "post"
            ? { ...p, share_click_count: click, share_distinct_user_count: distinct }
            : p,
        ),
      );
    },
    [user?.id, queryClient, qk],
  );

  const inlineOfferCarouselPosts = useMemo(
    () =>
      globalFeedLayout && !isolateFocusedPost
        ? displayPosts.filter(
            (item): item is Extract<FeedPost, { source: "post" }> =>
              item.source === "post" && item.post_type_id === "offer_service",
          )
        : [],
    [displayPosts, globalFeedLayout, isolateFocusedPost],
  );
  const offerCarouselPosts =
    inlineOfferCarouselPosts.length >= 2
      ? inlineOfferCarouselPosts
      : fetchedOfferCarouselPosts;

  if (isPending) {
    const skeletonCount = isolateFocusedPost ? 1 : globalFeedLayout ? FEED_PAGE_SIZE : 2;
    return (
      <div
        className={cn(
          "flex flex-col",
          isolateFocusedPost
            ? "min-h-[calc(100dvh-6rem)] w-full"
            : globalFeedLayout
              ? "max-md:space-y-0 space-y-10 max-md:pb-[110px] md:space-y-12"
              : "gap-8 md:gap-7",
        )}
        role="status"
        aria-busy="true"
        aria-label={t("common.loading", { defaultValue: "Loading" })}
      >
        {Array.from({ length: skeletonCount }, (_, i) => (
          <FeedPostCardSkeleton
            key={i}
            globalFeedLayout={globalFeedLayout}
            detailLayout={isolateFocusedPost}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={cn(
      "space-y-4 md:space-y-6",
      globalFeedLayout && "max-md:space-y-0 space-y-10 max-md:pb-[110px] md:space-y-12",
      appearance === "profile" &&
        "md:grid md:grid-cols-2 md:gap-x-5 md:gap-y-6 md:space-y-0 xl:grid-cols-3 2xl:grid-cols-4",
    )}>
      {/* Compose button — own profile only */}
      {isOwnProfile && (
        <div className={appearance === "profile" ? "md:col-span-full" : undefined}>
          <button
            type="button"
            onClick={openCompose}
            className={cn(
              "group flex items-center gap-2.5 text-left transition",
              appearance === "profile"
                ? "w-fit max-w-full rounded-full border border-orange-200/90 bg-white py-1.5 pe-4 ps-1.5 shadow-sm shadow-orange-100/80 hover:-translate-y-px hover:border-orange-300 hover:shadow-md dark:border-orange-900/60 dark:bg-zinc-900 dark:shadow-none"
                : "w-full gap-3 rounded-2xl border border-dashed border-orange-300 bg-orange-50/60 px-4 py-3.5 hover:bg-orange-100/60 dark:border-orange-800/60 dark:bg-orange-950/20 dark:hover:bg-orange-950/40",
            )}
          >
            <div
              className={cn(
                "flex shrink-0 items-center justify-center rounded-full transition-colors",
                appearance === "profile"
                  ? "h-8 w-8 bg-orange-600 text-white group-hover:bg-orange-500"
                  : "h-9 w-9 bg-orange-100 text-orange-600 group-hover:bg-orange-200 dark:bg-orange-900/50 dark:text-orange-400 dark:group-hover:bg-orange-900",
              )}
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
            </div>
            <span
              className={cn(
                "text-sm font-semibold",
                appearance === "profile"
                  ? "text-slate-800 dark:text-zinc-100"
                  : "text-orange-700 dark:text-orange-400",
              )}
            >
              {t("composePost.shareTrigger")}
            </span>
          </button>
        </div>
      )}

      {/* Feed */}
      {displayPosts.length === 0 ? (
        <div className={cn("flex flex-col items-center gap-3 py-10 text-center", appearance === "profile" && "md:col-span-full")}>
          <LayoutGrid
            className="h-10 w-10 text-slate-300 dark:text-slate-600"
            aria-hidden
          />
          <p className="text-sm font-medium text-slate-400 dark:text-slate-500">
            {isolateFocusedPost
              ? t("feed.share.notAvailableTitle", {
                  defaultValue: "This post is no longer available",
                })
              : userId
              ? isOwnProfile ? "You haven't posted anything yet." : "No posts yet."
              : "The community feed is quiet right now. Check back later!"}
          </p>
          {isOwnProfile && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full border-orange-300 text-orange-600 hover:bg-orange-50"
              onClick={openCompose}
            >
              <Plus className="h-4 w-4 mr-1" />
              Create first post
            </Button>
          )}
        </div>
      ) : appearance === "discover" && discoverSidePanel === "favorites" ? (
        // Two-column layout for the whole feed: posts stack on the left,
        // sidebar spans the full feed height on the right (no extra gaps
        // between posts when the sidebar is long).
        <div
          className={cn(
            "md:flex md:items-start md:justify-start",
            !externalFavoritesSidePanel &&
              "md:gap-5 md:pr-2 lg:gap-8 lg:pr-4 xl:gap-10 xl:pr-8",
          )}
        >
          <div
            className={cn(
              "min-w-0 md:flex-1",
              guestDesktopLightLayout &&
                !externalFavoritesSidePanel &&
                "md:rounded-[1.75rem] md:bg-slate-100 md:p-4 md:pb-6 dark:md:bg-transparent dark:md:p-0",
            )}
          >
            <div
              className={cn(
                "w-full space-y-4 md:space-y-6",
                !externalFavoritesSidePanel &&
                  "md:ms-0 md:me-auto md:max-w-[42rem] lg:max-w-[46rem] xl:max-w-[50rem] 2xl:max-w-[54rem]",
              )}
            >
            {renderedPosts.map((post, index) => {
              const showOfferCarouselAfter =
                globalFeedLayout &&
                !isolateFocusedPost &&
                offerCarouselPosts.length >= 2 &&
                (index === 1 ||
                  index === 5 ||
                  index === 10 ||
                  index === 16 ||
                  (index > 16 && index % 7 === 3));
              const showHelpersCarouselAfter =
                globalFeedLayout &&
                !isolateFocusedPost &&
                fetchedHelperCarouselProfiles.length >= 2 &&
                (index === 3 ||
                  index === 8 ||
                  index === 13 ||
                  index === 19 ||
                  (index > 19 && index % 7 === 5));
              return (
              <Fragment key={post.id}>
                {pagedFeed && index === visibleCount ? (
                  <FeedLoadMoreSentinel
                    disabled={!canLoadMore || (feedFetching && visibleCount >= displayPosts.length)}
                    onVisible={loadMore}
                  />
                ) : null}
                <FeedPostItem
                  post={post}
                  currentUserId={user?.id ?? null}
                  onLikeToggle={handleLikeToggle}
                  isOwnFeed={isOwnProfile}
                  onDeleted={handleDeleted}
                  onListingStatusChange={handleListingStatusChange}
                  globalVideoUnmuted={globalVideoUnmuted}
                  onGlobalVideoUnmutedChange={setGlobalVideoUnmuted}
                  refreshPostShareStats={refreshPostShareStats}
                  onOpenMediaReels={setReelsOpenPostId}
                  hidePostLikeButton={Boolean(filterLikedByUserId)}
                  appearance={appearance}
                  isFocused={isFocusedFeedItem(post)}
                  plainCard={plainCards}
                  globalFeedLayout={globalFeedLayout}
                  guestDesktopLightLayout={guestDesktopLightLayout}
                  viewerLocation={viewerLocation}
                  isolateFocusedPost={isolateFocusedPost}
                  priority={index < 2 || index >= visibleCount}
                />
                {showOfferCarouselAfter ? (
                  <FeedOfferMediaCarousel offers={offerCarouselPosts} offset={index} />
                ) : null}
                {showHelpersCarouselAfter ? (
                  <FeedHelpersCarousel helpers={fetchedHelperCarouselProfiles} offset={index} />
                ) : null}
              </Fragment>
              );
            })}
            {pagedFeed && visibleCount >= renderedPosts.length ? (
              <FeedLoadMoreSentinel
                disabled={!canLoadMore || (feedFetching && visibleCount >= displayPosts.length)}
                onVisible={loadMore}
              />
            ) : null}
            {lookaheadSkeletonCount > 0
              ? Array.from({ length: lookaheadSkeletonCount }, (_, index) => (
                  <FeedPostCardSkeleton key={`feed-next-${index}`} globalFeedLayout={globalFeedLayout} />
                ))
              : null}
            </div>
          </div>
          {!externalFavoritesSidePanel ? (
            <FavoritesPostsSidePanel
              postTypeIds={resolvedSidePanelPostTypeIds}
              fixed={fixedFavoritesSidePanel}
              onPostOpen={handleSidePanelPostOpen}
            />
          ) : null}
        </div>
      ) : (
        <div className="contents">
        {renderedPosts.map((post, index) => {
          const isDiscover = appearance === "discover";
          const isProfilePost = post.source === "post";
          const isJobRequestPost = post.source === "job_request";
          const shouldShowComments = isDiscover && (isProfilePost || isJobRequestPost);
          const authorName = post.author?.full_name?.trim()
            ? post.author.full_name.trim()
            : "Member";
          const listingTypeId = post.source === "availability" ? null : post.post_type_id;
          const showAuthorStrips =
            detailStackLayout &&
            (listingTypeId === "offer_service" || listingTypeId === "request_help");

          const loadMoreMarker =
            pagedFeed && index === visibleCount ? (
              <FeedLoadMoreSentinel
                disabled={!canLoadMore || (feedFetching && visibleCount >= displayPosts.length)}
                onVisible={loadMore}
              />
            ) : null;

          const showOfferCarouselAfter =
            globalFeedLayout &&
            !isolateFocusedPost &&
            offerCarouselPosts.length >= 2 &&
            (index === 1 ||
              index === 5 ||
              index === 10 ||
              index === 16 ||
              (index > 16 && index % 7 === 3));
          const showHelpersCarouselAfter =
            globalFeedLayout &&
            !isolateFocusedPost &&
            fetchedHelperCarouselProfiles.length >= 2 &&
            (index === 3 ||
              index === 8 ||
              index === 13 ||
              index === 19 ||
              (index > 19 && index % 7 === 5));

          if (!shouldShowComments) {
            return (
              <Fragment key={post.id}>
              {loadMoreMarker}
              <FeedPostItem
                post={post}
                currentUserId={user?.id ?? null}
                onLikeToggle={handleLikeToggle}
                isOwnFeed={isOwnProfile}
                onDeleted={handleDeleted}
                onListingStatusChange={handleListingStatusChange}
                globalVideoUnmuted={globalVideoUnmuted}
                onGlobalVideoUnmutedChange={setGlobalVideoUnmuted}
                refreshPostShareStats={refreshPostShareStats}
                onOpenMediaReels={setReelsOpenPostId}
                hidePostLikeButton={Boolean(filterLikedByUserId)}
                appearance={appearance}
                isFocused={isFocusedFeedItem(post)}
                discoverWideLayout={expandDiscoverLayout}
                plainCard={plainCards}
                globalFeedLayout={globalFeedLayout}
                viewerLocation={viewerLocation}
                isolateFocusedPost={isolateFocusedPost}
                priority={index < 2 || index >= visibleCount}
              />
              {showOfferCarouselAfter ? (
                <FeedOfferMediaCarousel offers={offerCarouselPosts} offset={index} />
              ) : null}
              </Fragment>
            );
          }

          return (
            <Fragment key={post.id}>
            {loadMoreMarker}
            <div
              className={cn(
                "md:flex md:items-start md:justify-start",
                expandDiscoverLayout ? "md:gap-6 lg:gap-8 xl:gap-10" : "md:gap-10 md:pr-4 lg:pr-8",
                detailStackLayout && "md:flex-col md:items-stretch md:gap-8 md:pr-0 lg:pr-0",
              )}
            >
              <div className="min-w-0 md:flex-1">
                <FeedPostItem
                  post={post}
                  currentUserId={user?.id ?? null}
                  onLikeToggle={handleLikeToggle}
                  isOwnFeed={isOwnProfile}
                  onDeleted={handleDeleted}
                onListingStatusChange={handleListingStatusChange}
                  globalVideoUnmuted={globalVideoUnmuted}
                  onGlobalVideoUnmutedChange={setGlobalVideoUnmuted}
                  refreshPostShareStats={refreshPostShareStats}
                  onOpenMediaReels={setReelsOpenPostId}
                  hidePostLikeButton={Boolean(filterLikedByUserId)}
                  appearance={appearance}
                  isFocused={isFocusedFeedItem(post)}
                  discoverWideLayout={expandDiscoverLayout}
                  plainCard={plainCards}
                  globalFeedLayout={globalFeedLayout}
                  viewerLocation={viewerLocation}
                  isolateFocusedPost={isolateFocusedPost}
                  priority={index < 2 || index >= visibleCount}
                />
              </div>

              {showAuthorStrips && post.author_id ? (
                <PostDetailAuthorStrips authorId={post.author_id} />
              ) : null}

              {isJobRequestPost ? (
                <JobRequestCommentsSidePanel
                  jobId={post.id}
                  user={user ?? null}
                  authorName={authorName}
                  initialCount={post.comment_count}
                  wideLayout={expandDiscoverLayout}
                  className={detailStackLayout ? "!flex !w-full !max-w-none !min-w-0" : undefined}
                />
              ) : (
                <CommentsSidePanel
                  postId={post.id}
                  authorName={authorName}
                  initialCount={post.comment_count}
                  wideLayout={expandDiscoverLayout}
                  className={detailStackLayout ? "!flex !w-full !max-w-none !min-w-0" : undefined}
                />
              )}
            </div>
            {showOfferCarouselAfter ? (
              <FeedOfferMediaCarousel offers={offerCarouselPosts} offset={index} />
            ) : null}
            {showHelpersCarouselAfter ? (
              <FeedHelpersCarousel helpers={fetchedHelperCarouselProfiles} offset={index} />
            ) : null}
            </Fragment>
          );
        })}
        {pagedFeed && visibleCount >= renderedPosts.length ? (
          <FeedLoadMoreSentinel
            disabled={!canLoadMore || (feedFetching && visibleCount >= displayPosts.length)}
            onVisible={loadMore}
          />
        ) : null}
        {lookaheadSkeletonCount > 0
          ? Array.from({ length: lookaheadSkeletonCount }, (_, index) => (
              <FeedPostCardSkeleton key={`feed-next-${index}`} globalFeedLayout={globalFeedLayout} />
            ))
          : null}
        </div>
      )}

      {reelsOpenPostId !== null ? (
        <PostMediaReelsViewer
          key={`reels-${reelsOpenPostId}`}
          open
          posts={displayPosts as unknown as ReelFeedPost[]}
          initialPostId={reelsOpenPostId}
          onClose={() => setReelsOpenPostId(null)}
          currentUserId={user?.id ?? null}
          onLikeToggle={handleLikeToggle}
          onRefreshShareStats={refreshPostShareStats}
          onOpenComments={(postId) => setReelCommentsPostId(postId)}
          hideLikeButton={Boolean(filterLikedByUserId)}
        />
      ) : null}

      <CommentsDialog
        postId={reelCommentsPostId ?? ""}
        open={reelCommentsPostId !== null}
        postPreview={reelCommentsPreview}
        overlayClassName="z-[10050]"
        onClose={() => setReelCommentsPostId(null)}
      />

      {/* Compose modal */}
      {isOwnProfile && user && (
        <ComposeModal
          open={composeOpen}
          onClose={() => setComposeOpen(false)}
          onPosted={() => {
            onOwnPostPublished?.();
            void fetchPosts();
          }}
          authorProfile={authorProfile}
        />
      )}
    </div>
  );
}
