import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsGradient } from "@/components/ui/avatar";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { personInitials } from "@/lib/personInitials";
import { isServiceCategoryId, otherHelpSubcategoryLabel, serviceCategoryLabel } from "@/lib/serviceCategories";

export type FeedCarouselHelperProfile = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  city: string | null;
  categories: string[] | null;
  average_rating?: number | null;
  total_ratings?: number | null;
};

type FeedHelpersCarouselProps = {
  helpers: FeedCarouselHelperProfile[];
  offset?: number;
  className?: string;
};

const MAX_CAROUSEL_ITEMS = 10;

/** Borderless commercial banner carousel of local helper profiles and their help categories. */
export function FeedHelpersCarousel({
  helpers,
  offset = 0,
  className,
}: FeedHelpersCarouselProps) {
  const { t } = useTranslation();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const visibleHelpers = useMemo(() => {
    if (helpers.length === 0) return [];
    const count = Math.min(MAX_CAROUSEL_ITEMS, helpers.length);
    const start = ((offset % helpers.length) + helpers.length) % helpers.length;
    const rotated = [...helpers.slice(start), ...helpers.slice(0, start)];
    return rotated.slice(0, count);
  }, [helpers, offset]);

  if (visibleHelpers.length < 2) return null;

  const scrollByCards = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 280, behavior: "smooth" });
  };

  return (
    <section
      aria-label={t("communityFeed.featuredHelpers", {
        defaultValue: "Helpers near you",
      })}
      className={cn("mx-auto w-full max-w-3xl px-3 py-2 md:px-0", className)}
    >
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 p-4 shadow-[0_14px_38px_-18px_rgba(16,185,129,0.22)] dark:bg-gradient-to-br dark:from-[#131b18] dark:via-[#14161b] dark:to-[#121917] dark:shadow-[0_18px_44px_-22px_rgba(0,0,0,0.8)] sm:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -end-16 -top-16 h-44 w-44 rounded-full bg-emerald-400/15 blur-3xl dark:bg-emerald-500/10"
        />
        <div className="relative mb-3.5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              {t("communityFeed.featuredHelpersBadge", { defaultValue: "Helpers" })}
            </span>
            <h3 className="truncate text-[15px] font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-[17px]">
              {t("communityFeed.featuredHelpers", {
                defaultValue: "Helpers near you",
              })}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              to={CLIENT_HELPERS_PAGE_PATH}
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
          {visibleHelpers.map((helper) => {
            const name = helper.full_name?.trim() || "Member";
            const cityLabel = feedLocationDisplayLabel(
              t,
              helper.city ? helper.city.split(",")[0]?.trim() || helper.city : null,
            );
            const cats = (helper.categories ?? [])
              .map((c) => String(c).trim())
              .filter(
                (c, idx, arr) =>
                  c &&
                  c !== "other_help" &&
                  arr.indexOf(c) === idx &&
                  (isServiceCategoryId(c) || Boolean(otherHelpSubcategoryLabel(c))),
              );
            const photoUrl = helper.photo_url?.trim() || "";
            const rating = Number(helper.average_rating);
            const ratingCount = Number(helper.total_ratings) || 0;
            const hasRating = Number.isFinite(rating) && rating > 0 && ratingCount > 0;

            return (
              <Link
                key={helper.id}
                to={`/profile/${encodeURIComponent(helper.id)}`}
                className="group flex w-[11.25rem] shrink-0 snap-start flex-col transition hover:-translate-y-0.5 sm:w-[12.5rem]"
              >
                <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-2xl bg-zinc-900 shadow-md">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div
                      style={{ background: initialsGradient(name) }}
                      className="flex h-full w-full items-center justify-center transition-transform duration-300 group-hover:scale-105"
                    >
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur-md">
                        <span className="select-none text-2xl font-black tracking-tight text-white drop-shadow-sm">
                          {personInitials(name)}
                        </span>
                      </div>
                    </div>
                  )}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent"
                  />
                  {(cityLabel || hasRating) ? (
                    <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
                      {cityLabel ? (
                        <span className="min-w-0 truncate rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white/95 ring-1 ring-white/15 backdrop-blur-md">
                          {cityLabel}
                        </span>
                      ) : <span />}
                      {hasRating ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold text-white ring-1 ring-white/15 backdrop-blur-md">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden />
                          <span className="tabular-nums">{rating.toFixed(1)}</span>
                          <span className="text-white/75 tabular-nums">({ratingCount})</span>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="absolute inset-x-3 bottom-2.5">
                    <p className="line-clamp-1 text-[15px] font-extrabold leading-tight text-white drop-shadow-sm">
                      {name}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 pt-2">
                  {cats.length > 0 ? (
                    <>
                      {cats.slice(0, 2).map((catId) => {
                        const subLabel = otherHelpSubcategoryLabel(catId);
                        const label = subLabel
                          ? t(`otherHelpSubcategories.${catId}`, { defaultValue: subLabel })
                          : feedCategoryLabel(t, catId) || serviceCategoryLabel(catId);
                        return (
                          <span
                            key={catId}
                            className="max-w-full truncate rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
                          >
                            {label}
                          </span>
                        );
                      })}
                      {cats.length > 2 ? (
                        <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
                          +{cats.length - 2}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
