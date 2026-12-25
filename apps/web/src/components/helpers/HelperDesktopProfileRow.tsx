import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Circle, GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import {
  Award,
  BadgeCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Heart,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageCircle,
  Play,
  Plus,
  Star,
} from "lucide-react";
import { AvailabilityCard } from "@/components/profile/PublicProfileAppFeatures";
import { StarRating } from "@/components/StarRating";
import {
  ProfileReviewCarousel,
  type ProfileReviewItem,
} from "@/components/profile/ProfileReviewsSheet";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { openCommunityContact } from "@/lib/communityContact";
import { isolatedOfferPostPath } from "@/lib/profilePostShare";
import { publicProfileMediaPublicUrl, publicProfileMediaUrl } from "@/lib/publicProfileMedia";
import { PosterVideo } from "@/lib/videoPoster";
import {
  AVAILABILITY_DAYS,
  hasAnyAvailableDay,
  parseAvailability,
  type AvailabilityDayName,
} from "@/lib/availability";
import { isFreelancerInActive24hLiveWindow } from "@/lib/freelancerLiveWindow";
import {
  GOOGLE_MAP_EMBED_OPTIONS,
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_SCRIPT_ID,
} from "@/lib/googleMapsLoader";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
  otherHelpSubcategoryLabel,
  postServiceCategoryLabel,
  serviceCategoryLabel,
  type ServiceCategoryId,
} from "@/lib/serviceCategories";
import type { HelperResult } from "@/pages/client/HelpersPage";
import type { HelperOfferPreview, PublicProfileGalleryRow } from "@/components/helpers/HelperResultProfileCard";

const AREA_FILTER_MAX = 300;

export type DesktopHelperFilters = {
  days: AvailabilityDayName[];
  timeFrom: number | null;
  timeTo: number | null;
  ratingMin: number;
  ratingMax: number;
  maxKm: number;
  topHelperOnly: boolean;
};

export const DEFAULT_DESKTOP_HELPER_FILTERS: DesktopHelperFilters = {
  days: [],
  timeFrom: null,
  timeTo: null,
  ratingMin: 0,
  ratingMax: 5,
  maxKm: AREA_FILTER_MAX,
  topHelperOnly: false,
};

const TIME_HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

type ReviewRow = {
  id: string;
  rating: number;
  review_text: string | null;
  created_at: string;
  reviewer:
  | { full_name: string | null; photo_url: string | null }
  | { full_name: string | null; photo_url: string | null }[]
  | null;
  job:
  | { service_type: string | null }
  | { service_type: string | null }[]
  | null;
};

function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function cityLabel(raw: string | null | undefined): string | null {
  const city = (raw ?? "").split(",")[0]?.trim();
  return city || null;
}

function SectionTitle({ label }: { label: string }) {
  return (
    <h3 className="mb-3 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
      {label}
    </h3>
  );
}

function availabilityIsPublic(value: unknown): boolean {
  const parsed = parseAvailability(value);
  return Boolean(parsed && (hasAnyAvailableDay(parsed) || parsed.flexible));
}

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + (minute || 0);
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function desktopFiltersAreActive(
  filters: DesktopHelperFilters,
  categoryCount: number,
): boolean {
  return (
    categoryCount > 0 ||
    filters.days.length > 0 ||
    filters.timeFrom != null ||
    filters.timeTo != null ||
    filters.ratingMin > 0 ||
    filters.ratingMax < 5 ||
    filters.maxKm < AREA_FILTER_MAX ||
    filters.topHelperOnly
  );
}

