import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  Baby,
  BadgeCheck,
  Bookmark,
  Car,
  Check,
  ChevronRight,
  Clock,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Flag,
  Sparkles,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { jobAttachmentImageUrls } from "@/components/JobAttachedPhotosStrip";
import { cn } from "@/lib/utils";
import { avatarUrl } from "@/lib/imageTransform";
import { supabase } from "@/lib/supabase";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import {
  DISCOVER_OPEN_HELP_REQUEST_CARD_HOVER,
  DISCOVER_OPEN_HELP_REQUEST_CARD_SURFACE,
} from "@/components/jobs/jobCardSharedClasses";
import { discoverRequestCardCarouselShellClass } from "@/components/discover/discoverRequestCarouselCardShared";
import { DiscoverRequestHeroPlaceholder } from "@/components/discover/DiscoverRequestHeroWaves";
import { feedLocationDisplayLabel, feedWhenExpiredOnLabel } from "@/lib/globalFeedPostUi";
import {
  categoryIconCircleClass,
  formatOpenHelpRequestBudget,
  isOpenHelpRequestWhenExpired,
  openHelpRequestDescription,
  openHelpRequestDetailLine,
  openHelpRequestScheduleLine,
  openHelpRequestTitle,
  openHelpRequestWhenBadgeLabel,
  requestHelpExpiredBadgeClass,
  serviceCategoryTitle,
  whenBadgeToneClass,
} from "@/lib/openHelpRequestDisplay";
import {
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
  HIRE_CATEGORY_TILE_UI,
  OTHER_HELP_SUBCATEGORY_UI,
  resolveHelpCategoryIconId,
} from "@/lib/discoverCategoryTileIcons";
import {
  canonicalJobServiceType,
  isServiceCategoryId,
  postServiceCategoryLabel,
} from "@/lib/serviceCategories";

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  cleaning: Sparkles,
  cooking: UtensilsCrossed,
  pickup_delivery: Car,
  nanny: Baby,
  home_maintenance: Home,
  other_help: Wrench,
};

function CategoryIcon({
  serviceType,
  serviceDetails,
  className,
}: {
  serviceType: string | null | undefined;
  serviceDetails?: Record<string, unknown> | null;
  className?: string;
}) {
  const id = resolveHelpCategoryIconId(
    canonicalJobServiceType(serviceType, serviceDetails),
    helpCategoryIdFromServiceDetails(serviceDetails),
  );
  const ui =
    (id ? OTHER_HELP_SUBCATEGORY_UI[id] : null) ??
    (id && isServiceCategoryId(id) ? HIRE_CATEGORY_TILE_UI[id] : null);
  const Fallback = CATEGORY_ICONS[(serviceType ?? "").toLowerCase()] ?? Sparkles;
  const Icon = ui?.Icon ?? Fallback;
  return <Icon className={className} aria-hidden />;
}

function CategoryIllustration({
  serviceType,
  serviceDetails,
  className,
}: {
  serviceType: string | null | undefined;
  serviceDetails?: Record<string, unknown> | null;
  className?: string;
}) {
  return (
    <span className={cn("relative isolate block overflow-hidden rounded-full bg-transparent", className)}>
      <img
        src={categoryIllustrationSrc(
          canonicalJobServiceType(serviceType, serviceDetails),
          helpCategoryIdFromServiceDetails(serviceDetails),
        )}
        alt=""
        className="absolute inset-0 h-full w-full origin-center scale-[1.22] object-cover object-center"
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}

function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return mins <= 1 ? "Posted just now" : `Posted ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Posted ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `Posted ${days}d ago`;
}

function compactPostedLabel(postedLabel: string): string {
  return postedLabel.replace(/^Posted\s+/i, "");
}

function firstName(name: string): string {
  const t = name.trim();
  if (!t) return "Member";
  const i = t.indexOf(" ");
  return i > 0 ? t.slice(0, i) : t;
}

function pickupStaticMapUrl(
  details: Record<string, unknown> | null | undefined,
): string | null {
  const key = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  if (!key || !details) return null;
  const fromLat = Number(details.from_lat ?? details.fromLat);
  const fromLng = Number(details.from_lng ?? details.fromLng);
  const toLat = Number(details.to_lat ?? details.toLat);
  const toLng = Number(details.to_lng ?? details.toLng);
  const hasFrom = Number.isFinite(fromLat) && Number.isFinite(fromLng);
  const hasTo = Number.isFinite(toLat) && Number.isFinite(toLng);
  if (hasFrom && hasTo) {
    return [
      "https://maps.googleapis.com/maps/api/staticmap?size=640x480&scale=2&maptype=roadmap",
      `markers=color:0x2563eb|${fromLat},${fromLng}`,
      `markers=color:0x16a34a|${toLat},${toLng}`,
      `path=color:0x2563eb99|weight:4|${fromLat},${fromLng}|${toLat},${toLng}`,
      `key=${encodeURIComponent(key)}`,
    ].join("&");
  }
  if (hasFrom) {
    return `https://maps.googleapis.com/maps/api/staticmap?size=640x480&scale=2&maptype=roadmap&markers=color:0x2563eb|${fromLat},${fromLng}&key=${encodeURIComponent(key)}`;
  }
  return null;
}

