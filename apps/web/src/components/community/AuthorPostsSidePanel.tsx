import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Banknote, ChevronDown, Clock3, Eye, Globe, PanelRightClose, PlayCircle } from "lucide-react";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeedPost } from "@/components/profile/ProfilePostsFeed";
import type {
  PublicAvailability,
  PublicRate,
} from "@/components/profile/PublicProfileAppFeatures";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import {
  availabilityStatus,
  availabilityTodayIndex,
  hasAnyAvailableDay,
  parseAvailability,
  summarizeSchedule,
} from "@/lib/availability";
import {
  OTHER_HELP_SUBCATEGORY_UI,
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
} from "@/lib/discoverCategoryTileIcons";
import { canonicalJobServiceType } from "@/lib/serviceCategories";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { useVideoPoster } from "@/lib/videoPoster";
import { linkedJobRequestIdFromPost } from "@/lib/createJobFromRequestHelpCompose";
import { isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type PanelItem = {
  id: string;
  source: "post" | "job_request";
  postTypeId: string;
  title: string;
  createdAt: string;
  mediaType: "image" | "video" | null;
  thumbUrl: string | null;
  isCategoryImage: boolean;
  linkedJobRequestId?: string | null;
};

function PanelThumb({ item, selected }: { item: PanelItem; selected: boolean }) {
  const poster = useVideoPoster(item.mediaType === "video" ? item.thumbUrl : null);
  const imageSrc =
    item.mediaType === "video"
      ? poster
      : item.thumbUrl || categoryIllustrationSrc("other_help");

  return (
    <span
      className={cn(
        "relative block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100 ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:ring-white/[0.08]",
        selected && "ring-2 ring-orange-500 dark:ring-orange-500",
      )}
    >
      {imageSrc ? (
        <img src={imageSrc} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-zinc-400">
          <PlayCircle className="h-5 w-5" aria-hidden />
        </span>
      )}
      {item.mediaType === "video" && imageSrc ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
          <PlayCircle className="h-4 w-4 text-white" strokeWidth={2.1} aria-hidden />
        </span>
      ) : null}
    </span>
  );
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Member";
}

const authorPostsAsideClass =
  "flex min-h-0 w-[196px] lg:w-[228px] xl:w-[260px] shrink-0 flex-col self-start overflow-hidden border-s border-zinc-200/80 bg-transparent transition-[width] duration-200 md:sticky md:top-[5.5rem] md:max-h-[calc(100dvh-5.5rem)] dark:border-white/[0.08]";

/** Holds the right column while the post detail is still loading. */
export function AuthorPostsSidePanelSkeleton({
  onCollapse,
}: {
  onCollapse?: () => void;
}) {
  return (
    <aside className={authorPostsAsideClass} aria-hidden>
      <div className="min-h-0 flex-1 space-y-3 xl:space-y-3.5 overflow-hidden px-2.5 xl:px-3 pt-[calc(env(safe-area-inset-top,0px)+18px)]">
        <header className="flex items-center justify-between gap-2 pb-0.5">
          <Skeleton className="h-5 w-32" />
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Hide panel"
            >
              <PanelRightClose className="h-4 w-4 rtl-flip-icon" />
            </button>
          ) : null}
        </header>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-2.5">
            <Skeleton className="h-14 w-14 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-10" />
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function relativeDate(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
  if (days === 0) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day");
  if (days < 7) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(date);
}

