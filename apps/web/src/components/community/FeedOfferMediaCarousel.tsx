import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { ChevronLeft, ChevronRight, ArrowUpRight, Star } from "lucide-react";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import { cn } from "@/lib/utils";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  feedPostServiceCategoryMeta,
  feedLocationDisplayLabel,
} from "@/lib/globalFeedPostUi";
import { getProfilePostMediaItems } from "@/lib/profilePostMedia";
import { isolatedOfferPostPath } from "@/lib/profilePostShare";
import { resolveSharedPostTitle } from "@/lib/shareLandingMeta";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import type { FeedPost } from "@/components/profile/ProfilePostsFeed";

type OfferFeedPost = Extract<FeedPost, { source: "post" }>;

type FeedOfferMediaCarouselProps = {
  offers: OfferFeedPost[];
  /** Starting index offset so each carousel in the feed highlights a different slice of offers. */
  offset?: number;
  className?: string;
};

const MAX_CAROUSEL_ITEMS = 8;

const CATEGORY_BADGE_COLORS: Record<string, string> = {
  cleaning: "bg-sky-500/85 text-white",
  cooking: "bg-orange-500/85 text-white",
  pickup_delivery: "bg-violet-500/85 text-white",
  nanny: "bg-emerald-500/85 text-white",
  home_maintenance: "bg-amber-500/85 text-white",
  beauty_personal_care: "bg-pink-500/85 text-white",
  heavy_lifting_moving: "bg-indigo-500/85 text-white",
  coaching_lessons: "bg-teal-500/85 text-white",
  shopping_errands: "bg-rose-500/85 text-white",
  pet_help: "bg-lime-600/85 text-white",
  elderly_help: "bg-cyan-600/85 text-white",
  paperwork_bureaucracy: "bg-slate-600/85 text-white",
  event_help: "bg-fuchsia-500/85 text-white",
  technical_help: "bg-blue-600/85 text-white",
  digital_creative: "bg-purple-500/85 text-white",
  religious_community: "bg-yellow-600/85 text-white",
  other_help: "bg-zinc-700/85 text-white",
};