const discoverMyRequestMetaIconClass = "h-[1.125rem] w-[1.125rem] shrink-0 md:h-5 md:w-5";

const discoverCategoryLabelMutedClass =
  "truncate text-sm font-semibold uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400 sm:text-[15px]";

const discoverLiveHelpCategoryLabelClass =
  "min-w-0 truncate text-[13px] font-bold uppercase leading-tight tracking-[0.12em] text-zinc-500 dark:text-zinc-400 sm:text-sm";

const myRequestPostedBadgeClass = cn(
  "inline-flex text-sm font-semibold text-muted-foreground",
  "dark:text-zinc-300",
);

type AcceptedHelperProfile = {
  id: string;
  photo_url: string | null;
  full_name: string | null;
};

function helperInitials(name: string | null | undefined): string {
  return (
    name
      ?.split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?"
  );
}

function MyRequestAcceptedCountBadge({
  acceptedCount,
  acceptedHelpers = [],
  size = "carousel",
}: {
  acceptedCount: number;
  acceptedHelpers?: AcceptedHelperProfile[];
  size?: "carousel" | "default" | "lean";
}) {
  const visibleHelpers = acceptedHelpers.slice(0, 3);
  const showOverflow = acceptedCount > 3;
  const showAvatars = acceptedCount > 0 && visibleHelpers.length > 0;
  const lean = size === "lean";

  const countBadgeClass = cn(
    "inline-flex shrink-0 items-center gap-1.5 rounded-full font-black tabular-nums",
    lean
      ? "h-7 px-2 text-xs"
      : size === "carousel"
        ? "h-10 px-3 text-sm"
        : "h-9 px-2.5 text-xs sm:h-10 sm:text-sm",
    acceptedCount > 0
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  );

  return (
    <div className="flex shrink-0 items-center">
      {showAvatars ? (
        <div className={cn("flex items-center", lean ? "mr-1" : "mr-1.5")} aria-hidden>
          {visibleHelpers.map((helper, index) => (
            <Avatar
              key={helper.id}
              className={cn(lean ? "h-6 w-6" : "h-8 w-8", index > 0 && (lean ? "-ml-2" : "-ml-2.5"))}
              title={helper.full_name || undefined}
            >
              <AvatarImage
                src={resolveClientPhotoUrl(helper.photo_url) || undefined}
                alt=""
                className="object-cover"
              />
              <AvatarFallback className="bg-emerald-500/15 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {helperInitials(helper.full_name)}
              </AvatarFallback>
            </Avatar>
          ))}
          {showOverflow ? (
            <div
              className="-ml-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-black text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100"
              title={`${acceptedCount - 3} more accepted`}
            >
              +
            </div>
          ) : null}
        </div>
      ) : null}
      <span
        className={countBadgeClass}
        aria-label={
          acceptedCount > 0
            ? `${acceptedCount} helpers accepted`
            : "No helpers accepted yet"
        }
      >
        <Users className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden />
        {acceptedCount}
      </span>
    </div>
  );
}

function resolveClientPhotoUrl(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return avatarUrl.sm(trimmed) || trimmed;
  }
  const fileName = trimmed.split("/").pop() || trimmed;
  const { data } = supabase.storage.from("avatars").getPublicUrl(fileName);
  return avatarUrl.sm(data.publicUrl) || data.publicUrl;
}