function metaString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function detailsRecord(details: unknown): Record<string, unknown> | null {
  if (!details) return null;
  if (typeof details === "string") {
    try {
      const parsed = JSON.parse(details) as unknown;
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof details === "object" ? (details as Record<string, unknown>) : null;
}

function categoryIdFromPostMeta(
  postTypeId: string,
  meta: Record<string, unknown> | null | undefined,
  customCategory: string | null | undefined,
): string | null {
  if (typeof meta?.service === "string" && meta.service.trim()) return meta.service.trim();
  if (typeof meta?.category === "string" && meta.category.trim()) return meta.category.trim();
  if (typeof meta?.custom_category === "string" && meta.custom_category.trim()) {
    return meta.custom_category.trim();
  }
  if (customCategory?.trim()) return customCategory.trim();
  if (postTypeId === "event") return "event_help";
  if (postTypeId === "community") return "other_help";
  return postTypeId || null;
}

/** Other-help subcategory id, so the side panel can show that icon instead of the generic Other image. */
function otherSubcategoryId(
  ...values: Array<string | null | undefined>
): string | null {
  for (const value of values) {
    const id = value?.trim().toLowerCase();
    if (id && OTHER_HELP_SUBCATEGORY_UI[id]) return id;
  }
  return null;
}

function requestThumb(row: DiscoverOpenHelpRequestRow): {
  url: string;
  isCategoryImage: boolean;
} {
  const details = detailsRecord(row.service_details);
  const categoryId = canonicalJobServiceType(row.service_type, details);
  const subcategory = otherSubcategoryId(
    helpCategoryIdFromServiceDetails(details),
    row.service_type,
  );
  const fromImages = details ? jobRequestImageUrls(details)[0] : null;
  if (fromImages) return { url: fromImages, isCategoryImage: false };
  if (categoryId && categoryId !== "other_help") {
    return { url: categoryIllustrationSrc(categoryId), isCategoryImage: true };
  }
  if (subcategory) {
    return { url: categoryIllustrationSrc(subcategory), isCategoryImage: true };
  }
  return { url: categoryIllustrationSrc(categoryId || row.service_type), isCategoryImage: true };
}

type HelperSidebarInfo = {
  availability: PublicAvailability | null;
  rate: PublicRate | null;
  languages: string[];
};

function normalizeHelperLanguages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function sidebarWeekdayLabel(index: number, language: string, weekday: "short" | "long") {
  return new Intl.DateTimeFormat(language, { weekday }).format(
    new Date(2023, 0, 1 + index),
  );
}

function SidebarAvailabilitySection({ value: raw }: { value: PublicAvailability | null | undefined }) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [, setMinuteTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMinuteTick((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const value = parseAvailability(raw);
  if (!value || (!hasAnyAvailableDay(value) && !value.flexible)) return null;
  const schedule = value.weeklySchedule;
  const todayIndex = availabilityTodayIndex(value);
  const statusResult = availabilityStatus(value);
  let status = t("publicProfileFeatures.noHours");
  let statusTone = "bg-zinc-400";
  if (statusResult.kind === "open") {
    status = t("publicProfileFeatures.availableNowUntil", { time: statusResult.end });
    statusTone = "bg-emerald-500";
  } else if (statusResult.kind === "next") {
    const when =
      statusResult.offset === 0
        ? t("publicProfileFeatures.today")
        : statusResult.offset === 1
          ? t("publicProfileFeatures.tomorrow")
          : sidebarWeekdayLabel(
              schedule.findIndex((row) => row.day === statusResult.day),
              i18n.language,
              "short",
            );
    status = t("publicProfileFeatures.availableAt", {
      when,
      time: statusResult.start,
    });
    statusTone = "bg-amber-500";
  } else if (statusResult.kind === "arrangement") {
    status = t("publicProfileFeatures.byArrangement");
  }
  const groups = summarizeSchedule(value, (index) =>
    sidebarWeekdayLabel(index, i18n.language, "short"),
  );
  const timezone = value.timezone;
  const visitorTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <section className="p-3.5">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full items-center justify-between gap-2 text-start outline-none"
        aria-expanded={expanded}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
          <Clock3 className="h-[18px] w-[18px] shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden />
          {t("publicProfileFeatures.availability")}
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform",
            expanded && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      <div className="mt-2 flex items-center gap-2 text-[12.5px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", statusTone)} aria-hidden />
        <span className="min-w-0">{status}</span>
      </div>
      {groups.length ? (
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          {groups.join(" · ")}
        </p>
      ) : null}
      {expanded ? (
        <div className="mt-3 space-y-1.5 border-t border-zinc-200/70 pt-2.5 dark:border-white/[0.06]">
          {schedule.map((row, index) => (
            <div
              key={row.day}
              className={cn(
                "flex items-center justify-between gap-3 text-[11.5px]",
                index === todayIndex
                  ? "font-semibold text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 dark:text-zinc-400",
              )}
            >
              <span>{sidebarWeekdayLabel(index, i18n.language, "long")}</span>
              <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                {row.on
                  ? `${row.start}–${row.end}`
                  : t("publicProfileFeatures.unavailable")}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {value.flexible || (value.minimumNoticeHours ?? 0) > 0 || (expanded && timezone !== visitorTimezone) ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {value.flexible ? (
            <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-300">
              {t("publicProfileFeatures.flexible")}
            </span>
          ) : null}
          {(value.minimumNoticeHours ?? 0) > 0 ? (
            <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-300">
              {t("publicProfileFeatures.bookAhead", {
                count: value.minimumNoticeHours,
              })}
            </span>
          ) : null}
          {expanded && timezone !== visitorTimezone ? (
            <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-300">
              {timezone}
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function SidebarHourlyRateSection({ rate }: { rate: PublicRate | null }) {
  const { t } = useTranslation();
  if (!rate?.show_rates) return null;
  const min = rate.hourly_rate_min;
  const max = rate.hourly_rate_max;
  if (min == null && max == null) return null;
  const single = min == null || max == null || min === max;
  const value = single
    ? t("publicProfileFeatures.rateSingle", { rate: min ?? max })
    : t("publicProfileFeatures.rateRange", { min, max });
  return (
    <section className="p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
        <Banknote className="h-[18px] w-[18px] shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden />
        {t("publicProfileFeatures.hourlyRate")}
      </div>
      <div className="mt-1.5 text-[19px] font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
        {value}
      </div>
    </section>
  );
}

export function AuthorPostsSidePanel({
  post,
  selectedKey,
  onCollapse,
}: {
  post: FeedPost;
  selectedKey?: string | null;
  onCollapse?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const authorId = post.author_id;
  const authorName = post.author?.full_name?.trim() || t("common.member", { defaultValue: "Member" });

  const { data: helperInfo, isPending: helperInfoPending } = useQuery({
    queryKey: ["post-detail-helper-info", authorId],
    enabled: Boolean(authorId),
    staleTime: 60_000,
    queryFn: async (): Promise<HelperSidebarInfo> => {
      const [profileResult, freelancerResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("availability, languages")
          .eq("id", authorId)
          .maybeSingle(),
        supabase
          .from("freelancer_profiles")
          .select("hourly_rate_min, hourly_rate_max, show_rates, languages")
          .eq("user_id", authorId)
          .maybeSingle(),
      ]);

      const availability = !profileResult.error
        ? parseAvailability(profileResult.data?.availability)
        : null;
      const rate = !freelancerResult.error
        ? ((freelancerResult.data as PublicRate | null) ?? null)
        : null;
      const profileLanguages = !profileResult.error
        ? normalizeHelperLanguages(profileResult.data?.languages)
        : [];
      const freelancerLanguages = !freelancerResult.error
        ? normalizeHelperLanguages(freelancerResult.data?.languages)
        : [];

      return {
        availability,
        rate,
        languages: profileLanguages.length > 0 ? profileLanguages : freelancerLanguages,
      };
    },
  });

  const isOfferPostDetail =
    post.source === "post" && post.post_type_id === "offer_service";

  const hasAvailability = Boolean(
    helperInfo?.availability &&
      (hasAnyAvailableDay(helperInfo.availability) || helperInfo.availability.flexible),
  );
  const hasRate = Boolean(
    !isOfferPostDetail &&
      helperInfo?.rate?.show_rates &&
      (helperInfo.rate.hourly_rate_min != null || helperInfo.rate.hourly_rate_max != null),
  );
  const languages = helperInfo?.languages ?? [];
  const hasLanguages = languages.length > 0;
  const hasHelperInfo = hasAvailability || hasRate || hasLanguages;

  const { data: items = [], isPending } = useQuery({
    queryKey: ["post-detail-author-posts", authorId, isOfferPostDetail ? "offer" : "all"],
    enabled: Boolean(authorId),
    staleTime: 60_000,
    queryFn: async (): Promise<PanelItem[]> => {
      const [profilePostsResult, requestsResult] = await Promise.all([
        supabase
          .from("profile_posts")
          .select(
            "id, caption, created_at, post_type_id, ai_generated_copy, media_type, storage_path, post_metadata, custom_category",
          )
          .eq("author_id", authorId)
          .order("created_at", { ascending: false })
          .limit(60),
        isOfferPostDetail
          ? Promise.resolve({ data: [], error: null })
          : supabase.rpc("get_discover_open_help_requests", { p_limit: 200 }),
      ]);
      if (profilePostsResult.error) throw profilePostsResult.error;
      if (requestsResult.error) throw requestsResult.error;

      const profileItems: PanelItem[] = (profilePostsResult.data ?? []).map((row) => {
        const copy = row.ai_generated_copy as { title?: string } | null;
        const storagePath =
          typeof row.storage_path === "string" && row.storage_path.trim()
            ? row.storage_path.trim()
            : null;
        const mediaType =
          row.media_type === "video" || row.media_type === "image"
            ? row.media_type
            : storagePath
              ? "image"
              : null;
        const postTypeId = String(row.post_type_id || "community");
        const meta =
          row.post_metadata && typeof row.post_metadata === "object"
            ? (row.post_metadata as Record<string, unknown>)
            : null;
        const linkedJobRequestId = linkedJobRequestIdFromPost({
          source: "post",
          id: String(row.id),
          post_type_id: postTypeId,
          post_metadata: meta,
        });
        const customCategory =
          typeof row.custom_category === "string" ? row.custom_category : null;
        const categoryId = categoryIdFromPostMeta(postTypeId, meta, customCategory);
        const subcategory = otherSubcategoryId(
          metaString(meta?.other_type),
          metaString(meta?.subcategory),
          metaString(meta?.custom_category),
          customCategory,
        );
        return {
          id: String(row.id),
          source: "post" as const,
          postTypeId,
          linkedJobRequestId,
          title:
            String(row.caption || "").trim() ||
            copy?.title?.trim() ||
            t("feed.postType.community", { defaultValue: "Community" }),
          createdAt: String(row.created_at),
          mediaType,
          thumbUrl: storagePath
            ? publicProfileMediaPublicUrl(storagePath)
            : categoryIllustrationSrc(subcategory || categoryId),
          isCategoryImage: !storagePath,
        };
      });
      const requestItems: PanelItem[] = ((requestsResult.data ?? []) as DiscoverOpenHelpRequestRow[])
        .filter((row) => row.client_id === authorId)
        .map((row) => {
          const thumb = requestThumb(row);
          return {
            id: row.id,
            source: "job_request" as const,
            postTypeId: "request_help",
            linkedJobRequestId: row.id,
            title:
              String(row.notes || "").trim() ||
              t("feed.postType.request_help", { defaultValue: "Request" }),
            createdAt: String(row.created_at || ""),
            mediaType: null,
            thumbUrl: thumb.url,
            isCategoryImage: thumb.isCategoryImage,
          };
        });

      const merged = [...profileItems, ...requestItems];
      const jobRequestIds = new Set(
        merged.filter((item) => item.source === "job_request").map((item) => item.id),
      );
      return merged
        .filter((item, index, all) => {
          if (
            item.source === "post" &&
            item.linkedJobRequestId &&
            jobRequestIds.has(item.linkedJobRequestId)
          ) {
            return false;
          }
          return (
            all.findIndex(
              (candidate) => candidate.id === item.id && candidate.source === item.source,
            ) === index
          );
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
  });

  const currentKey = selectedKey || `${post.source}:${post.id}`;
  const otherItems = items.filter((item) => {
    if (`${item.source}:${item.id}` === currentKey) return false;
    if (
      isOfferPostDetail &&
      (item.source === "job_request" || item.postTypeId !== "offer_service")
    ) {
      return false;
    }
    if (
      post.source === "job_request" &&
      item.linkedJobRequestId === post.id
    ) {
      return false;
    }
    if (
      post.source === "post" &&
      item.source === "job_request" &&
      post.post_metadata &&
      typeof post.post_metadata === "object" &&
      String((post.post_metadata as { job_request_id?: unknown }).job_request_id ?? "") ===
        item.id
    ) {
      return false;
    }
    return true;
  });

  if (helperInfoPending || (!hasHelperInfo && isPending)) {
    return <AuthorPostsSidePanelSkeleton onCollapse={onCollapse} />;
  }

  const morePostsTitle = isOfferPostDetail
    ? t("postDetailPanel.moreOffersBy", {
        name: firstName(authorName),
        defaultValue: `More offers by ${firstName(authorName)}`,
      })
    : t("postDetailPanel.moreBy", {
        name: firstName(authorName),
        defaultValue: `More by ${firstName(authorName)}`,
      });

function AuthorSidebarPostRow({
  item,
  selected,
  onSelect,
}: {
  item: PanelItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t, i18n } = useTranslation();
  const translation = useContentTranslation({
    contentKind: item.source === "job_request" ? "job_request" : "profile_post",
    contentId: item.id,
    title: item.title,
    body: null,
    enabled: Boolean(item.id && item.title),
    autoTranslate: true,
  });
  const displayTitle = translation.displayTitle ?? item.title;

  return (
    <button
      type="button"
      disabled={selected}
      onClick={onSelect}
      className={cn(
        "group flex w-full items-start gap-2.5 rounded-xl bg-zinc-50/70 p-2.5 text-start transition hover:bg-zinc-100/90 dark:bg-zinc-800/70 dark:hover:bg-zinc-800",
        selected && "bg-orange-50/90 ring-1 ring-orange-500/30 dark:bg-orange-500/10",
      )}
    >
      <PanelThumb item={item} selected={selected} />
      <span className="min-w-0 flex-1 pt-0.5">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-400">
            {t(`feed.postType.${item.postTypeId}`, {
              defaultValue: item.postTypeId,
            })}
          </span>
          {selected ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-orange-600">
              <Eye className="h-3 w-3" />
              {t("postDetailPanel.viewing", { defaultValue: "Viewing" })}
            </span>
          ) : null}
          <span className="ms-auto inline-flex shrink-0 items-center rounded-full bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-zinc-600 dark:bg-white/[0.08] dark:text-zinc-300">
            {relativeDate(item.createdAt, i18n.language)}
          </span>
        </span>
        <span className="mt-1 line-clamp-2 text-[12.5px] font-semibold leading-snug text-zinc-800 dark:text-zinc-100">
          {displayTitle}
        </span>
      </span>
    </button>
  );
}

  const postsList = (
    <div className="space-y-2">
      {otherItems.map((item) => {
        const selected = currentKey === `${item.source}:${item.id}`;
        return (
          <AuthorSidebarPostRow
            key={`${item.source}:${item.id}`}
            item={item}
            selected={selected}
            onSelect={() =>
              navigate(
                item.source === "job_request"
                  ? isolatedOpenRequestPath(item.id)
                  : `/offers/${item.id}`,
              )
            }
          />
        );
      })}
    </div>
  );

  return (
    <aside className={authorPostsAsideClass}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 xl:px-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] pt-[calc(env(safe-area-inset-top,0px)+18px)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <header className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            {hasHelperInfo ? (
              <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
                {t("postDetailPanel.helperProfile", { defaultValue: "Helper profile" })}
              </span>
            ) : null}
            <h2 className="min-w-0 truncate text-[14px] xl:text-[15px] font-bold tracking-[-0.2px] text-zinc-900 dark:text-zinc-50">
              {hasHelperInfo
                ? t("postDetailPanel.aboutHelper", {
                    name: firstName(authorName),
                    defaultValue: `About ${firstName(authorName)}`,
                  })
                : morePostsTitle}
            </h2>
          </div>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label={t("feed.sidePanel.close", { defaultValue: "Hide panel" })}
            >
              <PanelRightClose className="h-4 w-4 rtl-flip-icon" />
            </button>
          ) : null}
        </header>
        {hasHelperInfo ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl bg-zinc-50/70 divide-y divide-zinc-200/70 dark:bg-zinc-800/70 dark:divide-white/[0.08]">
              {hasRate ? <SidebarHourlyRateSection rate={helperInfo?.rate ?? null} /> : null}
              {hasAvailability ? (
                <SidebarAvailabilitySection value={helperInfo?.availability} />
              ) : null}
              {hasLanguages ? (
                <section className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                    <Globe className="h-[18px] w-[18px] shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden />
                    {t("profile.languages", { defaultValue: "Languages" })}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {languages.map((lang) => (
                      <span
                        key={lang}
                        className="inline-flex items-center rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-[11.5px] font-medium text-zinc-700 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-200"
                      >
                        {t(`languages.${lang.trim().toLowerCase()}`, {
                          defaultValue: lang,
                        })}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
            {otherItems.length > 0 ? (
              <div className="pt-1">
                <h3 className="mb-2 truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                  {morePostsTitle}
                </h3>
                {postsList}
              </div>
            ) : null}
          </div>
        ) : otherItems.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-zinc-500 dark:text-zinc-400">
            {t("postDetailPanel.emptyOther", { defaultValue: "No other posts yet" })}
          </p>
        ) : (
          postsList
        )}
      </div>
    </aside>
  );
}
