import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowUp,
  BadgeCheck,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  HelpCircle,
  ImagePlus,
  List,
  Loader2,
  MapPin,
  MessageCircle,
  Radar,
  Share2,
  Star,
  Tag,
  User,
  Users,
  X,
} from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import {
  canonicalJobServiceType,
  isServiceCategoryId,
  originalServiceTypeFromDetails,
  otherHelpSubcategoryLabel,
  serviceCategoryLabel,
} from "@/lib/serviceCategories";
import { initialsGradient } from "@/components/ui/avatar";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { respondsWithinCardLabel } from "@/lib/liveCanStart";
import { isFreelancerInActive24hLiveWindow } from "@/lib/freelancerLiveWindow";
import {
  AnimatedProfileRing,
  AvailabilityCard,
  MemberSinceBadge,
  type PublicAvailability,
} from "@/components/profile/PublicProfileAppFeatures";
import { parseAvailability } from "@/lib/availability";
import { bidirectionalTextProps } from "@/lib/textDirection";
import { useToast } from "@/components/ui/toast";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import {
  RequestRecommendedHelpersSidebar,
  RequestRecommendedOffers,
} from "@/components/recommendations/RequestRecommendedMatches";
import { requestHelpSuggestionTitle } from "@/lib/requestHelpSuggestionDisplay";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { buildJobRequestSharePayload, isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import { readLiveRequestCache, writeLiveRequestCache } from "@/lib/liveRequestCache";
import {
  copyTextToClipboard,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { editOpenRequestPath } from "@/lib/editPostPaths";
import { jobAttachmentImageUrls } from "@/components/JobAttachedPhotosStrip";
import {
  openHelpRequestDescription,
  openHelpRequestTitle,
} from "@/lib/openHelpRequestDisplay";
import {
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
} from "@/lib/discoverCategoryTileIcons";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";

type FreelancerProfile = {
  bio: string | null;
  languages: string[];
  hourly_rate_min: number | null;
  hourly_rate_max: number | null;
  rating_avg: number;
  rating_count: number;
  live_until?: string | null;
  live_can_start_in?: string | null;
};

type Freelancer = {
  id: string;
  full_name: string;
  photo_url: string | null;
  city: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  is_verified?: boolean | null;
  confirmation_note?: string | null;
  is_open_job_accepted?: boolean;
  freelancer_profiles: FreelancerProfile;
};

type ProfileMedia = {
  id: string;
  media_type: "image" | "video";
  storage_path: string;
  sort_order: number;
};

type Review = {
  id: string;
  rating: number;
  review_text: string | null;
  created_at: string;
  reviewer: { full_name: string | null; photo_url: string | null } | null;
};

type ProfileDetails = {
  bio: string | null;
  created_at: string | null;
  categories: string[];
  languages: string[];
  availability: PublicAvailability | null;
  media: ProfileMedia[];
  reviews: Review[];
};

function mergeJobPreserveMedia(current: any, incoming: any) {
  if (!current) return incoming;
  if (!incoming) return current;
  const next = { ...current, ...incoming };
  const currentDetails =
    current.service_details && typeof current.service_details === "object"
      ? current.service_details
      : {};
  const incomingDetails =
    incoming.service_details && typeof incoming.service_details === "object"
      ? incoming.service_details
      : {};
  const mergedDetails = { ...currentDetails, ...incomingDetails };
  const currentOriginal = originalServiceTypeFromDetails(currentDetails);
  if (currentOriginal && !originalServiceTypeFromDetails(mergedDetails)) {
    mergedDetails.original_service_type = currentOriginal;
  }
  const currentImages = jobAttachmentImageUrls({ service_details: currentDetails });
  const nextImages = jobAttachmentImageUrls({ service_details: mergedDetails });
  if (currentImages.length > 0 && nextImages.length === 0) {
    if (Array.isArray(currentDetails.images)) mergedDetails.images = currentDetails.images;
    else if (Array.isArray(currentDetails.photos)) mergedDetails.photos = currentDetails.photos;
    else if (Array.isArray(currentDetails.media)) mergedDetails.media = currentDetails.media;
  }
  next.service_details = mergedDetails;
  return next;
}

const EMPTY_PROFILE: ProfileDetails = {
  bio: null,
  created_at: null,
  categories: [],
  languages: [],
  availability: null,
  media: [],
  reviews: [],
};

function elapsed(createdAt?: string | null) {
  const start = createdAt ? new Date(createdAt).getTime() : Date.now();
  const seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h
    ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const SEARCH_BLIPS = [
  { x: "24%", y: "36%", delay: "0s" },
  { x: "72%", y: "28%", delay: "0.7s" },
  { x: "78%", y: "64%", delay: "1.5s" },
  { x: "30%", y: "72%", delay: "2.2s" },
  { x: "54%", y: "20%", delay: "0.35s" },
] as const;

function FakeStaticMap() {
  return (
    <svg
      viewBox="0 0 400 240"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      aria-hidden
    >
      <rect width="400" height="240" className="fill-[#E9EAED] dark:fill-[#1B1E23]" />
      <path d="M349 -10 C330 55 377 91 351 145 C337 176 363 212 344 250 H410 V-10Z" className="fill-[#D8E3EE] dark:fill-[#18212C]" />
      <rect x="21" y="143" width="78" height="68" rx="9" className="fill-[#DCE8DC] dark:fill-[#1D2722]" />
      {[
        [18, 14, 65, 37], [104, 11, 70, 50], [195, 15, 62, 39], [275, 10, 55, 52],
        [10, 72, 90, 48], [121, 77, 52, 55], [195, 72, 70, 50], [284, 80, 44, 42],
        [112, 151, 61, 63], [193, 147, 56, 42], [267, 143, 62, 62], [16, 218, 82, 35],
        [181, 207, 76, 38],
      ].map(([x, y, w, h], index) => (
        <rect key={index} x={x} y={y} width={w} height={h} rx="5" className="fill-[#E0E1E5] dark:fill-[#21252B]" />
      ))}
      <g className="stroke-[#F7F7F8] dark:stroke-[#282C33]" fill="none" strokeWidth="6">
        <path d="M0 62 H400" /><path d="M0 132 H400" /><path d="M103 0 V240" />
        <path d="M181 0 V240" /><path d="M268 0 V240" /><path d="M337 0 V240" />
      </g>
      <g className="stroke-white dark:stroke-[#30353D]" fill="none" strokeWidth="11" strokeLinecap="round">
        <path d="M-15 192 C71 172 139 110 210 112 C276 115 302 182 420 170" />
        <path d="M44 -12 C70 49 159 72 227 45 C294 18 335 49 415 100" />
      </g>
      <path d="M-20 235 L410 20" className="stroke-[#F7F7F8] dark:stroke-[#282C33]" fill="none" strokeWidth="5" />
    </svg>
  );
}

function StaticMapHero({
  job,
  freelancers,
  categoryImageSrc,
}: {
  job: any;
  freelancers: Freelancer[];
  categoryImageSrc?: string | null;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const { t } = useTranslation();
  const pickup = job?.service_type === "pickup_delivery";

  return (
    <section className="relative h-[240px] w-full overflow-hidden md:h-[280px]">
      <FakeStaticMap />
      {pickup ? (
        <>
          <div className="absolute left-[23%] top-[58%] z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-orange-500 text-white shadow-md"><ArrowUp className="h-4 w-4" /></div>
          <div className="absolute right-[19%] top-[30%] z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-violet-500 text-white shadow-md"><Flag className="h-4 w-4" /></div>
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <line x1="27%" y1="64%" x2="77%" y2="36%" stroke="#f97316" strokeWidth="4" strokeDasharray="10 6" />
          </svg>
        </>
      ) : (
        <div className="absolute left-1/2 top-1/2 z-10 h-24 w-24 -translate-x-1/2 -translate-y-1/2">
          {[0, 1].map((index) => (
            <span key={index} className="absolute inset-0 animate-ping rounded-full border border-emerald-500/35" style={{ animationDelay: `${index * 900}ms`, animationDuration: "2800ms" }} />
          ))}
          <span className="absolute inset-4 rounded-full border border-emerald-500/40" />
          <span className="absolute inset-[28px] rounded-full border border-emerald-500/50" />
          <span className="absolute left-1/2 top-1/2 flex h-[52px] w-[52px] -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-white shadow-lg">
            {categoryImageSrc ? (
              <img src={categoryImageSrc} alt="" className="h-full w-full object-cover" />
            ) : (
              <Radar className="h-[26px] w-[26px] text-orange-500" />
            )}
          </span>
        </div>
      )}
      {!pickup && freelancers.length
        ? freelancers.slice(0, 30).map((helper, index) => {
            const angle = index * 2.4;
            const radius = 58 + (index % 3) * 12;
            return (
              <span
                key={helper.id}
                className={cn("absolute left-1/2 top-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-white shadow", helper.is_open_job_accepted ? "bg-amber-500" : "bg-emerald-500")}
                style={{ transform: `translate(calc(-50% + ${Math.cos(angle) * radius}px), calc(-50% + ${Math.sin(angle) * radius}px))` }}
              >
                <User className="h-[13px] w-[13px] fill-current" />
              </span>
            );
          })
        : !pickup
          ? SEARCH_BLIPS.map((blip, index) => (
              <span
                key={index}
                className="absolute z-20 h-2 w-2 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-emerald-400/90 shadow-[0_0_0_4px_rgba(52,211,153,0.16)]"
                style={{ left: blip.x, top: blip.y, animationDelay: blip.delay }}
              />
            ))
          : null}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(15,23,42,.16),transparent_28%,transparent_100%)]" />
      <div
        className="absolute left-3 top-3 z-30 inline-flex h-7 items-center gap-1.5 rounded-full bg-zinc-950/70 px-2.5 font-mono text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm"
        title={t("confirmedLive.timerHint", {
          defaultValue: "Time since you posted. Helpers usually reply within a few minutes.",
        })}
      >
        <Clock3 className="h-3.5 w-3.5" /> {elapsed(job?.created_at)}
      </div>
      <div
        className="absolute right-3 top-3 z-30 inline-flex h-7 items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
        title={t("confirmedLive.liveHint", {
          defaultValue: "Nearby helpers can see this request now",
        })}
      >
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inset-0 animate-ping rounded-full bg-white/80" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-white" />
        </span>
        {t("confirmedLive.live", { defaultValue: "Live" })}
      </div>
    </section>
  );
}

function RequestPreviewBox({
  job,
  categoryLabel,
  categoryImageSrc,
  onOpen,
}: {
  job: any;
  categoryLabel: string;
  categoryImageSrc?: string | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const photos = jobAttachmentImageUrls({ service_details: job?.service_details });
  const image = photos[0] || categoryImageSrc || null;
  const notes = typeof job?.notes === "string" ? job.notes.replace(/\s+/g, " ").trim() : "";
  const title = notes || openHelpRequestTitle(job, t);
  const description = openHelpRequestDescription(job, t);
  const city = typeof job?.location_city === "string" ? job.location_city.trim() : "";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="absolute bottom-3 left-3 z-30 flex max-w-[min(calc(100%-1.5rem),17.5rem)] items-center gap-2.5 overflow-hidden rounded-xl border border-white/80 bg-white/95 p-1.5 pe-3 text-start shadow-[0_8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-950/90 dark:hover:bg-zinc-900"
    >
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
        {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : null}
      </div>
      <div className="min-w-0 py-0.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
          {t("confirmedLive.yourRequest", { defaultValue: "Your request" })}
        </p>
        <h2 className="mt-0.5 line-clamp-1 text-[13px] font-semibold leading-snug tracking-tight text-zinc-900 dark:text-zinc-50">
          {title || categoryLabel}
        </h2>
        <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {city || description}
        </p>
      </div>
    </button>
  );
}

function WaitingForHelpers({
  category,
  sharing,
  hasPhoto,
  onShare,
  onAddPhoto,
  onViewPosts,
}: {
  category: string;
  sharing: boolean;
  hasPhoto: boolean;
  onShare: () => void;
  onAddPhoto: () => void;
  onViewPosts: () => void;
}) {
  const { t } = useTranslation();
  const headline = t("confirmedLive.statusNotify", {
    category,
    defaultValue: `Notifying nearby ${category} helpers`,
  });

  return (
    <section className="border-t border-zinc-100 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/80" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          {t("confirmedLive.requestLive", { defaultValue: "Your request is live" })}
        </div>
        <h2 className="mt-1.5 text-[15px] font-semibold leading-snug tracking-tight text-zinc-900 dark:text-zinc-50">
          {headline}
          <span className="ms-0.5 inline-flex w-[1.15em] overflow-hidden align-bottom" aria-hidden>
            <span className="animate-[pulse_1.2s_ease-in-out_infinite]">…</span>
          </span>
        </h2>
        <p className="mt-1 text-[12px] font-medium leading-snug text-zinc-500 dark:text-zinc-400">
          {t("confirmedLive.statusWait", {
            defaultValue: "Helpers usually reply within a few minutes. We’ll list them here as they confirm.",
          })}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] font-medium text-zinc-600 dark:text-zinc-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          {t("confirmedLive.stepPosted", { defaultValue: "Request posted" })}
        </span>
        <span className="hidden h-px w-6 bg-zinc-200 sm:block dark:bg-zinc-700" />
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:ring-emerald-800">
            <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          {t("confirmedLive.stepNotifying", { defaultValue: "Helpers being notified" })}
        </span>
        <span className="hidden h-px w-6 bg-zinc-200 sm:block dark:bg-zinc-700" />
        <span className="inline-flex items-center gap-1.5 text-zinc-400">
          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600" />
          {t("confirmedLive.stepPick", { defaultValue: "You choose a helper" })}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onShare}
          disabled={sharing}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-[13px] font-semibold text-zinc-800 transition hover:bg-zinc-100 disabled:opacity-70 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {sharing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
          {t("confirmedLive.shareFaster", { defaultValue: "Share to reach more people" })}
        </button>
        {hasPhoto ? null : (
          <button
            type="button"
            onClick={onAddPhoto}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-[13px] font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {t("confirmedLive.addPhoto", { defaultValue: "Add a photo" })}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onViewPosts}
        className="mt-3 text-[12px] font-medium text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
      >
        {t("confirmedLive.viewPosts", { defaultValue: "View community posts" })}
      </button>
    </section>
  );
}

function RowSkeleton() {
  return (
    <div className="flex h-[114px] gap-3 rounded-2xl bg-white p-[5px] dark:bg-zinc-950">
      <div className="h-[104px] w-[104px] animate-pulse rounded-xl bg-muted" />
      <div className="flex flex-1 flex-col gap-2 py-2">
        <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

function PageSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <main className="min-h-screen bg-zinc-50/80 pb-28 dark:bg-black">
      <header className="flex h-[46px] items-center gap-2 px-2 pb-1 pt-2">
        <button onClick={onBack} className="flex h-10 w-10 items-center justify-center md:hidden"><ChevronLeft /></button>
      </header>
      <div className="px-4 pt-3 md:px-8">
        <div className="relative h-[240px] w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-white dark:border-zinc-800 md:h-[280px]">
          <FakeStaticMap />
          <div className="absolute inset-0 bg-white/25 dark:bg-black/25" />
          <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-muted/80" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2.5 px-4 py-8 md:grid-cols-2">{[0, 1, 2, 3].map((key) => <RowSkeleton key={key} />)}</div>
    </main>
  );
}

function helperCardInitials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    const word = parts[0]!;
    return word.slice(0, Math.min(2, word.length)).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function ApplicantRow({ helper, gallery, replyLabel, onClick }: { helper: Freelancer; gallery: ProfileMedia[]; replyLabel: string | null; onClick: () => void }) {
  const fp = helper.freelancer_profiles;
  const firstImage = gallery.find((item) => item.media_type === "image");
  const image = helper.photo_url?.trim() || (firstImage ? publicProfileMediaPublicUrl(firstImage.storage_path) : null);
  const initials = helperCardInitials(helper.full_name);
  const categories = fp.live_until && isFreelancerInActive24hLiveWindow(fp) ? ["Available now"] : ["Helper"];
  const rate = fp.hourly_rate_min != null
    ? fp.hourly_rate_max != null && fp.hourly_rate_max !== fp.hourly_rate_min
      ? `₪${fp.hourly_rate_min}–${fp.hourly_rate_max}/hr`
      : `₪${fp.hourly_rate_min}/hr`
    : null;
  return (
    <button type="button" onClick={onClick} className="relative flex w-full gap-3 rounded-2xl bg-white p-[5px] pe-3 text-start transition hover:bg-zinc-50/80 active:opacity-80 dark:bg-zinc-950 dark:hover:bg-zinc-900">
      <div className="relative h-[104px] w-[104px] shrink-0 overflow-hidden rounded-[15px] bg-muted">
        {image ? (
          <img src={image} alt="" className="h-full w-full object-cover" />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-[34px] font-black tracking-tight text-white"
            style={{ backgroundImage: initialsGradient(helper.full_name || helper.id) }}
            aria-hidden
          >
            {initials}
          </div>
        )}
        <span className={cn("absolute bottom-1.5 right-1.5 h-4 w-4 rounded-full border-[2.5px] border-white", isFreelancerInActive24hLiveWindow(fp) ? "bg-emerald-500" : "bg-slate-400")} />
      </div>
      <div className="min-w-0 flex-1 space-y-[5px] pt-1">
        <div className="flex items-center gap-1">
          <span className="truncate text-base font-extrabold">{helper.full_name || "Helper"}</span>
          {helper.is_verified ? <BadgeCheck className="h-[17px] w-[17px] shrink-0 fill-emerald-500 text-white" /> : null}
        </div>
        <p className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-muted-foreground"><Briefcase className="h-[17px] w-[17px] shrink-0" />{categories.join(" · ")}</p>
        {helper.city ? <p className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-muted-foreground"><MapPin className="h-[17px] w-[17px] shrink-0" />{helper.city}</p> : null}
        <p className={cn("flex items-center gap-1.5 truncate font-bold", rate ? "text-[15.5px]" : "text-[13.5px] text-emerald-600")}>
          {rate ? <Tag className="h-[17px] w-[17px] shrink-0" /> : <MessageCircle className="h-[17px] w-[17px] shrink-0" />}
          {rate || (replyLabel ? `Replies · ${replyLabel}` : "Replies")}
        </p>
        {fp.rating_count > 0 ? <p className="flex items-center gap-1 text-[13px] font-semibold text-muted-foreground"><Star className="h-[15px] w-[15px] fill-amber-400 text-amber-400" />{fp.rating_avg.toFixed(1)} ({fp.rating_count})</p> : null}
      </div>
      <ChevronRight className="absolute bottom-3 right-3 h-5 w-5 text-muted-foreground" />
    </button>
  );
}

function ProfileSheet({
  helper,
  profile,
  loading,
  busy,
  onClose,
  onDecline,
  onSelect,
  onProfile,
}: {
  helper: Freelancer | null;
  profile: ProfileDetails;
  loading: boolean;
  busy: boolean;
  onClose: () => void;
  onDecline: () => void;
  onSelect: () => void;
  onProfile: () => void;
}) {
  if (!helper) return null;
  const fp = helper.freelancer_profiles;
  const categories = profile.categories.length ? profile.categories : ["Helper"];
  const gallery = profile.media;
  return (
    <div className="fixed inset-0 z-[300] bg-black/45" role="dialog" aria-modal="true" aria-label={`${helper.full_name} profile preview`}>
      <button className="absolute inset-0" onClick={onClose} aria-label="Close" />
      <section className="absolute inset-x-0 bottom-0 mx-auto flex h-[88dvh] max-w-[700px] flex-col overflow-hidden rounded-t-[28px] bg-background shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted-foreground/30" />
        <button onClick={onClose} className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-muted"><X className="h-5 w-5" /></button>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
          <div className="flex gap-4">
            <button onClick={onProfile} className="shrink-0"><AnimatedProfileRing photoUrl={helper.photo_url} name={helper.full_name || "Helper"} helper className="origin-top-left scale-[.74] -mb-[31px] -mr-[31px]" /></button>
            <div className="min-w-0 flex-1 space-y-1 pt-1">
              {profile.created_at ? <MemberSinceBadge createdAt={profile.created_at} helper /> : <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600"><Users className="h-5 w-5" /></span>}
              <h2 className="flex items-center gap-1 text-[22px] font-extrabold"><span className="truncate">{helper.full_name}</span>{helper.is_verified ? <BadgeCheck className="h-[17px] w-[17px] shrink-0 fill-emerald-500 text-white" /> : null}</h2>
              {helper.city ? <p className="-mt-1 text-[15px] font-semibold text-muted-foreground">{helper.city}</p> : null}
              {fp.rating_count ? <p className="flex items-center gap-1 text-sm font-bold"><Star className="h-4 w-4 fill-amber-400 text-amber-400" />{fp.rating_avg.toFixed(1)} ({fp.rating_count})</p> : <p className="text-xs font-extrabold uppercase text-emerald-600">New helper</p>}
            </div>
          </div>
          <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {categories.map((category) => <span key={category} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-muted px-3.5 py-2 text-sm font-bold"><HelpCircle className="h-[19px] w-[19px] text-emerald-600" />{isServiceCategoryId(category) ? serviceCategoryLabel(category) : category}</span>)}
          </div>
          {gallery.length ? (
            <div className="-mx-5 mt-4 flex snap-x gap-2 overflow-x-auto px-5">
              {gallery.map((item) => <div key={item.id} className="aspect-[1.28] w-full shrink-0 snap-center overflow-hidden rounded-[18px] bg-muted">{item.media_type === "video" ? <video src={publicProfileMediaPublicUrl(item.storage_path)} controls className="h-full w-full object-cover" /> : <img src={publicProfileMediaPublicUrl(item.storage_path)} alt="" className="h-full w-full object-cover" />}</div>)}
            </div>
          ) : null}
          {helper.confirmation_note ? <section className={cn("mt-4 rounded-2xl p-4", helper.is_open_job_accepted ? "bg-orange-500/10" : "bg-muted")}><h3 className="text-[11px] font-extrabold uppercase">Note from helper</h3><p {...bidirectionalTextProps(helper.confirmation_note, "mt-1 text-[15px]")}>{helper.confirmation_note}</p></section> : null}
          {loading ? <div className="mt-5 flex justify-center"><Loader2 className="animate-spin" /></div> : null}
          {(profile.bio || fp.bio) ? <section className="mt-5"><h3 className="text-[17px] font-extrabold">About</h3><p {...bidirectionalTextProps(profile.bio || fp.bio || "", "mt-2 text-base font-medium leading-[23px]")}>{profile.bio || fp.bio}</p></section> : null}
          {profile.availability ? <section className="mt-5"><h3 className="mb-2 text-[17px] font-extrabold">Available hours</h3><AvailabilityCard value={profile.availability} /></section> : null}
          {profile.reviews.length ? <section className="mt-5"><h3 className="text-[17px] font-extrabold">Reviews ({profile.reviews.length})</h3><div className="-mx-5 mt-2 flex snap-x gap-3 overflow-x-auto px-5">{profile.reviews.map((review) => <article key={review.id} className="w-[86%] shrink-0 snap-center rounded-2xl bg-[#F7F7F8] p-4 dark:bg-[#2C3038]"><div className="flex justify-between font-bold"><span>{review.reviewer?.full_name || "Member"}</span><span>★ {review.rating}</span></div><p {...bidirectionalTextProps(review.review_text || "No comments provided", "mt-3 line-clamp-4")}>“{review.review_text || "No comments provided"}”</p></article>)}</div></section> : null}
          <section className="mt-5 space-y-2 rounded-2xl bg-muted/60 p-3.5 text-sm">
            {fp.hourly_rate_min != null ? <p className="flex gap-2"><Tag className="h-5 w-5" /><b>₪{fp.hourly_rate_min}{fp.hourly_rate_max && fp.hourly_rate_max !== fp.hourly_rate_min ? `–${fp.hourly_rate_max}` : ""}/hr</b></p> : null}
            {profile.languages.length ? <p className="flex gap-2"><MessageCircle className="h-5 w-5" />{profile.languages.join(" · ")}</p> : null}
          </section>
          <button onClick={onProfile} className="mt-5 flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-muted font-bold"><User className="h-5 w-5" />View profile<ChevronRight className="h-5 w-5" /></button>
        </div>
        <footer className="flex gap-2.5 border-t bg-background px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5">
          <button disabled={busy} onClick={onDecline} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#f2f2f4] text-[15px] font-extrabold text-rose-500 disabled:opacity-50 dark:bg-[#25282f]">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <X className="h-[22px] w-[22px]" />}Decline</button>
          <button disabled={busy} onClick={onSelect} className={cn("flex h-[52px] flex-[1.5] items-center justify-center gap-2 rounded-full text-sm font-extrabold uppercase text-white disabled:opacity-50", helper.is_open_job_accepted ? "bg-[#059669]" : "bg-emerald-600")}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <MessageCircle className="h-[21px] w-[21px]" />}Select & Chat</button>
        </footer>
      </section>
    </div>
  );
}

export default function ConfirmedListParity() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();
  const { t } = useTranslation();
  const { user, profile: viewerProfile } = useAuth();
  const [sharing, setSharing] = useState(false);
  const [shareModal, setShareModal] = useState<ShareLinkModalData | null>(null);
  const resolvedJobId = jobId;
  const cachedLive = readLiveRequestCache(resolvedJobId);
  const seededJob =
    (location.state as { job?: any } | null)?.job ?? cachedLive?.job ?? null;
  const [job, setJob] = useState<any>(seededJob);
  const jobRef = useRef(job);
  jobRef.current = job;
  const [freelancers, setFreelancers] = useState<Freelancer[]>(
    () => (cachedLive?.freelancers as Freelancer[] | undefined) ?? [],
  );
  const [gallery, setGallery] = useState<Record<string, ProfileMedia[]>>({});
  const [replyStats, setReplyStats] = useState<Record<string, { avg_seconds: number; sample_count: number }>>({});
  const [loading, setLoading] = useState(!seededJob);
  const [helpersLoading, setHelpersLoading] = useState(
    () => !seededJob && !(cachedLive?.freelancers as Freelancer[] | undefined)?.length,
  );
  const [selected, setSelected] = useState<Freelancer | null>(null);
  const [profile, setProfile] = useState<ProfileDetails>(EMPTY_PROFILE);
  const [profileLoading, setProfileLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchConfirmed = useCallback(async () => {
    if (!jobId) return;
    try {
      const data = await apiGet<{ freelancers: Freelancer[]; job: any }>(`/api/jobs/${jobId}/confirmed`);
      setJob((current: any) => mergeJobPreserveMedia(current, data.job));
      setFreelancers(data.freelancers || []);
      writeLiveRequestCache(jobId, data.job ?? jobRef.current, data.freelancers || []);
      const ids = (data.freelancers || []).map((item) => item.id);
      if (ids.length) {
        const [mediaResult, statsResult] = await Promise.all([
          supabase.from("public_profile_media").select("id,user_id,media_type,storage_path,sort_order").in("user_id", ids).order("sort_order"),
          supabase.rpc("get_helper_chat_response_stats", { p_helper_ids: ids }),
        ]);
        const nextGallery: Record<string, ProfileMedia[]> = {};
        for (const item of (mediaResult.data || []) as (ProfileMedia & { user_id: string })[]) (nextGallery[item.user_id] ||= []).push(item);
        setGallery(nextGallery);
        const nextStats: Record<string, { avg_seconds: number; sample_count: number }> = {};
        for (const item of (statsResult.data || []) as any[]) nextStats[item.helper_id] = { avg_seconds: Number(item.avg_seconds), sample_count: Number(item.sample_count) };
        setReplyStats(nextStats);
      }
      setError("");
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Failed to load job details";
      const friendly = /JSON\.parse|Empty response|Invalid response/i.test(message)
        ? "Couldn’t load this request"
        : message;
      if (!jobRef.current) setError(friendly);
      else console.warn("[ConfirmedList] refresh failed", message);
    } finally {
      setLoading(false);
      setHelpersLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void fetchConfirmed();
    const id = window.setInterval(() => void fetchConfirmed(), 15_000);
    const focus = () => void fetchConfirmed();
    window.addEventListener("focus", focus);
    return () => { window.clearInterval(id); window.removeEventListener("focus", focus); };
  }, [fetchConfirmed]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setProfile(EMPTY_PROFILE);
    setProfileLoading(true);
    void Promise.all([
      supabase.from("profiles").select("bio,created_at,categories,languages,availability").eq("id", selected.id).maybeSingle(),
      supabase.from("job_reviews").select("id,rating,review_text,created_at,reviewer:profiles!reviewer_id(full_name,photo_url)").eq("reviewee_id", selected.id).order("created_at", { ascending: false }),
    ]).then(([profileResult, reviewsResult]) => {
      if (cancelled) return;
      const data = profileResult.data as any;
      setProfile({
        bio: data?.bio || null,
        created_at: data?.created_at || null,
        categories: Array.isArray(data?.categories) ? data.categories : [],
        languages: Array.isArray(data?.languages) ? data.languages : selected.freelancer_profiles.languages || [],
        availability: parseAvailability(data?.availability),
        media: gallery[selected.id] || [],
        reviews: (reviewsResult.data || []) as unknown as Review[],
      });
      setProfileLoading(false);
    });
    return () => { cancelled = true; };
  }, [selected, gallery]);

  async function decline() {
    if (!selected || !jobId) return;
    setBusy(true);
    try {
      await apiPost(`/api/jobs/${jobId}/decline`, { freelancer_id: selected.id });
      setFreelancers((rows) => rows.filter((row) => row.id !== selected.id));
      setSelected(null);
    } catch (cause) {
      setSelected(null);
      setError(cause instanceof Error ? cause.message : "Failed to decline helper");
    } finally { setBusy(false); }
  }

  async function selectAndChat() {
    if (!selected || !jobId) return;
    setBusy(true);
    try {
      const result = await apiPost<{ conversation_id: string }>(`/api/jobs/${jobId}/select`, { freelancer_id: selected.id });
      navigate(`/chat/${result.conversation_id}`, { replace: true });
    } catch (cause) {
      setSelected(null);
      setError(cause instanceof Error ? cause.message : "Failed to select helper");
      setBusy(false);
    }
  }

  async function shareRequest() {
    if (!jobId) return;
    setSharing(true);
    try {
      const caption = job?.notes || job?.service_details?.description || null;
      const payload = buildJobRequestSharePayload({
        jobId,
        authorName: viewerProfile?.full_name,
        caption,
        title: categoryLabel,
        body: caption,
      });

      let sharedViaNative = false;
      if (isTouchMobileShareEnvironment()) {
        const native = await shareViaNativeSheet(payload);
        if (native === "cancelled") return;
        sharedViaNative = native === "shared";
      }

      if (!sharedViaNative) {
        const copied = await copyTextToClipboard(payload.url);
        const photos = jobAttachmentImageUrls({ service_details: job?.service_details });
        setShareModal({
          ...payload,
          autoCopied: copied,
          preview: {
            imageUrl: photos[0] || categoryImageSrc,
            eyebrow: t("share.requestEyebrow", { defaultValue: "Request" }),
            title: categoryLabel,
            subtitle: caption,
          },
        });
        if (copied) {
          addToast({
            title: t("confirmedLive.linkCopied", { defaultValue: "Link copied" }),
            description: t("confirmedLive.pasteToShare", {
              defaultValue: "Paste anywhere to share this request.",
            }),
            variant: "success",
          });
        }
      } else if (user?.id) {
        const { error: shareError } = await supabase.from("job_request_shares").insert({
          job_id: jobId,
          user_id: user.id,
        });
        if (shareError) {
          console.error("[ConfirmedList] job_request_shares insert", shareError);
        }
      }
    } finally {
      setSharing(false);
    }
  }

  const categoryLabel = useMemo(() => {
    if (!job) return "Live request";
    const type = canonicalJobServiceType(job.service_type, job.service_details);
    const chip = requestHelpSuggestionTitle(type, job.service_details);
    if (chip) return chip;
    if (type === "other_help") {
      const subtype = job.service_details?.other_type;
      return otherHelpSubcategoryLabel(subtype) || serviceCategoryLabel(type);
    }
    return serviceCategoryLabel(type);
  }, [job]);
  const offersCategoryFilter = useMemo((): DiscoverHomeCategoryFilter => {
    const type = canonicalJobServiceType(job?.service_type, job?.service_details);
    if (isServiceCategoryId(type) && type !== "other_help") return type;
    return "other_help";
  }, [job?.service_details, job?.service_type]);
  const offersOtherSubFilter = useMemo(() => {
    if (canonicalJobServiceType(job?.service_type, job?.service_details) !== "other_help") return null;
    return helpCategoryIdFromServiceDetails(job?.service_details) ?? null;
  }, [job?.service_details, job?.service_type]);
  const offersViewerLocation = useMemo(() => {
    const lat = Number(job?.location_lat);
    const lng = Number(job?.location_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, city: job?.location_city ?? null };
  }, [job?.location_city, job?.location_lat, job?.location_lng]);
  const onlineCount = useMemo(
    () => freelancers.filter((item) => isFreelancerInActive24hLiveWindow(item.freelancer_profiles)).length,
    [freelancers],
  );
  const unreadCount = 0;
  const showStatusChips = freelancers.length > 0 || onlineCount > 0 || unreadCount > 0;
  const categoryImageSrc = useMemo(
    () =>
      categoryIllustrationSrc(
        canonicalJobServiceType(job?.service_type, job?.service_details),
        helpCategoryIdFromServiceDetails(job?.service_details),
      ),
    [job?.service_details, job?.service_type],
  );

  if (loading && !job) {
    return <PageSkeleton onBack={() => navigate(-1)} />;
  }

  return (
    <main
      data-confirmed-live-request-page=""
      className="relative flex min-h-[calc(100dvh-var(--app-mobile-header-stack)-1.5rem)] flex-col pb-[calc(88px+env(safe-area-inset-bottom))]"
    >
      <header className="flex min-h-[46px] items-center gap-2 px-2 pb-1 pt-[max(8px,env(safe-area-inset-top))] md:hidden">
        <button onClick={() => navigate(-1)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" aria-label="Back"><ChevronLeft className="h-6 w-6" /></button>
        <h1 className="sr-only">{categoryLabel || "Live request"}</h1>
      </header>
      <div className="flex w-full min-h-0 flex-1 flex-col lg:pe-[22rem] xl:pe-[24rem]">
        <div className="min-w-0 flex flex-1 flex-col px-4 pt-3 md:px-8 md:pt-5">
          <div className="shrink-0 overflow-hidden rounded-2xl bg-white dark:bg-zinc-950">
            <div className="relative">
              <StaticMapHero job={job} freelancers={freelancers} categoryImageSrc={categoryImageSrc} />
              {job ? (
                <RequestPreviewBox
                  job={job}
                  categoryLabel={categoryLabel}
                  categoryImageSrc={categoryImageSrc}
                  onOpen={() => jobId && navigate(isolatedOpenRequestPath(jobId))}
                />
              ) : null}
            </div>
            {!helpersLoading && !freelancers.length ? (
              <WaitingForHelpers
                category={(categoryLabel || "help").toLowerCase()}
                sharing={sharing}
                hasPhoto={jobAttachmentImageUrls({ service_details: job?.service_details }).length > 0}
                onShare={() => void shareRequest()}
                onAddPhoto={() => jobId && navigate(editOpenRequestPath(jobId))}
                onViewPosts={() => navigate("/community/feed")}
              />
            ) : null}
          </div>
          <div className="flex w-full flex-1 flex-col pb-6 pt-4">
            {showStatusChips ? (
              <section className="mb-3 flex flex-wrap items-center gap-2">
                {freelancers.length ? <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-[12px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"><Users className="h-3.5 w-3.5" />{freelancers.length} helper{freelancers.length === 1 ? "" : "s"}</span> : null}
                {onlineCount > 0 ? (
                  <button onClick={() => navigate(`/client/helpers?category=${encodeURIComponent(job?.service_type || "")}`)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 text-[12px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{onlineCount} online</button>
                ) : null}
                {unreadCount > 0 ? (
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-900 px-3 text-[12px] font-semibold text-white"><MessageCircle className="h-3.5 w-3.5" />{unreadCount}</span>
                ) : null}
              </section>
            ) : null}
            {error ? <div className="mb-3 w-full max-w-md rounded-xl bg-red-500/10 p-3 text-center text-sm text-red-600">{error}</div> : null}
            {helpersLoading || freelancers.length ? (
              <section className="grid w-full grid-cols-1 gap-2.5 md:grid-cols-2">
                {helpersLoading ? [0, 1, 2].map((key) => <RowSkeleton key={key} />) : freelancers.map((helper) => {
                  const stat = replyStats[helper.id];
                  return <ApplicantRow key={helper.id} helper={helper} gallery={gallery[helper.id] || []} replyLabel={respondsWithinCardLabel(stat?.avg_seconds, stat?.sample_count)} onClick={() => setSelected(helper)} />;
                })}
              </section>
            ) : null}
          </div>
          <section className="w-full space-y-6 pb-4 pt-2">
            <RequestRecommendedOffers jobId={jobId} enabled={Boolean(user)} />
            {job ? (
              <DiscoverHomeOffersForYou
                layout="grid"
                headingText="More offers"
                gridClassName="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3 2xl:grid-cols-4 md:gap-x-4 md:gap-y-5"
                showSortButton={false}
                hideWhenEmpty
                listingSort="newest"
                categoryFilter={offersCategoryFilter}
                otherSubFilter={offersOtherSubFilter}
                viewerLocation={offersViewerLocation}
              />
            ) : null}
          </section>
        </div>
        <RequestRecommendedHelpersSidebar jobId={jobId} enabled={Boolean(user)} />
      </div>
      <button
        onClick={() => jobId && navigate(isolatedOpenRequestPath(jobId))}
        className="fixed bottom-[max(18px,env(safe-area-inset-bottom))] end-[max(16px,env(safe-area-inset-right))] z-40 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500 px-4 text-[13px] font-semibold text-white shadow-lg shadow-orange-500/25"
      >
        <List className="h-4 w-4" />
        {t("confirmedLive.editPost", { defaultValue: "Edit post" })}
      </button>
      <ProfileSheet helper={selected} profile={profile} loading={profileLoading} busy={busy} onClose={() => !busy && setSelected(null)} onDecline={() => void decline()} onSelect={() => void selectAndChat()} onProfile={() => { if (selected) { setSelected(null); navigate(`/profile/${encodeURIComponent(selected.id)}`); } }} />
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
        onShared={() => {
          if (!user?.id || !jobId) return;
          void supabase.from("job_request_shares").insert({
            job_id: jobId,
            user_id: user.id,
          });
        }}
      />
    </main>
  );
}