function ClientPoster({
  row,
  clientName,
  postedLabel,
}: {
  row: DiscoverOpenHelpRequestRow;
  clientName: string;
  postedLabel?: string | null;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [useRawUrl, setUseRawUrl] = useState(false);
  const rawPhoto = row.client_photo_url?.trim() || "";
  const transformedPhoto = resolveClientPhotoUrl(row.client_photo_url);
  const photoSrc =
    useRawUrl && (rawPhoto.startsWith("http://") || rawPhoto.startsWith("https://"))
      ? rawPhoto
      : transformedPhoto;
  const showPhoto = Boolean(photoSrc) && !photoFailed;
  const initial = clientName.charAt(0).toUpperCase();

  const inner = (
    <>
      <span className="relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted">
        {showPhoto ? (
          <img
            src={photoSrc}
            alt=""
            className="h-full w-full object-cover object-[center_18%]"
            loading="lazy"
            decoding="async"
            onError={() => {
              if (
                !useRawUrl &&
                rawPhoto &&
                (rawPhoto.startsWith("http://") || rawPhoto.startsWith("https://")) &&
                photoSrc !== rawPhoto
              ) {
                setUseRawUrl(true);
                return;
              }
              setPhotoFailed(true);
            }}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-xs font-bold text-muted-foreground">
            {initial}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col items-start gap-0.5">
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate text-base font-semibold text-foreground">{clientName}</span>
          {row.is_verified === true ? (
            <BadgeCheck
              className="h-4 w-4 shrink-0 fill-emerald-500 text-white"
              strokeWidth={2.25}
              aria-label="Verified"
            />
          ) : null}
        </span>
        {postedLabel ? (
          <span className="truncate text-xs font-semibold text-muted-foreground">{postedLabel}</span>
        ) : null}
      </span>
    </>
  );

  if (row.client_id) {
    return (
      <Link
        to={`/profile/${row.client_id}`}
        className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg py-0.5 pr-2 transition-colors hover:bg-muted/50"
        onClick={(e) => e.stopPropagation()}
      >
        {inner}
      </Link>
    );
  }

  return <div className="inline-flex min-w-0 max-w-full items-center gap-2">{inner}</div>;
}

function WhenBadge({
  whenTimeframe,
  createdAt,
  className,
}: {
  whenTimeframe: string | null | undefined;
  createdAt?: string | null;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const expired = isOpenHelpRequestWhenExpired(whenTimeframe, createdAt);
  const whenBadge = expired
    ? feedWhenExpiredOnLabel(t, i18n.language, whenTimeframe, createdAt)
    : openHelpRequestWhenBadgeLabel(whenTimeframe);
  if (!whenBadge) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-0 px-2.5 py-1 text-[13px] font-black shadow-none",
        expired ? "tracking-normal" : "uppercase tracking-[0.1em]",
        !expired && whenBadgeToneClass(whenTimeframe),
        className,
        expired && requestHelpExpiredBadgeClass,
      )}
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden />
      {whenBadge}
    </span>
  );
}

type Props = {
  row: DiscoverOpenHelpRequestRow;
  onAccept: () => void;
  /** Opens the request on the global community feed (deep link). */
  onOpen?: () => void;
  accepted?: boolean;
  accepting?: boolean;
  saved?: boolean;
  saveBusy?: boolean;
  onToggleSave?: () => void;
  onReport?: () => void;
  onDismiss?: () => void;
  commentCount?: number;
  className?: string;
  layout?: "default" | "carousel";
};

const acceptRequestBtnClass = cn(
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2",
  "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20",
  "hover:bg-emerald-600 active:bg-emerald-700 active:scale-[0.99]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "disabled:pointer-events-none disabled:opacity-60",
  "text-xs font-black uppercase tracking-[0.14em] sm:w-full sm:px-4 sm:py-2",
);

const iCanHelpBtnClass = cn(
  "pointer-events-auto inline-flex h-9 shrink-0 items-center justify-center rounded-full px-3.5",
  "bg-emerald-600 text-[13px] font-bold text-white shadow-md",
  "hover:bg-emerald-700 active:scale-[0.99]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "disabled:pointer-events-none disabled:opacity-60",
);

const iCanHelpPendingClass = cn(
  "pointer-events-auto inline-flex h-9 shrink-0 items-center justify-center rounded-full px-3",
  "bg-white/90 text-[12px] font-bold text-zinc-600 shadow-md backdrop-blur-sm",
  "dark:bg-zinc-900/85 dark:text-zinc-300",
);

const dismissOpenHelpRequestBtnClass = cn(
  "discover-request-cancel-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
  "border border-zinc-200/80 bg-white/80 text-muted-foreground backdrop-blur-md transition-colors",
  "hover:bg-white hover:text-foreground active:scale-[0.98]",
  "dark:border-white/10 dark:bg-zinc-800 dark:hover:bg-zinc-700",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

const saveOpenHelpRequestBtnClass = cn(
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-muted/60 sm:h-11 sm:w-11",
);

const saveOpenHelpRequestIconClass = "h-5 w-5 sm:h-[1.35rem] sm:w-[1.35rem]";

export function DiscoverOpenHelpRequestCard({
  row,
  onAccept,
  onOpen,
  accepted = false,
  accepting = false,
  saved = false,
  saveBusy = false,
  onToggleSave,
  onReport,
  onDismiss,
  commentCount = 0,
  className,
  layout = "default",
}: Props) {
  const { t } = useTranslation();
  const title = openHelpRequestTitle(row, t);
  const description = openHelpRequestDescription(row, t);
  const detailLine = openHelpRequestDetailLine(row);
  const scheduleLine = openHelpRequestScheduleLine(row);
  const budget = formatOpenHelpRequestBudget(row);
  const categoryLabel = postServiceCategoryLabel(
    canonicalJobServiceType(row.service_type, row.service_details),
    helpCategoryIdFromServiceDetails(row.service_details),
  ).toUpperCase();
  const postedLabel = timeAgo(row.created_at);
  const clientName = (row.client_display_name || "").trim() || "Member";
  const clientFirstName = firstName(clientName);
  const [heroIndex, setHeroIndex] = useState(0);
  const heroCandidates = [
    ...jobAttachmentImageUrls({
      service_details: (row.service_details as Record<string, unknown> | null) ?? undefined,
    }),
    pickupStaticMapUrl(row.service_details),
    resolveClientPhotoUrl(row.client_photo_url),
    categoryIllustrationSrc(
      canonicalJobServiceType(row.service_type, row.service_details),
      helpCategoryIdFromServiceDetails(row.service_details),
    ),
  ].filter((src, index, all): src is string => Boolean(src) && all.indexOf(src) === index);
  const heroSrc =
    heroIndex < heroCandidates.length ? heroCandidates[heroIndex]! : null;

  const shellClass = cn(
    "flex flex-col",
    "rounded-[18px]",
    "p-3",
    DISCOVER_OPEN_HELP_REQUEST_CARD_SURFACE,
    onOpen &&
      cn(
        "cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        DISCOVER_OPEN_HELP_REQUEST_CARD_HOVER,
      ),
    className,
  );

  const articleProps = {
    role: onOpen ? ("button" as const) : undefined,
    tabIndex: onOpen ? 0 : undefined,
    onClick: onOpen ? () => onOpen() : undefined,
    onKeyDown: onOpen
      ? (e: React.KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }
      : undefined,
    className: shellClass,
  };

  if (layout === "carousel") {
    const city = feedLocationDisplayLabel(t, row.location_city);
    const when = postedLabel ? compactPostedLabel(postedLabel) : "";
    const metaLine = [city, when].filter(Boolean).join(" · ");
    const photoSrc = resolveClientPhotoUrl(row.client_photo_url);

    return (
      <article
        {...articleProps}
        className={cn(
          "flex h-full w-full min-w-0 cursor-pointer flex-col text-left outline-none",
          "transition-transform active:scale-[0.99]",
          "focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.75rem] bg-zinc-200 dark:bg-zinc-800">
          {heroSrc ? (
            <img
              key={heroSrc}
              src={heroSrc}
              alt=""
              className="h-full w-full object-cover object-center"
              loading="lazy"
              decoding="async"
              onError={() => setHeroIndex((i) => i + 1)}
            />
          ) : (
            <>
              <DiscoverRequestHeroPlaceholder
                serviceType={row.service_type}
                serviceDetails={row.service_details}
              />
              <CategoryIllustration
                serviceType={row.service_type}
                serviceDetails={row.service_details}
                className="pointer-events-none absolute end-2 top-1/2 z-[9] h-[5.5rem] w-[5.5rem] -translate-y-1/2 sm:h-[6.25rem] sm:w-[6.25rem]"
              />
            </>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

          <span className="absolute left-2.5 top-2.5 z-10 inline-flex max-w-[70%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm">
            <CategoryIcon serviceType={row.service_type} serviceDetails={row.service_details} className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{categoryLabel}</span>
          </span>

          <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 text-[11px] font-bold tabular-nums text-white backdrop-blur-sm">
              <MessageCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
              {commentCount}
            </span>
            <button
              type="button"
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm",
                saved && "text-emerald-300",
              )}
              aria-label={saved ? "Remove from saved requests" : "Save request"}
              disabled={saveBusy || !onToggleSave}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave?.();
              }}
            >
              {saveBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Bookmark className={cn("h-4 w-4", saved && "fill-current")} strokeWidth={2.25} />
              )}
            </button>
            {onReport && (
              <button
                type="button"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm hover:bg-red-500/80"
                aria-label="Report request"
                onClick={(e) => {
                  e.stopPropagation();
                  onReport();
                }}
              >
                <Flag className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>

          <div className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-2">
            <WhenBadge
              whenTimeframe={row.when_timeframe}
              createdAt={row.created_at}
              className="min-w-0 max-w-[58%] bg-white/90 text-zinc-800 shadow-sm backdrop-blur-sm dark:bg-zinc-900/85 dark:text-zinc-100"
            />
            {accepted ? (
              <div className={cn(iCanHelpPendingClass, "ml-auto")}>Accepted · Pending</div>
            ) : (
              <button
                type="button"
                className={cn(iCanHelpBtnClass, "ml-auto")}
                onClick={(e) => {
                  e.stopPropagation();
                  onAccept();
                }}
                disabled={accepting}
              >
                {accepting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  t("feed.iCanHelp")
                )}
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 min-w-0 px-0.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar className="h-11 w-11 shrink-0">
              <AvatarImage src={photoSrc || undefined} alt="" className="object-cover" />
              <AvatarFallback className="bg-zinc-200 text-sm font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {clientFirstName.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-bold leading-tight text-zinc-900 dark:text-white">
                {clientFirstName}
              </p>
              {metaLine ? (
                <p className="mt-0.5 truncate text-[13px] font-medium text-zinc-400 dark:text-zinc-500">
                  {metaLine}
                </p>
              ) : null}
            </div>
          </div>
          <p className="mt-1.5 line-clamp-2 text-[15px] font-bold leading-snug text-zinc-900 dark:text-white">
            {title}
          </p>
        </div>
      </article>
    );
  }

  return (
    <article {...articleProps}>
      <div className="flex gap-2.5">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
            categoryIconCircleClass(row.service_type, "green"),
          )}
        >
          <CategoryIcon serviceType={row.service_type} serviceDetails={row.service_details} className="h-6 w-6" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-start justify-between gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className={cn(discoverCategoryLabelMutedClass, "sm:text-base")}>
                  {categoryLabel}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <WhenBadge whenTimeframe={row.when_timeframe} createdAt={row.created_at} />
                <button
                  type="button"
                  className={cn(
                    saveOpenHelpRequestBtnClass,
                    saved ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
                  )}
                  aria-label={saved ? "Remove from saved requests" : "Save request"}
                  disabled={saveBusy || !onToggleSave}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSave?.();
                  }}
                >
                  {saveBusy ? (
                    <Loader2 className={cn(saveOpenHelpRequestIconClass, "animate-spin")} aria-hidden />
                  ) : (
                    <Bookmark
                      className={cn(saveOpenHelpRequestIconClass, saved && "fill-current")}
                      strokeWidth={2.25}
                    />
                  )}
                </button>
                {onReport && (
                  <button
                    type="button"
                    className={saveOpenHelpRequestBtnClass}
                    aria-label="Report request"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReport();
                    }}
                  >
                    <Flag className="h-5 w-5 text-muted-foreground hover:text-red-500" aria-hidden />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-1">
              <h3 className="text-lg font-bold leading-snug text-foreground sm:text-xl">
                {title}
              </h3>
              {description ? (
                <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-muted-foreground sm:text-base">
                  {description}
                </p>
              ) : null}
            </div>

            {(detailLine || scheduleLine) ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground sm:text-[15px]">
              {detailLine ? (
                <span className="inline-flex items-center gap-1.5">
                  {row.service_type === "cleaning" ? (
                    <Home className="h-4 w-4 shrink-0" aria-hidden />
                  ) : (
                    <Users className="h-4 w-4 shrink-0" aria-hidden />
                  )}
                  {detailLine}
                </span>
              ) : null}
              {scheduleLine ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden />
                  {scheduleLine}
                </span>
              ) : null}
            </div>
            ) : null}

            <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 pt-2">
              <ClientPoster row={row} clientName={clientName} postedLabel={postedLabel} />
            </div>
          </div>

          <div className="flex items-end justify-between gap-2 pt-2 sm:w-[8rem] sm:shrink-0 sm:flex-col sm:items-end sm:justify-between sm:pt-0 md:pl-3">
          <div className="text-right">
            {budget ? (
              <>
                <p className="text-2xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
                  {budget}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  {row.budget_rate_type === "fixed" ? "Fixed budget" : "Total budget"}
                </p>
              </>
            ) : null}
          </div>

          {accepted ? (
            <div className="flex items-center gap-1.5 sm:w-full sm:flex-col sm:items-stretch">
              {onDismiss ? (
                <button
                  type="button"
                  className={cn(dismissOpenHelpRequestBtnClass, "sm:w-full")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                  }}
                  aria-label="Remove from open requests"
                >
                  <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                </button>
              ) : null}
              <div className="rounded-2xl bg-zinc-100 px-3 py-2 text-center text-xs font-black uppercase tracking-[0.14em] text-zinc-500 dark:bg-zinc-700/80 dark:text-zinc-400 sm:w-full">
                Accepted · Pending
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:w-full sm:flex-col sm:items-stretch">
              {onDismiss ? (
                <button
                  type="button"
                  className={cn(dismissOpenHelpRequestBtnClass, "sm:w-full")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                  }}
                  aria-label="Remove from open requests"
                >
                  <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                </button>
              ) : null}
              <button
                type="button"
                className={acceptRequestBtnClass}
                onClick={(e) => {
                  e.stopPropagation();
                  onAccept();
                }}
                disabled={accepting}
                aria-label="Accept request"
              >
                {accepting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                )}
                {t("discover.acceptRequest")}
              </button>
            </div>
          )}
          </div>
        </div>
      </div>
    </article>
  );
}

