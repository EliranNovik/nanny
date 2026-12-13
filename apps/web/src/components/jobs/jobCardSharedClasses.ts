import { cn } from "@/lib/utils";

/**
 * Shared hover for tappable cards (jobs tabs, discover tiles, etc.):
 * subtle lift, layered shadow, border brighten, crisp active state.
 */
export const INTERACTIVE_CARD_HOVER =
  "transition-[transform,box-shadow,border-color] duration-300 ease-out " +
  "hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-lg hover:shadow-slate-900/[0.09] " +
  "active:translate-y-0 active:shadow-md active:duration-150 " +
  "dark:hover:border-white/[0.14] dark:hover:shadow-xl dark:hover:shadow-black/40";

/** Outer corner radius — shared by incoming job rows and open-request match cards. */
export const JOB_CARD_OUTER_CORNER = "rounded-[20px]";

/**
 * Flat chrome on every breakpoint. Overrides `Card` defaults (`sm:bg-card`, `sm:border`, shadows)
 * so job rows stay transparent on desktop — no grey panel.
 */
export const JOB_CARD_SHELL = cn(
  "group relative flex min-h-0 w-full min-w-0 flex-col overflow-hidden",
  JOB_CARD_OUTER_CORNER,
  "border border-slate-200/80 bg-white shadow-sm",
  "dark:border-white/5 dark:bg-zinc-900",
  INTERACTIVE_CARD_HOVER,
);

/** Thumb + profile row: scales up on desktop */
export const JOB_CARD_COMPACT_ROW = "flex gap-3 p-3 md:gap-5 md:p-6";

/** Service image / map thumbnail — wrap in a button with onClick; keep overlays/map `pointer-events-none` so clicks open the preview modal */
export const JOB_CARD_THUMB =
  "relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-sm ring-1 ring-black/5 dark:border-border/40 dark:bg-muted dark:ring-white/10 md:h-32 md:w-32 md:rounded-3xl";

/** Classes for `<button type="button">` wrapping the thumb (keep JOB_CARD_THUMB border; reset padding + focus ring) */
export const JOB_CARD_THUMB_BUTTON =
  "inline-flex cursor-pointer bg-transparent p-0 text-left outline-none transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-background";

/** Dashed empty-state panel — consistent with flat job cards */
export const JOB_CARD_EMPTY_PANEL = cn(
  JOB_CARD_OUTER_CORNER,
  "border border-dashed border-slate-300/45 bg-transparent shadow-none",
  "dark:border-zinc-600/40",
);

/** Open-help request tiles on Discover home (grid cards, my requests, live help). */
export const DISCOVER_OPEN_HELP_REQUEST_CARD_SURFACE = cn(
  "border-0 bg-zinc-50 shadow-none",
  "dark:bg-zinc-800",
);

export const DISCOVER_OPEN_HELP_REQUEST_CARD_HOVER = cn(
  "hover:bg-zinc-100 dark:hover:bg-zinc-700",
);

/**
 * Explore tab cards + discover home list rows — light: pale grey
 * (`bg-zinc-50`). Dark: filled panel + light shadow.
 */
export const EXPLORE_PAGE_CARD_SURFACE = cn(
  "border-0 bg-zinc-50 shadow-sm ring-0",
  "dark:border-0 dark:bg-zinc-900 dark:shadow-sm",
);

/** Hover for explore cards only — no border brightening (surface stays outline-free in light mode). */
export const EXPLORE_PAGE_CARD_HOVER = cn(
  "transition-[transform,box-shadow] duration-300 ease-out",
  "hover:-translate-y-0.5 hover:shadow-md hover:shadow-zinc-900/[0.06]",
  "active:translate-y-0 active:shadow-sm active:duration-150",
  "dark:hover:shadow-xl dark:hover:shadow-black/35",
);

/** Soft drop shadow for My requests and My offers boxes. */
export const MY_POSTED_CARD_SHADOW = cn(
  "!shadow-[0_10px_28px_-10px_rgba(24,24,27,0.22),0_2px_8px_-2px_rgba(24,24,27,0.08)]",
  "hover:!shadow-[0_16px_34px_-10px_rgba(24,24,27,0.28)]",
  "active:!shadow-[0_8px_18px_-10px_rgba(24,24,27,0.18)]",
  "dark:!shadow-[0_14px_32px_-12px_rgba(0,0,0,0.62)]",
  "dark:hover:!shadow-[0_18px_40px_-12px_rgba(0,0,0,0.72)]",
);

/** Same grid as Offers / Requests near you on the home tab. */
export const NEARBY_LISTING_GRID =
  "grid grid-cols-1 items-stretch gap-5 md:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 min-[1440px]:grid-cols-5";

/** Photo-top listing box used by Offers near you on desktop. */
export const NEARBY_LISTING_CARD = cn(
  "group flex h-[10rem] w-full cursor-pointer items-stretch gap-2.5 overflow-hidden rounded-[20px] p-0 pe-2 text-left",
  "md:h-full md:flex-col md:gap-0 md:self-stretch md:pe-0",
  "bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none transition-all",
  "hover:-translate-y-0.5 hover:shadow-[0_2px_6px_rgba(15,23,42,0.07),0_18px_40px_-8px_rgba(15,23,42,0.22)] active:opacity-80",
  "dark:bg-[#1d1f21] dark:shadow-none",
);

export const NEARBY_LISTING_IMAGE =
  "relative shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-800 w-[9.25rem] self-stretch md:aspect-[4/3] md:w-full md:self-auto";

export const NEARBY_LISTING_BODY =
  "flex min-h-0 min-w-0 flex-col w-0 flex-1 basis-0 justify-center md:w-full md:flex-1 md:justify-start md:px-4 md:pb-2 md:pt-2.5";

export const NEARBY_LISTING_MENU =
  "relative z-20 flex shrink-0 items-end self-end pb-2.5 pe-0.5 md:mx-4 md:mb-3.5 md:mt-auto md:items-center md:justify-end md:self-stretch md:p-0";

/** Image / map tile on explore job cards — light: inset grey, no ring; dark: subtle border. */
export const EXPLORE_PAGE_CARD_THUMB = cn(
  "relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-0 bg-zinc-100 shadow-none ring-0",
  "dark:border dark:border-white/10 dark:bg-muted/40 dark:shadow-sm dark:ring-1 dark:ring-white/10",
);

/** Stacked avatars on Explore cards — separation on grey card */
export const EXPLORE_PAGE_AVATAR_RING =
  "border-2 border-white shadow-sm dark:border-zinc-800";
