import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StarRating } from "@/components/StarRating";
import { DiscoverOverlaySnapSheet } from "@/lib/discoverSheetDialog";
import { avatarUrl } from "@/lib/imageTransform";
import { cn } from "@/lib/utils";

export type ProfileReviewItem = {
  id: string;
  rating: number;
  review_text: string | null;
  created_at: string;
  reviewer: {
    full_name: string | null;
    photo_url: string | null;
  };
  /** Job category this review is about, when known. */
  categoryLabel?: string | null;
};

const REVIEW_CARD_GRADIENTS = [
  "from-blue-400 to-orange-500",
  "from-green-400 to-teal-500",
  "from-orange-400 to-pink-500",
  "from-red-400 to-indigo-500",
  "from-orange-400 to-blue-500",
] as const;

function reviewGradient(index: number) {
  return REVIEW_CARD_GRADIENTS[index % REVIEW_CARD_GRADIENTS.length];
}

function reviewQuote(text: string | null) {
  return `"${text?.trim() || "No comments provided."}"`;
}

type ProfileReviewPreviewCardProps = {
  review: ProfileReviewItem;
  index: number;
  onClick?: () => void;
  className?: string;
  compact?: boolean;
};

export function ProfileReviewPreviewCard({
  review,
  index,
  onClick,
  className,
  compact = false,
}: ProfileReviewPreviewCardProps) {
  const gradient = reviewGradient(index);
  const CardTag = onClick ? "button" : "div";

  return (
    <CardTag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      role={onClick ? undefined : "listitem"}
      className={cn(
        "group relative flex w-[min(19rem,calc(100vw-2.5rem))] max-w-sm shrink-0 snap-start snap-always flex-col bg-[#FAFAFB] text-left shadow-sm transition-all duration-500 dark:border dark:border-white/15 dark:bg-zinc-800/95 dark:shadow-black/30",
        compact ? "rounded-2xl p-4 pt-9" : "rounded-3xl p-6 pt-12",
        onClick &&
          "cursor-pointer outline-none hover:shadow-lg active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-orange-500/50",
        className,
      )}
    >
      <div
        className={cn(
          "absolute rounded-full bg-gradient-to-br shadow-xl transition-transform duration-500 group-hover:scale-110",
          compact ? "-top-7 left-4 h-14 w-14 p-1" : "-top-10 left-6 h-20 w-20 p-1.5",
          gradient,
        )}
      >
        <Avatar className="h-full w-full border-4 border-[#FAFAFB] dark:border-zinc-800">
          <AvatarImage
            src={avatarUrl.xs(review.reviewer.photo_url)}
            className="object-cover"
          />
          <AvatarFallback className={cn("bg-transparent font-bold text-white", compact ? "text-sm" : "text-2xl")}>
            {review.reviewer.full_name?.slice(0, 2).toUpperCase() || "??"}
          </AvatarFallback>
        </Avatar>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 pr-2">
            <h4 className={cn("truncate font-bold text-gray-900 transition-colors group-hover:text-primary dark:text-white", compact ? "text-sm" : "text-lg")}>
              {review.reviewer.full_name}
            </h4>
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              {new Date(review.created_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 self-start rounded-full border border-yellow-400/20 bg-yellow-400/10 px-2.5 py-1">
            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
            <span className="text-[12px] font-black text-yellow-700 dark:text-yellow-500">
              {review.rating}
            </span>
          </div>
        </div>
        <p className={cn("flex-1 italic leading-relaxed text-gray-700 dark:text-slate-300", compact ? "line-clamp-3 text-sm" : "line-clamp-4 text-base")}>
          {reviewQuote(review.review_text)}
        </p>
        {review.categoryLabel ? (
          <p className={cn("truncate font-semibold text-slate-500 dark:text-slate-400", compact ? "mt-2 text-xs" : "mt-4 text-[13px]")}>
            {review.categoryLabel}
          </p>
        ) : null}
      </div>
    </CardTag>
  );
}

export function ProfileReviewCarousel({
  reviews,
  onSelect,
  className,
  fill = false,
  compact = false,
}: {
  reviews: ProfileReviewItem[];
  onSelect?: () => void;
  className?: string;
  /** Stretch cards across the row so a visible card is never sliced in half. */
  fill?: boolean;
  /** Smaller cards for a profile summary, such as Find Helpers. */
  compact?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncEnds = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const left = Math.abs(el.scrollLeft);
    setCanPrev(left > 8);
    setCanNext(max > 8 && left < max - 8);
  };

  useEffect(() => {
    syncEnds();
  }, [reviews.length]);

  const scrollByCard = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-review-card]");
    const step = (card?.offsetWidth ?? el.clientWidth) + 16;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -direction : direction) * step, behavior: "smooth" });
  };

  const showArrows = fill ? reviews.length > 3 : reviews.length > 1;

  return (
    <div className="relative">
      {showArrows ? (
        <>
          <button
            type="button"
            aria-label="Previous review"
            disabled={!canPrev}
            onClick={() => scrollByCard(-1)}
            className={cn(
              "absolute start-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-35 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
              compact ? "top-[3.25rem]" : "top-[4.75rem]",
            )}
          >
            <ChevronLeft className="h-4 w-4 rtl-flip-icon" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next review"
            disabled={!canNext}
            onClick={() => scrollByCard(1)}
            className={cn(
              "absolute end-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-35 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
              compact ? "top-[3.25rem]" : "top-[4.75rem]",
            )}
          >
            <ChevronRight className="h-4 w-4 rtl-flip-icon" aria-hidden />
          </button>
        </>
      ) : null}
      <div
        ref={scrollerRef}
        onScroll={syncEnds}
        className={cn(
          "flex snap-x snap-mandatory items-stretch overflow-x-auto scroll-smooth pb-3 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
          compact ? "gap-3 pt-10" : "gap-4 pt-16",
          className,
        )}
        role="list"
        aria-label="User reviews"
      >
        {reviews.map((review, idx) => (
          <div
            key={review.id}
            data-review-card=""
            className={cn(
              "snap-start snap-always",
              fill
                ? reviews.length <= 3
                  ? "flex min-w-0 flex-1 basis-0"
                  : "flex w-full shrink-0 sm:w-[calc((100%-1rem)/2)] xl:w-[calc((100%-2rem)/3)]"
                : "shrink-0",
            )}
          >
            <ProfileReviewPreviewCard
              review={review}
              index={idx}
              onClick={onSelect}
              compact={compact}
              className={
                fill
                  ? cn(
                      "h-full w-full max-w-none min-w-0 shrink",
                      compact ? "min-h-[168px]" : "min-h-[240px]",
                    )
                  : undefined
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileReviewListItem({
  review,
  index,
}: {
  review: ProfileReviewItem;
  index: number;
}) {
  const gradient = reviewGradient(index);

  return (
    <article className="flex gap-4 border-b border-border/40 pb-6 last:border-b-0 last:pb-0">
      <div
        className={cn(
          "h-14 w-14 shrink-0 rounded-full bg-gradient-to-br p-1 shadow-md",
          gradient,
        )}
      >
        <Avatar className="h-full w-full border-2 border-white dark:border-zinc-900">
          <AvatarImage
            src={avatarUrl.sm(review.reviewer.photo_url)}
            className="object-cover"
          />
          <AvatarFallback className="bg-transparent text-sm font-bold text-white">
            {review.reviewer.full_name?.slice(0, 2).toUpperCase() || "??"}
          </AvatarFallback>
        </Avatar>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900 dark:text-white">
              {review.reviewer.full_name || "Anonymous"}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              {new Date(review.created_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-full border border-yellow-400/20 bg-yellow-400/10 px-2 py-0.5">
            <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
            <span className="text-[11px] font-black text-yellow-700 dark:text-yellow-500">
              {review.rating}
            </span>
          </div>
        </div>
        <p className="mt-3 text-sm italic leading-relaxed text-slate-700 dark:text-slate-300">
          {reviewQuote(review.review_text)}
        </p>
        {review.categoryLabel ? (
          <p className="mt-2 truncate text-[13px] font-semibold text-slate-500 dark:text-slate-400">
            {review.categoryLabel}
          </p>
        ) : null}
      </div>
    </article>
  );
}

type ProfileReviewsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviews: ProfileReviewItem[];
  averageRating?: number;
  totalRatings?: number;
};

export function ProfileReviewsSheet({
  open,
  onOpenChange,
  reviews,
  averageRating = 0,
  totalRatings = 0,
}: ProfileReviewsSheetProps) {
  return (
    <DiscoverOverlaySnapSheet
      open={open}
      onOpenChange={onOpenChange}
      title="User reviews"
      desktopPlacement="right"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-border/40 px-5 pb-4 pt-5">
          <div className="flex items-center gap-2.5">
            <Star
              className="h-5 w-5 fill-amber-500 text-amber-500"
              aria-hidden
            />
            <h2 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
              User Reviews
            </h2>
            <span className="text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              ({reviews.length})
            </span>
          </div>
          {totalRatings > 0 ? (
            <div className="mt-3">
              <StarRating
                rating={averageRating}
                totalRatings={totalRatings}
                size="sm"
                className="justify-start"
              />
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {reviews.map((review, idx) => (
            <ProfileReviewListItem key={review.id} review={review} index={idx} />
          ))}
        </div>
      </div>
    </DiscoverOverlaySnapSheet>
  );
}