const viewRequestBtnClass = cn(
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2",
  "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20",
  "hover:bg-emerald-600 active:bg-emerald-700 active:scale-[0.99]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "text-xs font-black uppercase tracking-[0.14em] sm:w-full sm:px-4 sm:py-2",
);

export function DiscoverMyOpenRequestCard({
  row,
  acceptedCount = 0,
  acceptedHelpers = [],
  onOpen,
  className,
  layout = "default",
}: {
  row: DiscoverOpenHelpRequestRow;
  acceptedCount?: number;
  acceptedHelpers?: AcceptedHelperProfile[];
  onOpen: () => void;
  className?: string;
  layout?: "default" | "carousel";
}) {
  const { t, i18n } = useTranslation();
  const description = openHelpRequestDescription(row, t);
  const detailLine = openHelpRequestDetailLine(row);
  const scheduleLine = openHelpRequestScheduleLine(row);
  const budget = formatOpenHelpRequestBudget(row);
  const categoryLabel = postServiceCategoryLabel(
    canonicalJobServiceType(row.service_type, row.service_details),
    helpCategoryIdFromServiceDetails(row.service_details),
  ).toUpperCase();
  const postedLabel = timeAgo(row.created_at);
  const showAccepted = acceptedCount > 0 || acceptedHelpers.length > 0;
  const [heroIndex, setHeroIndex] = useState(0);
  const heroCandidates = [
    ...jobAttachmentImageUrls({
      service_details: (row.service_details as Record<string, unknown> | null) ?? undefined,
    }),
    resolveClientPhotoUrl(row.client_photo_url),
    categoryIllustrationSrc(
      canonicalJobServiceType(row.service_type, row.service_details),
      helpCategoryIdFromServiceDetails(row.service_details),
    ),
  ].filter((src, index, all): src is string => Boolean(src) && all.indexOf(src) === index);
  const heroImageUrl =
    heroIndex < heroCandidates.length ? heroCandidates[heroIndex]! : null;
  const requestTitle = openHelpRequestDescription(row, t) || openHelpRequestTitle(row, t);
  const expired = isOpenHelpRequestWhenExpired(row.when_timeframe, row.created_at);

  const articleProps = {
    role: "button" as const,
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen();
      }
    },
  };

  if (layout === "carousel") {
    if (!heroImageUrl) {
      return (
        <article
          {...articleProps}
          className={cn(
            "flex h-full w-full min-w-0 cursor-pointer flex-col text-left outline-none",
            "transition-transform active:scale-[0.99]",
            "focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            className,
          )}
        >
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.75rem]">
            <DiscoverRequestHeroPlaceholder
              serviceType={row.service_type}
              serviceDetails={row.service_details}
            />
            <CategoryIllustration
              serviceType={row.service_type}
              serviceDetails={row.service_details}
              className="pointer-events-none absolute end-1.5 top-1/2 z-10 h-[6.5rem] w-[6.5rem] -translate-y-1/2 sm:h-[7.25rem] sm:w-[7.25rem]"
            />

            <span className="absolute left-2 top-2 z-10 inline-flex max-w-[75%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm">
              <CategoryIcon serviceType={row.service_type} serviceDetails={row.service_details} className="h-4 w-4 shrink-0" />
              <span className="truncate">{categoryLabel}</span>
            </span>

            <span
              className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm"
              aria-label={
                acceptedCount > 0
                  ? `${acceptedCount} helpers accepted`
                  : "No helpers accepted yet"
              }
            >
              <Users className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
              {acceptedCount}
            </span>

            {expired ? (
              <span
                className={cn(
                  "absolute bottom-2 left-2 z-10 inline-flex max-w-[90%] items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold tracking-wide",
                  requestHelpExpiredBadgeClass,
                )}
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">
                  {feedWhenExpiredOnLabel(
                    t,
                    i18n.language,
                    row.when_timeframe,
                    row.created_at,
                  )}
                </span>
              </span>
            ) : null}
          </div>

          <div className="mt-2 min-w-0 px-0.5">
            <p className="line-clamp-2 text-[16px] font-bold leading-snug text-zinc-900 dark:text-white">
              {requestTitle}
            </p>
            {postedLabel ? (
              <p className="mt-0.5 text-[14px] font-medium text-zinc-400 dark:text-zinc-500">
                {compactPostedLabel(postedLabel)}
              </p>
            ) : null}
          </div>
        </article>
      );
    }

    return (
      <article
        {...articleProps}
        className={cn(
          "flex h-full w-full min-w-0 cursor-pointer flex-col text-left outline-none",
          "transition-transform active:scale-[0.99]",
          "focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.75rem] bg-zinc-200 dark:bg-zinc-800">
          {heroImageUrl ? (
            <img
              key={heroImageUrl}
              src={heroImageUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              decoding="async"
              onError={() => setHeroIndex((i) => i + 1)}
            />
          ) : (
            <DiscoverRequestHeroPlaceholder
              serviceType={row.service_type}
              serviceDetails={row.service_details}
            />
          )}

          <span
            className="absolute left-2 top-2 z-10 inline-flex max-w-[75%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm"
          >
            <CategoryIcon serviceType={row.service_type} serviceDetails={row.service_details} className="h-4 w-4 shrink-0" />
            <span className="truncate">{categoryLabel}</span>
          </span>

          <span
            className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm"
            aria-label={
              acceptedCount > 0
                ? `${acceptedCount} helpers accepted`
                : "No helpers accepted yet"
            }
          >
            <Users className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
            {acceptedCount}
          </span>

          {expired ? (
            <span
              className={cn(
                "absolute bottom-2 left-2 z-10 inline-flex max-w-[90%] items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold tracking-wide",
                requestHelpExpiredBadgeClass,
              )}
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">
                {feedWhenExpiredOnLabel(
                  t,
                  i18n.language,
                  row.when_timeframe,
                  row.created_at,
                )}
              </span>
            </span>
          ) : null}
        </div>

        <div className="mt-2 min-w-0 px-0.5">
          <p className="line-clamp-2 text-[16px] font-bold leading-snug text-zinc-900 dark:text-white">
            {requestTitle}
          </p>
          {postedLabel ? (
            <p className="mt-0.5 text-[14px] font-medium text-zinc-400 dark:text-zinc-500">
              {compactPostedLabel(postedLabel)}
            </p>
          ) : null}
        </div>
      </article>
    );
  }

  const shellClass = cn(
    "flex flex-col",
    "rounded-2xl",
    "px-3 py-3",
    DISCOVER_OPEN_HELP_REQUEST_CARD_SURFACE,
    "cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    DISCOVER_OPEN_HELP_REQUEST_CARD_HOVER,
    className,
  );

  return (
    <article {...articleProps} className={shellClass}>
      <div className="flex items-center gap-2.5">
        {heroImageUrl ? (
        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
            categoryIconCircleClass(row.service_type, "orange"),
          )}
        >
          <CategoryIcon serviceType={row.service_type} serviceDetails={row.service_details} className="h-5 w-5" />
        </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative flex min-w-0 flex-1 flex-col">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {!heroImageUrl ? (
                <CategoryIcon
                  serviceType={row.service_type}
                  serviceDetails={row.service_details}
                  className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400"
                />
              ) : null}
              <span className={cn(discoverCategoryLabelMutedClass, "sm:text-base")}>
                {categoryLabel}
              </span>
              <WhenBadge whenTimeframe={row.when_timeframe} createdAt={row.created_at} />
              {showAccepted ? (
                <MyRequestAcceptedCountBadge
                  acceptedCount={acceptedCount}
                  acceptedHelpers={acceptedHelpers}
                  size="lean"
                />
              ) : null}
            </div>

            {description ? (
              <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-muted-foreground sm:text-base">
                {description}
              </p>
            ) : null}

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground sm:text-[15px]">
              {row.location_city ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className={discoverMyRequestMetaIconClass} aria-hidden />
                  {feedLocationDisplayLabel(t, row.location_city)}
                </span>
              ) : null}
              {detailLine ? (
                <span className="inline-flex items-center gap-1.5">
                  {row.service_type === "cleaning" ? (
                    <Home className={discoverMyRequestMetaIconClass} aria-hidden />
                  ) : (
                    <Users className={discoverMyRequestMetaIconClass} aria-hidden />
                  )}
                  {detailLine}
                </span>
              ) : null}
              {scheduleLine ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className={discoverMyRequestMetaIconClass} aria-hidden />
                  {scheduleLine}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-end justify-between gap-2 pt-1 sm:w-[8rem] sm:shrink-0 sm:flex-col sm:items-end sm:justify-between sm:pt-0 md:pl-3">
            {!heroImageUrl ? (
              <CategoryIllustration
                serviceType={row.service_type}
                serviceDetails={row.service_details}
                className="h-20 w-20 shrink-0 sm:h-[5.5rem] sm:w-[5.5rem]"
              />
            ) : (
              <div className="text-right">
                {budget ? (
                  <>
                    <p className="text-xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
                      {budget}
                    </p>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {row.budget_rate_type === "fixed" ? "Fixed budget" : "Total budget"}
                    </p>
                  </>
                ) : null}
              </div>
            )}

            <button
              type="button"
              className={viewRequestBtnClass}
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              aria-label="View your request"
            >
              <ChevronRight className="h-4 w-4 rtl-flip-icon" strokeWidth={3} aria-hidden />
              {t("discover.viewRequest")}
            </button>
          </div>
        </div>
      </div>
      {postedLabel ? (
        <span className={cn("mt-2", myRequestPostedBadgeClass)}>{postedLabel}</span>
      ) : null}
    </article>
  );
}

