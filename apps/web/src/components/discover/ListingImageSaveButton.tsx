import { BadgeCheck, Bookmark, Loader2, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const listingImageGlassBadgeClass =
  "bg-white/90 text-zinc-800 shadow-sm ring-1 ring-white/90 backdrop-blur-md dark:bg-white/90 dark:text-zinc-900 dark:ring-white/90";

/** Verified label and review score, together on the top-start of a listing image. */
export function ListingImageCornerBadges({
  verifiedLabel,
  rating,
  ratingCount,
}: {
  verifiedLabel?: string | null;
  rating?: number | null;
  ratingCount?: number | null;
}) {
  const showRating = rating != null && rating > 0;
  if (!verifiedLabel && !showRating) return null;
  return (
    <span
      className={cn(
        listingImageGlassBadgeClass,
        "absolute start-2 top-2 z-[2] inline-flex max-w-[calc(100%-2.75rem)] flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full px-1.5 py-1 text-[11px] font-bold leading-none md:start-2.5 md:top-2.5 md:max-w-[calc(100%-3.25rem)] md:px-2 md:text-[12px]",
      )}
    >
      {verifiedLabel ? (
        <span className="inline-flex items-center gap-1">
          <BadgeCheck className="h-4 w-4 shrink-0" fill="#0ea5e9" color="#ffffff" aria-hidden />
          {verifiedLabel}
        </span>
      ) : null}
      {verifiedLabel && showRating ? (
        <span className="h-3 w-px shrink-0 bg-zinc-300" aria-hidden />
      ) : null}
      {showRating ? (
        <span className="inline-flex items-center gap-0.5">
          <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-hidden />
          {rating.toFixed(1)}
          <span className="font-semibold text-zinc-500">({ratingCount ?? 0})</span>
        </span>
      ) : null}
    </span>
  );
}

/** Bookmark on the top-end corner of a listing image. */
export function ListingImageSaveButton({
  saved,
  busy,
  label,
  onToggle,
}: {
  saved: boolean;
  busy: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={saved}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onToggle();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className={cn(
        listingImageGlassBadgeClass,
        "absolute top-1.5 end-1.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-60 md:top-2.5 md:end-2.5 md:h-9 md:w-9",
        saved && "text-amber-500",
      )}
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin md:h-4 md:w-4" aria-hidden />
      ) : (
        <Bookmark
          className={cn("h-3.5 w-3.5 md:h-4 md:w-4", saved && "fill-current")}
          strokeWidth={2.25}
          aria-hidden
        />
      )}
    </button>
  );
}