/** Centered horizontal carousel of offer media cards with overlaid titles for the community feed. */
export function FeedOfferMediaCarousel({
  offers,
  offset = 0,
  className,
}: FeedOfferMediaCarouselProps) {
  const { t, i18n } = useTranslation();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const visibleOffers = useMemo(() => {
    if (offers.length === 0) return [];
    const count = Math.min(MAX_CAROUSEL_ITEMS, offers.length);
    const start = ((offset % offers.length) + offers.length) % offers.length;
    const rotated = [...offers.slice(start), ...offers.slice(0, start)];
    return rotated.slice(0, count);
  }, [offers, offset]);

  if (visibleOffers.length < 2) return null;

  const scrollByCards = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 280, behavior: "smooth" });
  };

  return (
    <section
      aria-label={t("communityFeed.featuredOffers", {
        defaultValue: "Featured offers",
      })}
      className={cn(
        "w-full px-3 py-2 md:px-0",
        className,
      )}
    >
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-50/90 via-white to-amber-50/70 p-4 shadow-[0_14px_38px_-18px_rgba(249,115,22,0.25)] dark:bg-gradient-to-br dark:from-[#1b1715] dark:via-[#14161b] dark:to-[#181512] dark:shadow-[0_18px_44px_-22px_rgba(0,0,0,0.8)] sm:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -end-16 -top-16 h-44 w-44 rounded-full bg-orange-400/15 blur-3xl dark:bg-orange-500/10"
        />
        <div className="relative mb-3.5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center rounded-full bg-orange-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
              {t("communityFeed.featuredOffersBadge", { defaultValue: "Offers" })}
            </span>
            <h3 className="truncate text-[15px] font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-[17px]">
              {t("communityFeed.featuredOffers", {
                defaultValue: "Featured offers near you",
              })}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              to="/searchpage"
              className="inline-flex items-center gap-0.5 rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-zinc-800 shadow-xs ring-1 ring-black/[0.06] transition hover:bg-white dark:bg-white/10 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-white/15"
            >
              {t("common.seeAll", { defaultValue: "See all" })}
              <ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" aria-hidden />
            </Link>
            <div className="hidden items-center gap-1 md:flex">
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                aria-label={t("common.previous", { defaultValue: "Previous" })}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-700 shadow-sm transition hover:bg-white active:scale-95 dark:border-white/10 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                aria-label={t("common.next", { defaultValue: "Next" })}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-700 shadow-sm transition hover:bg-white active:scale-95 dark:border-white/10 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </button>
            </div>
          </div>
        </div>

        <div
          ref={trackRef}
          className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
        {visibleOffers.map((offer) => {
          const mediaItems = getProfilePostMediaItems(offer);
          const firstImage = mediaItems.find((item) => item.media_type === "image");
          const catMeta = feedPostServiceCategoryMeta(t, offer);
          const imageSrc = firstImage?.storage_path
            ? publicProfileMediaPublicUrl(firstImage.storage_path)
            : categoryIllustrationSrc(catMeta?.id ?? "cleaning");
          const captionLine =
            typeof offer.caption === "string"
              ? offer.caption
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .find(Boolean) || ""
              : "";
          const metaTitle =
            typeof offer.post_metadata?.title === "string"
              ? offer.post_metadata.title.trim()
              : "";
          const aiCopyTitle =
            offer.ai_generated_copy &&
            typeof offer.ai_generated_copy === "object" &&
            typeof (offer.ai_generated_copy as { title?: unknown }).title === "string"
              ? String((offer.ai_generated_copy as { title: string }).title).trim()
              : "";
          const title =
            captionLine ||
            metaTitle ||
            aiCopyTitle ||
            resolveSharedPostTitle(t, {
              generatedCopy: offer.ai_generated_copy ?? null,
              postTypeId: offer.post_type_id,
              postMetadata: offer.post_metadata,
              caption: offer.caption,
            });
          const badgeColorClass =
            CATEGORY_BADGE_COLORS[catMeta?.id ?? ""] ??
            CATEGORY_BADGE_COLORS[catMeta?.iconId ?? ""] ??
            "bg-black/55 text-white";
          const cityRaw =
            typeof offer.post_metadata?.city === "string"
              ? offer.post_metadata.city
              : typeof offer.post_metadata?.location_city === "string"
                ? offer.post_metadata.location_city
                : offer.author?.city ?? null;
          const cityLabel = feedLocationDisplayLabel(t, cityRaw);
          const postedAgo = offer.created_at
            ? formatDistanceToNow(new Date(offer.created_at), {
                addSuffix: true,
                locale: dateFnsLocaleFor(i18n.language),
              })
            : "";

          const authorMeta = offer.author as {
            average_rating?: number | null;
            total_ratings?: number | null;
          } | null;
          const hasRating =
            typeof authorMeta?.average_rating === "number" &&
            authorMeta.average_rating > 0;

          return (
            <Link
              key={offer.id}
              to={isolatedOfferPostPath(offer.id)}
              className="group relative aspect-[4/5] w-[11.25rem] shrink-0 snap-start overflow-hidden rounded-2xl bg-zinc-100 shadow-sm ring-1 ring-black/[0.06] transition hover:-translate-y-0.5 hover:shadow-md dark:bg-zinc-900 dark:ring-white/10 sm:w-[12.5rem]"
            >
              <img
                src={imageSrc}
                alt={title}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
              />
              {(catMeta?.label || cityLabel) ? (
                <div className="absolute inset-x-2.5 top-2.5 flex items-start">
                  <span
                    className={cn(
                      "max-w-full truncate rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm backdrop-blur-md",
                      badgeColorClass,
                    )}
                  >
                    {[catMeta?.label, cityLabel].filter(Boolean).join(" · ")}
                  </span>
                </div>
              ) : null}
              <div className="absolute inset-x-3 bottom-3 flex flex-col items-start gap-1.5">
                {postedAgo || hasRating ? (
                  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white/95 ring-1 ring-white/15 backdrop-blur-md">
                    {hasRating ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-bold">
                        <Star
                          className="h-2.5 w-2.5 fill-amber-400 text-amber-400"
                          aria-hidden
                        />
                        <span className="tabular-nums">
                          {authorMeta!.average_rating!.toFixed(1)}
                        </span>
                        {typeof authorMeta?.total_ratings === "number" &&
                        authorMeta.total_ratings > 0 ? (
                          <span className="font-semibold text-white/75">
                            ({authorMeta.total_ratings})
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                    {hasRating && postedAgo ? (
                      <span aria-hidden className="shrink-0 text-white/50">
                        ·
                      </span>
                    ) : null}
                    {postedAgo ? (
                      <span className="truncate">{postedAgo}</span>
                    ) : null}
                  </span>
                ) : null}
                <p className="line-clamp-2 text-[13px] font-bold leading-snug text-white drop-shadow-sm sm:text-[14px]">
                  {title}
                </p>
              </div>
            </Link>
          );
        })}
        </div>
      </div>
    </section>
  );
}