export function helperMatchesDesktopFilters(
  helper: HelperResult,
  filters: DesktopHelperFilters,
): boolean {
  const availabilityOn =
    filters.days.length > 0 || filters.timeFrom != null || filters.timeTo != null;
  if (availabilityOn) {
    const parsed = parseAvailability(helper.availability);
    if (!parsed?.flexible) {
      const hits = parsed?.weeklySchedule.some((row) => {
        if (!row.on) return false;
        if (filters.days.length > 0 && !filters.days.includes(row.day)) return false;
        if (filters.timeFrom == null && filters.timeTo == null) return true;
        const start = clockMinutes(row.start);
        const end = clockMinutes(row.end);
        const from = (filters.timeFrom ?? 0) * 60;
        const to = (filters.timeTo ?? 24) * 60;
        return start < to && end > from;
      });
      if (!hits) return false;
    }
  }

  if (filters.ratingMin > 0 || filters.ratingMax < 5) {
    const rating = helper.average_rating ?? 0;
    const rated = (helper.total_ratings ?? 0) > 0 && rating > 0;
    if (!rated || rating < filters.ratingMin || rating > filters.ratingMax) return false;
  }

  if (filters.topHelperOnly) {
    const rating = helper.average_rating ?? 0;
    const rated = (helper.total_ratings ?? 0) > 0 && rating > 0;
    if (!rated || rating < 4.5) return false;
  }

  if (filters.maxKm < AREA_FILTER_MAX) {
    if (helper.distanceKm == null || helper.distanceKm > filters.maxKm) return false;
  }
  return true;
}

function rangePercent(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
}

function FilterRangeBar({
  min,
  max,
  step,
  low,
  high,
  onLow,
  onHigh,
  lowLabel,
  highLabel,
}: {
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  onLow?: (value: number) => void;
  onHigh: (value: number) => void;
  lowLabel?: string;
  highLabel: string;
}) {
  const start = onLow ? rangePercent(low, min, max) : 0;
  const end = rangePercent(high, min, max);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[12px] font-bold tabular-nums text-zinc-700 dark:text-zinc-200">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
      <div className="relative flex h-6 items-center">
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />
        <div
          className="absolute h-1.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500"
          style={{ left: `${start}%`, width: `${Math.max(end - start, 0)}%` }}
        />
        {onLow ? (
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={low}
            aria-label={lowLabel}
            onChange={(event) => onLow(Number(event.target.value))}
            className="filter-range absolute inset-x-0 z-20 w-full"
          />
        ) : null}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={high}
          aria-label={highLabel}
          onChange={(event) => onHigh(Number(event.target.value))}
          className="filter-range absolute inset-x-0 z-10 w-full"
        />
      </div>
    </div>
  );
}