export function DiscoverMyLiveHelpCard({
  row,
  otherPartyName,
  otherPartyLabel = "Helper",
  otherPartyPhotoUrl = null,
  onOpen,
  className,
  layout = "default",
  categoryIconTone = "green",
}: {
  row: Pick<
    DiscoverOpenHelpRequestRow,
    | "service_type"
    | "location_city"
    | "created_at"
    | "notes"
    | "ai_generated_copy"
    | "when_timeframe"
    | "budget_min"
    | "budget_max"
    | "budget_rate_type"
    | "service_details"
  >;
  otherPartyName: string;
  otherPartyLabel?: string;
  otherPartyPhotoUrl?: string | null;
  onOpen: () => void;
  className?: string;
  layout?: "default" | "carousel";
  categoryIconTone?: "green" | "orange";
}) {
  const { t } = useTranslation();
  const description = openHelpRequestDescription(row, t);
  const categoryLabel = serviceCategoryTitle(row.service_type).toUpperCase();
  const postedLabel = timeAgo(row.created_at);
  const photoSrc = resolveClientPhotoUrl(otherPartyPhotoUrl);
  const photoInitials = helperInitials(otherPartyName);
  const categoryIconColor =
    categoryIconTone === "orange"
      ? "text-orange-600 dark:text-orange-400"
      : "text-emerald-600 dark:text-emerald-400";

  const otherPartyPhoto = (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800 sm:h-[4.5rem] sm:w-[4.5rem]">
      {photoSrc ? (
        <img
          src={photoSrc}
          alt=""
          className="h-full w-full object-cover object-center"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-sm font-bold text-zinc-500 dark:text-zinc-300">
          {photoInitials}
        </span>
      )}
    </div>
  );

  const liveBadge = (
    <span
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300"
      aria-label={t("discover.liveHelp")}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden>
        <span className="absolute inset-0 rounded-full bg-emerald-500/70 motion-safe:animate-ping motion-reduce:hidden" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
      </span>
      Live
    </span>
  );

  const shellClass = cn(
    layout === "carousel" ? discoverRequestCardCarouselShellClass : "flex flex-col",
    "rounded-2xl",
    layout === "carousel" ? "px-3 py-2.5" : "px-3 py-3",
    DISCOVER_OPEN_HELP_REQUEST_CARD_SURFACE,
    "cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    DISCOVER_OPEN_HELP_REQUEST_CARD_HOVER,
    className,
  );

  const articleProps = {
    role: "button" as const,
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen();
      }
    },
    className: shellClass,
  };

  const chevron = (
    <ChevronRight
      className="h-5 w-5 shrink-0 text-zinc-300 rtl-flip-icon dark:text-zinc-600"
      strokeWidth={2}
      aria-hidden
    />
  );

  if (layout === "carousel") {
    return (
      <article {...articleProps}>
        <div className="flex h-full w-full items-center gap-3">
          {otherPartyPhoto}
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <CategoryIcon
                serviceType={row.service_type}
                serviceDetails={row.service_details}
                className={cn("h-4 w-4 shrink-0", categoryIconColor)}
              />
              <span className={discoverLiveHelpCategoryLabelClass}>{categoryLabel}</span>
              {liveBadge}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
              {row.location_city ? (
                <span className="inline-flex min-w-0 max-w-full items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {feedLocationDisplayLabel(t, row.location_city)}
                  </span>
                </span>
              ) : null}
              <span className="inline-flex min-w-0 items-center gap-1">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">
                  <span className="font-medium text-zinc-600 dark:text-zinc-300">{otherPartyLabel}</span>{" "}
                  {otherPartyName}
                </span>
              </span>
            </div>
          </div>
          {chevron}
        </div>
      </article>
    );
  }

  return (
    <article {...articleProps}>
      <div className="flex items-center gap-3">
        {otherPartyPhoto}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <CategoryIcon
              serviceType={row.service_type}
              serviceDetails={row.service_details}
              className={cn("h-4 w-4 shrink-0", categoryIconColor)}
            />
            <span className={cn(discoverLiveHelpCategoryLabelClass, "sm:text-[15px]")}>
              {categoryLabel}
            </span>
            {liveBadge}
          </div>

          {description ? (
            <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-muted-foreground sm:text-base">
              {description}
            </p>
          ) : null}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground sm:text-[15px]">
            {row.location_city ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                {feedLocationDisplayLabel(t, row.location_city)}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{otherPartyLabel}</span>{" "}
                {otherPartyName}
              </span>
            </span>
          </div>
        </div>
        {chevron}
      </div>
      {postedLabel ? (
        <span className={cn("mt-2", myRequestPostedBadgeClass)}>{postedLabel}</span>
      ) : null}
    </article>
  );
}

export function DiscoverOpenHelpRequestsSeeMoreButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-transparent bg-zinc-50 text-sm font-bold text-foreground transition-colors hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800",
        className,
      )}
    >
      {t("discover.seeMoreRequests")}
      <ChevronRight className="h-4 w-4 rtl-flip-icon" aria-hidden />
    </button>
  );
}