function FilterTabButton({
  open,
  icon: Icon,
  label,
  onClick,
}: {
  open: boolean;
  icon: typeof Clock3;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className={cn(
        "flex h-11 w-full items-center gap-2.5 rounded-2xl px-3 text-start text-[13px] font-bold transition",
        open
          ? "bg-white text-zinc-950 shadow-sm ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:text-white dark:ring-white/10"
          : "text-zinc-600 hover:bg-white/80 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <ChevronDown
        className={cn("h-4 w-4 shrink-0 transition", open && "rotate-180")}
        strokeWidth={2.4}
        aria-hidden
      />
    </button>
  );
}

export function HelperDesktopTabRail({
  filters,
  onChange,
  selectedCategories,
  onToggleCategory,
  selectedOtherSubs,
  onToggleOtherSub,
  onClear,
  onShowOnMap,
}: {
  filters: DesktopHelperFilters;
  onChange: (next: DesktopHelperFilters) => void;
  selectedCategories: ReadonlySet<ServiceCategoryId>;
  onToggleCategory: (id: ServiceCategoryId) => void;
  selectedOtherSubs: ReadonlySet<string>;
  onToggleOtherSub: (id: string) => void;
  onClear: () => void;
  onShowOnMap: () => void;
}) {
  const { t, i18n } = useTranslation();
  type FilterSectionKey = "categories" | "availability" | "reviews" | "area";
  const [openSections, setOpenSections] = useState<Set<FilterSectionKey>>(
    () => new Set<FilterSectionKey>(["categories", "availability", "reviews", "area"]),
  );
  const showClear = desktopFiltersAreActive(filters, selectedCategories.size);
  const toggleSection = (section: FilterSectionKey) => {
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };
  const dayLabel = (index: number) =>
    new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" }).format(
      new Date(2023, 0, 1 + index),
    );

  return (
    <nav
      aria-label={t("findHelpersPage.filtersLabel", { defaultValue: "Filters" })}
      className="sticky top-3 z-20 flex max-h-[calc(100dvh-5.5rem)] w-[16.5rem] shrink-0 flex-col gap-3 self-start overflow-y-auto rounded-[1.6rem] bg-zinc-100/90 p-3 shadow-sm ring-1 ring-black/[0.04] dark:bg-zinc-900/90 dark:ring-white/10"
    >
      <p className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
        {t("findHelpersPage.filtersLabel", { defaultValue: "Filters" })}
      </p>

      <section>
        <FilterTabButton
          open={openSections.has("categories")}
          icon={LayoutGrid}
          label={t("findHelpersPage.filterCategories")}
          onClick={() => toggleSection("categories")}
        />
        {openSections.has("categories") ? (
          <div className="mt-3 px-1 pb-1">
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_CATEGORIES.map((cat) => {
                const on = selectedCategories.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onToggleCategory(cat.id)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold",
                      on
                        ? "bg-orange-500 text-white"
                        : "bg-white text-zinc-700 dark:bg-zinc-800 dark:text-zinc-100",
                    )}
                  >
                    {t(`feed.categories.${cat.id}`, { defaultValue: cat.label })}
                    {cat.id === "other_help" ? (
                      <Plus
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 transition-transform",
                          on && "rotate-45",
                        )}
                        strokeWidth={2.5}
                        aria-hidden
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            {selectedCategories.has("other_help") ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {OTHER_HELP_SUBCATEGORIES.map((sub) => {
                  const on = selectedOtherSubs.has(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onToggleOtherSub(sub.id)}
                      className={cn(
                        "rounded-full px-2 py-1 text-[11px] font-semibold",
                        on
                          ? "bg-violet-600 text-white"
                          : "bg-white text-zinc-600 dark:bg-zinc-800 dark:text-zinc-200",
                      )}
                    >
                      {t(`otherHelpSubcategories.${sub.id}`, {
                        defaultValue: otherHelpSubcategoryLabel(sub.id) ?? sub.label,
                      })}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section>
        <FilterTabButton
          open={openSections.has("availability")}
          icon={Clock3}
          label={t("findHelpersPage.tabs.availability")}
          onClick={() => toggleSection("availability")}
        />
        {openSections.has("availability") ? (
          <div className="mt-3">
            <div className="grid grid-cols-7 gap-1 px-1">
              {AVAILABILITY_DAYS.map((day, index) => {
                const on = filters.days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    aria-label={day}
                    onClick={() =>
                      onChange({
                        ...filters,
                        days: on ? filters.days.filter((item) => item !== day) : [...filters.days, day],
                      })
                    }
                    className={cn(
                      "flex h-8 items-center justify-center rounded-full text-[11px] font-bold",
                      on
                        ? "bg-orange-500 text-white"
                        : "bg-white text-zinc-600 dark:bg-zinc-800 dark:text-zinc-200",
                    )}
                  >
                    {dayLabel(index)}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-bold text-zinc-500">
                {t("findHelpersPage.timeFrom", { defaultValue: "From" })}
                <select
                  value={filters.timeFrom ?? ""}
                  onChange={(event) =>
                    onChange({
                      ...filters,
                      timeFrom: event.target.value === "" ? null : Number(event.target.value),
                    })
                  }
                  className="mt-1 h-9 w-full rounded-xl bg-white px-2 text-[13px] font-bold text-zinc-900 dark:bg-zinc-800 dark:text-white"
                >
                  <option value="">{t("findHelpersPage.anyTime", { defaultValue: "Any" })}</option>
                  {TIME_HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {hourLabel(hour)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-bold text-zinc-500">
                {t("findHelpersPage.timeTo", { defaultValue: "To" })}
                <select
                  value={filters.timeTo ?? ""}
                  onChange={(event) =>
                    onChange({
                      ...filters,
                      timeTo: event.target.value === "" ? null : Number(event.target.value),
                    })
                  }
                  className="mt-1 h-9 w-full rounded-xl bg-white px-2 text-[13px] font-bold text-zinc-900 dark:bg-zinc-800 dark:text-white"
                >
                  <option value="">{t("findHelpersPage.anyTime", { defaultValue: "Any" })}</option>
                  {TIME_HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {hourLabel(hour)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}
      </section>

      <section>
        <FilterTabButton
          open={openSections.has("reviews")}
          icon={Star}
          label={t("findHelpersPage.tabs.reviews")}
          onClick={() => toggleSection("reviews")}
        />
        {openSections.has("reviews") ? (
          <div className="mt-3 px-1 pb-1">
            <FilterRangeBar
              min={0}
              max={5}
              step={0.5}
              low={filters.ratingMin}
              high={filters.ratingMax}
              lowLabel={filters.ratingMin.toFixed(1)}
              highLabel={filters.ratingMax.toFixed(1)}
              onLow={(next) =>
                onChange({
                  ...filters,
                  ratingMin: next,
                  ratingMax: Math.max(filters.ratingMax, next),
                })
              }
              onHigh={(next) =>
                onChange({
                  ...filters,
                  ratingMax: next,
                  ratingMin: Math.min(filters.ratingMin, next),
                })
              }
            />
          </div>
        ) : null}
      </section>

      <section>
        <button
          type="button"
          aria-pressed={filters.topHelperOnly}
          onClick={() =>
            onChange({ ...filters, topHelperOnly: !filters.topHelperOnly })
          }
          className={cn(
            "flex h-11 w-full items-center justify-between gap-2.5 rounded-2xl px-3.5 text-left text-[13px] font-bold transition",
            filters.topHelperOnly
              ? "bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-900/20 dark:bg-zinc-800 dark:text-white dark:ring-white/25"
              : "bg-white/70 text-zinc-700 hover:bg-white hover:text-zinc-950 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-zinc-800",
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Award
              className={cn(
                "h-4 w-4 shrink-0",
                filters.topHelperOnly ? "text-zinc-900 dark:text-white" : "text-zinc-400",
              )}
              aria-hidden
            />
            <span className="truncate">
              {t("findHelpersPage.topHelper", { defaultValue: "Top helper" })}
            </span>
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
              filters.topHelperOnly
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                : "bg-zinc-100 text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300",
            )}
          >
            4.5+
          </span>
        </button>
      </section>

      <section>
        <FilterTabButton
          open={openSections.has("area")}
          icon={MapPin}
          label={t("findHelpersPage.tabs.area")}
          onClick={() => toggleSection("area")}
        />
        {openSections.has("area") ? (
          <div className="mt-3 px-1 pb-1">
            <FilterRangeBar
              min={1}
              max={AREA_FILTER_MAX}
              step={1}
              low={1}
              high={filters.maxKm}
              lowLabel="1 km"
              highLabel={`${filters.maxKm} km`}
              onHigh={(next) => onChange({ ...filters, maxKm: next })}
            />
            <button
              type="button"
              onClick={onShowOnMap}
              className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[13px] font-bold text-zinc-800 shadow-sm ring-1 ring-black/[0.04] hover:text-orange-600 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
            >
              <MapPin className="h-4 w-4 text-orange-500" aria-hidden />
              {t("findHelpersPage.showOnMap", { defaultValue: "Show on map" })}
            </button>
          </div>
        ) : null}
      </section>

      {showClear ? (
        <button
          type="button"
          onClick={onClear}
          className="h-10 rounded-2xl text-[13px] font-bold text-zinc-500 hover:bg-white hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          {t("findHelpersPage.clear")}
        </button>
      ) : null}
    </nav>
  );
}

function AreaMap({
  lat,
  lng,
  radiusKm,
  city,
}: {
  lat: number;
  lng: number;
  radiusKm: number | null;
  city?: string | null;
}) {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: mapsApiKey,
    id: GOOGLE_MAPS_SCRIPT_ID,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const place = city?.trim() || "";
  if (!mapsApiKey || !isLoaded) {
    return <div className="h-52 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800" />;
  }
  const showRadius = radiusKm != null && radiusKm > 0;
  return (
    <div className="relative overflow-hidden rounded-2xl">
      <GoogleMap
        mapContainerClassName="h-52 w-full"
        center={{ lat, lng }}
        zoom={12}
        options={GOOGLE_MAP_EMBED_OPTIONS}
        onLoad={(map) => {
          if (!showRadius) {
            map.setCenter({ lat, lng });
            map.setZoom(13);
            return;
          }
          const bounds = new google.maps.Circle({
            center: { lat, lng },
            radius: radiusKm * 1000,
          }).getBounds();
          if (bounds) map.fitBounds(bounds, 24);
        }}
      >
        <Marker position={{ lat, lng }} title={place || undefined} />
        {showRadius ? (
          <Circle
            center={{ lat, lng }}
            radius={radiusKm * 1000}
            options={{
              fillColor: "#f97316",
              fillOpacity: 0.18,
              strokeColor: "#ea580c",
              strokeOpacity: 0.95,
              strokeWeight: 2,
              clickable: false,
            }}
          />
        ) : null}
      </GoogleMap>
      {place || showRadius ? (
        <div className="pointer-events-none absolute top-2 start-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-bold text-zinc-800 shadow-sm">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" aria-hidden />
          <span className="truncate">
            {place}
            {place && showRadius ? " · " : ""}
            {showRadius ? `${Math.round(radiusKm)} km` : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function MediaCarousel({
  media,
}: {
  media: { key: string; kind: "image" | "video"; src: string }[];
}) {
  const { t } = useTranslation();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const syncArrows = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const rtl = getComputedStyle(el).direction === "rtl" && el.scrollLeft <= 0;
    if (max <= 4) {
      setCanLeft(false);
      setCanRight(false);
      return;
    }
    if (rtl) {
      setCanLeft(el.scrollLeft > -max + 4);
      setCanRight(el.scrollLeft < -4);
      return;
    }
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    syncArrows();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener("scroll", syncArrows, { passive: true });
    const observer = new ResizeObserver(syncArrows);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", syncArrows);
      observer.disconnect();
    };
  }, [media.length]);

  const scrollByCard = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    const card = el?.querySelector<HTMLElement>(":scope > *");
    if (!el || !card) return;
    const gap = 10;
    el.scrollBy({ left: direction * (card.offsetWidth + gap), behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {media.map((slide) => (
          <div
            key={slide.key}
            className="relative aspect-square w-[31%] min-w-[9.5rem] shrink-0 snap-start overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-800"
          >
            {slide.kind === "video" ? (
              <>
                <PosterVideo
                  src={slide.src}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                  preload="metadata"
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white shadow-md ring-1 ring-white/25 backdrop-blur-md">
                    <Play className="ms-0.5 h-5 w-5 fill-white" />
                  </span>
                </span>
              </>
            ) : (
              <img
                src={slide.src}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            )}
          </div>
        ))}
      </div>
      {canLeft ? (
        <button
          type="button"
          aria-label={t("findHelpersPage.mediaPrevious", { defaultValue: "Previous photos" })}
          onClick={() => scrollByCard(-1)}
          className="absolute left-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-zinc-800 shadow-md ring-1 ring-black/5 hover:bg-white"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2.4} aria-hidden />
        </button>
      ) : null}
      {canRight ? (
        <button
          type="button"
          aria-label={t("findHelpersPage.mediaNext", { defaultValue: "Next photos" })}
          onClick={() => scrollByCard(1)}
          className="absolute right-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-zinc-800 shadow-md ring-1 ring-black/5 hover:bg-white"
        >
          <ChevronRight className="h-5 w-5" strokeWidth={2.4} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function HelperDesktopProfileRow({
  helper: h,
  gallery,
  offerPreviews = [],
  viewerId,
  favoriteIds,
  favoriteBusyId,
  distanceFromViewerPin = false,
  onToggleFavorite,
  onOpenProfile,
  onRequireAccount,
}: {
  helper: HelperResult;
  gallery: PublicProfileGalleryRow[];
  offerPreviews?: HelperOfferPreview[];
  viewerId: string | undefined;
  favoriteIds: Set<string>;
  favoriteBusyId: string | null;
  distanceFromViewerPin?: boolean;
  onToggleFavorite: (userId: string, e: MouseEvent) => void;
  onOpenProfile: (userId: string) => void;
  onRequireAccount?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { user: currentUser, profile: currentProfile } = useAuth();
  const [chatOpening, setChatOpening] = useState(false);
  const [reviews, setReviews] = useState<ProfileReviewItem[] | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const categories = useMemo(() => {
    const ids = [...(h.categories ?? []), ...(h.freelancer_profiles?.live_categories ?? [])]
      .map((id) => String(id ?? "").trim())
      .filter(Boolean);
    const unique = [...new Set(ids)];
    const hasSub = unique.some((id) => otherHelpSubcategoryLabel(id));
    return unique
      .filter((id) => !(id === "other_help" && hasSub))
      .map((id) => ({
        id,
        label: otherHelpSubcategoryLabel(id)
          ? t(`otherHelpSubcategories.${id}`, { defaultValue: otherHelpSubcategoryLabel(id) })
          : t(`feed.categories.${id}`, { defaultValue: serviceCategoryLabel(id) }),
      }));
  }, [h.categories, h.freelancer_profiles?.live_categories, t]);

  const media = useMemo(() => {
    const slides: { key: string; kind: "image" | "video"; src: string }[] = [];
    for (const row of [...gallery].sort(
      (a, b) => a.sort_order - b.sort_order || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )) {
      const kind = row.media_type === "video" ? "video" : "image";
      slides.push({
        key: row.id,
        kind,
        src:
          kind === "video"
            ? publicProfileMediaPublicUrl(row.storage_path)
            : publicProfileMediaUrl(row.storage_path, {
                width: 480,
                quality: 75,
                resize: "cover",
              }),
      });
    }
    return slides;
  }, [gallery]);

  const hasReviews = (h.total_ratings ?? 0) > 0;

  useEffect(() => {
    if (!hasReviews || reviews) return;
    let cancelled = false;
    setReviewsLoading(true);
    void (async () => {
      const { data, error } = await supabase
        .from("job_reviews")
        .select(
          "id, rating, review_text, created_at, reviewer:profiles!reviewer_id(full_name, photo_url), job:job_requests!job_id(service_type)",
        )
        .eq("reviewee_id", h.id)
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (error) {
        setReviews([]);
      } else {
        setReviews(
          ((data ?? []) as ReviewRow[]).map((row) => {
            const person = Array.isArray(row.reviewer) ? row.reviewer[0] : row.reviewer;
            const job = Array.isArray(row.job) ? row.job[0] : row.job;
            const serviceType = job?.service_type?.trim() || "";
            const subLabel = serviceType ? otherHelpSubcategoryLabel(serviceType) : null;
            return {
              id: row.id,
              rating: row.rating,
              review_text: row.review_text,
              created_at: row.created_at,
              reviewer: {
                full_name: person?.full_name ?? null,
                photo_url: person?.photo_url ?? null,
              },
              categoryLabel: serviceType
                ? subLabel
                  ? t(`otherHelpSubcategories.${serviceType}`, { defaultValue: subLabel })
                  : t(`feed.categories.${serviceType}`, {
                    defaultValue: serviceCategoryLabel(serviceType),
                  })
                : null,
            };
          }),
        );
      }
      setReviewsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [h.id, hasReviews, reviews, t]);

  const distance =
    h.distanceKm == null
      ? null
      : h.distanceKm < 1
        ? `${Math.round(h.distanceKm * 1000)} m`
        : `${h.distanceKm.toFixed(1)} km`;
  const location = [
    cityLabel(h.city),
    distance
      ? distanceFromViewerPin
        ? t("findHelpersPage.distanceFromYou", { distance })
        : distance
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const rating =
    h.average_rating != null && h.average_rating > 0 ? h.average_rating.toFixed(1) : null;
  const rate =
    h.freelancer_profiles?.hourly_rate_min != null && h.freelancer_profiles.hourly_rate_max != null
      ? `₪${h.freelancer_profiles.hourly_rate_min}–${h.freelancer_profiles.hourly_rate_max}/hr`
      : h.freelancer_profiles?.hourly_rate_min != null
        ? `₪${h.freelancer_profiles.hourly_rate_min}/hr`
        : null;
  const live = isFreelancerInActive24hLiveWindow(h.freelancer_profiles);

  const openChat = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!currentUser?.id || !currentProfile) {
      onRequireAccount?.();
      return;
    }
    setChatOpening(true);
    try {
      await openCommunityContact({
        supabase,
        user: currentUser,
        myRole: currentProfile.role,
        targetUserId: h.id,
        targetRole: h.role,
        navigate,
        addToast,
      });
    } finally {
      setChatOpening(false);
    }
  };

  return (
    <article className="relative overflow-hidden rounded-[28px] bg-white shadow-[0_10px_32px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04] dark:bg-[#16181d] dark:shadow-[0_14px_38px_rgba(0,0,0,0.45)] dark:ring-white/15">
      {h.average_rating != null && h.average_rating >= 4.5 ? (
        <span className="absolute start-4 top-4 z-[1] inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-yellow-200 via-yellow-400 to-amber-400 px-3 text-[13px] font-black tracking-wide text-amber-950 shadow-md shadow-yellow-500/35 ring-1 ring-yellow-100">
          <Star className="h-3.5 w-3.5 fill-amber-700 text-amber-700" aria-hidden />
          {t("findHelpersPage.topHelper", { defaultValue: "Top helper" })}
        </span>
      ) : null}
      <div className="absolute end-4 top-4 z-[1] flex flex-col items-end gap-1.5">
        <button
          type="button"
          onClick={() => onOpenProfile(h.id)}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-zinc-100 px-3 text-[13px] font-bold text-zinc-800 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
        >
          {t("findHelpersPage.showProfile", { defaultValue: "Show profile" })}
          <ChevronRight className="h-4 w-4" strokeWidth={2.4} aria-hidden />
        </button>
        {rate ? (
          <span className="pe-1 text-[13px] font-bold text-zinc-700 dark:text-zinc-200">
            {rate}
          </span>
        ) : null}
      </div>
      <header className="flex flex-col items-center px-6 pb-5 pt-6 text-center">
        <div className="relative">
          {h.average_rating != null && h.average_rating > 0 ? (
            <div
              className="absolute top-1/2 -translate-y-1/2"
              style={{ right: "calc(100% + 0.75rem)" }}
            >
              <StarRating
                rating={h.average_rating}
                totalRatings={h.total_ratings ?? 0}
                size="sm"
                className="flex-col gap-0.5 rounded-2xl bg-gradient-to-b from-amber-50 to-yellow-100 px-2 py-1.5 shadow-sm ring-1 ring-amber-200/90 dark:from-amber-500/15 dark:to-yellow-500/10 dark:ring-amber-400/25"
                starClassName="h-3.5 w-3.5 text-amber-400"
                emptyStarClassName="h-3.5 w-3.5 text-amber-200 dark:text-amber-500/30"
                numberClassName="text-sm font-black tabular-nums text-amber-950 dark:text-amber-100"
                countClassName="text-[11px] font-bold text-amber-700/80 dark:text-amber-200/80"
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => onOpenProfile(h.id)}
            className="h-[5.25rem] w-[5.25rem] shrink-0 overflow-hidden rounded-full bg-orange-100 ring-2 ring-orange-200 ring-offset-2 ring-offset-white dark:bg-zinc-800 dark:ring-orange-500/40 dark:ring-offset-[#16181d]"
          >
            {h.photo_url?.trim() ? (
              <img src={h.photo_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-xl font-black text-orange-700">
                {initials(h.full_name)}
              </span>
            )}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onOpenProfile(h.id)}
            className="text-[1.35rem] font-black tracking-tight text-zinc-950 hover:underline dark:text-white"
          >
            {h.full_name || t("findHelpersPage.helperFallback")}
          </button>
          {h.is_verified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-500/15 dark:text-sky-200">
              <BadgeCheck className="h-3.5 w-3.5" fill="#0ea5e9" color="#ffffff" aria-hidden />
              {t("feed.global.verified")}
            </span>
          ) : null}
          {live ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              {t("categoryBrowse.online", { defaultValue: "Available now" })}
            </span>
          ) : null}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-semibold text-zinc-500 dark:text-zinc-300">
          {location ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-orange-500" aria-hidden />
              {location}
            </span>
          ) : null}
          {!rating ? <span>{t("findHelpersPage.newHelper")}</span> : null}
        </div>
        {categories.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
            {categories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                {cat.label}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {viewerId ? (
            <button
              type="button"
              aria-label={favoriteIds.has(h.id) ? "Remove from favorites" : "Save to favorites"}
              disabled={favoriteBusyId === h.id}
              onClick={(e) => void onToggleFavorite(h.id, e)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-white"
            >
              {favoriteBusyId === h.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Heart className={cn("h-4 w-4", favoriteIds.has(h.id) && "fill-red-500 text-red-500")} />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={(e) => void openChat(e)}
            disabled={chatOpening}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500 px-4 text-sm font-bold text-white shadow-md shadow-orange-500/25"
          >
            {chatOpening ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4 fill-white" />}
            {t("findHelpersPage.message")}
          </button>
          {!currentUser ? (
            <button
              type="button"
              onClick={() => onRequireAccount?.()}
              className="inline-flex h-11 items-center rounded-full border border-orange-400 px-4 text-sm font-bold text-orange-600 dark:text-orange-300"
            >
              {t("categoryBrowse.hire")}
            </button>
          ) : null}
        </div>
        {h.freelancer_profiles?.bio?.trim() ? (
          <p className="mt-4 max-w-xl whitespace-pre-wrap text-center text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-200">
            {h.freelancer_profiles.bio.trim()}
          </p>
        ) : null}
      </header>

      {availabilityIsPublic(h.availability) ? (
        <section className="border-t border-zinc-100 px-6 py-5 dark:border-zinc-800">
          <SectionTitle label={t("findHelpersPage.tabs.availability")} />
          <div className="mx-auto w-full max-w-md text-start">
            <AvailabilityCard value={h.availability} />
          </div>
        </section>
      ) : null}

      {media.length > 0 ? (
        <section className="px-6 py-5">
          <MediaCarousel media={media.slice(0, 8)} />
        </section>
      ) : null}

      {offerPreviews.length > 0 ? (
        <section
          className={cn(
            "px-6 py-5",
            media.length === 0 && "border-t border-zinc-100 dark:border-zinc-800",
          )}
        >
          <SectionTitle label={t("findHelpersPage.tabs.offers")} />
          <div className="flex flex-col gap-2">
            {offerPreviews.slice(0, 2).map((offer) => {
              const custom = offer.customCategory?.trim() || "";
              const customSub = custom ? otherHelpSubcategoryLabel(custom) : null;
              const categoryId = offer.categoryId?.trim() || "";
              const categorySub = categoryId ? otherHelpSubcategoryLabel(categoryId) : null;
              const category = customSub
                ? t(`otherHelpSubcategories.${custom}`, { defaultValue: customSub })
                : categorySub
                  ? t(`otherHelpSubcategories.${categoryId}`, { defaultValue: categorySub })
                  : categoryId
                    ? t(`feed.categories.${categoryId}`, { defaultValue: serviceCategoryLabel(categoryId) })
                    : postServiceCategoryLabel(categoryId || null, custom || null);
              return (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => navigate(isolatedOfferPostPath(offer.id))}
                  className="flex w-full items-start gap-3 rounded-2xl bg-zinc-50 p-3 text-start dark:bg-zinc-800"
                >
                  <span className="relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-white dark:bg-zinc-900">
                    <img
                      src={offer.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className={cn("h-full w-full", offer.photo ? "object-cover" : "object-contain p-1")}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-bold text-zinc-900 dark:text-white">
                      {category}
                    </span>
                    {offer.caption ? (
                      <span className="mt-0.5 line-clamp-3 text-[12px] font-normal leading-snug text-zinc-600 dark:text-zinc-300">
                        {offer.caption}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {hasReviews && (reviewsLoading || !reviews || reviews.length > 0) ? (
        <section
          className={cn(
            "px-6 py-5",
            (media.length === 0 || offerPreviews.length > 0) &&
            "border-t border-zinc-100 dark:border-zinc-800",
          )}
        >
          {reviewsLoading || !reviews ? (
            <div className="flex min-h-[7rem] items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
            </div>
          ) : reviews.length > 0 ? (
            <ProfileReviewCarousel reviews={reviews} fill compact />
          ) : null}
        </section>
      ) : null}

      {h.location_lat != null && h.location_lng != null ? (
        <section
          className={cn(
            "px-6 py-4",
            (media.length === 0 ||
              offerPreviews.length > 0 ||
              (hasReviews && (reviewsLoading || !reviews || reviews.length > 0))) &&
            "border-t border-zinc-100 dark:border-zinc-800",
          )}
        >
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            className="mx-auto flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {moreOpen ? t("common.showLess") : t("common.more")}
            <ChevronDown className={cn("h-4 w-4 transition", moreOpen && "rotate-180")} aria-hidden />
          </button>
          {moreOpen ? (
            <div className="mt-4">
              <SectionTitle label={t("findHelpersPage.tabs.area")} />
              <AreaMap
                lat={h.location_lat}
                lng={h.location_lng}
                radiusKm={h.service_radius}
                city={h.city}
              />
            </div>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}
