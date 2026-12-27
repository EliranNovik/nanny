import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type KeyboardEventHandler,
  type MutableRefObject,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { useJsApiLoader } from "@react-google-maps/api";
import {
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_SCRIPT_ID,
} from "@/lib/googleMapsLoader";
import {
  cityPlaceFromGeocoderResult,
  geocodeCoordsToCityPlace,
  type CityPlaceSelection,
} from "@/lib/cityPlace";
import { getCurrentLocation } from "@/lib/location";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Check, Clock, Loader2, MapPin, Navigation } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRecentJobAddresses } from "@/hooks/data/useRecentJobAddresses";
import { usePortaledMenuScroll } from "@/lib/portaledMenuScroll";

export type { CityPlaceSelection };

type CityPrediction = {
  placeId: string;
  label: string;
  secondary?: string;
  lat?: number | null;
  lng?: number | null;
  source?: "search" | "recent";
};

export interface CreateJobCityAutocompleteProps {
  confirmedCity: string;
  isConfirmed: boolean;
  onPickCity: (selection: CityPlaceSelection) => void;
  onInvalidateSelection: () => void;
  onInputChange?: (value: string) => void;
  /** Parent-driven GPS (e.g. OpenStreetMap). Omit to use built-in Google geocoder. */
  onGpsClick?: () => void;
  /** Required when `onGpsClick` is provided. Ignored when using built-in GPS. */
  gpsLoading?: boolean;
  inputClassName?: string;
  /** Compact styling for onboarding and other dense forms. */
  size?: "default" | "compact";
  /** When set, copy and validation tone match optional flows (e.g. post availability). */
  variant?: "required" | "optional";
  inputRef?: Ref<HTMLInputElement>;
  enterKeyHint?: HTMLAttributes<HTMLInputElement>["enterKeyHint"];
  onInputKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  autoFocus?: boolean;
  /** Floating label inside the field (used on registration). */
  label?: string;
}

function regionLabel(secondary?: string | null): string | null {
  if (!secondary) return null;
  const cleaned = secondary
    .replace(/,\s*Israel$/i, "")
    .replace(/^Israel$/i, "")
    .trim();
  return cleaned || null;
}

function highlightQuery(text: string, query: string) {
  const needle = query.trim();
  if (!needle) return text;
  const index = text.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase());
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-[3px] bg-orange-50 px-0.5 font-semibold text-zinc-950 ring-0 dark:bg-orange-500/15 dark:text-white">
        {text.slice(index, index + needle.length)}
      </mark>
      {text.slice(index + needle.length)}
    </>
  );
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === "function") {
    ref(value);
    return;
  }
  (ref as MutableRefObject<T | null>).current = value;
}

export function CreateJobCityAutocomplete({
  confirmedCity,
  isConfirmed,
  onPickCity,
  onInvalidateSelection,
  onInputChange,
  onGpsClick,
  gpsLoading: externalGpsLoading = false,
  inputClassName,
  size = "default",
  variant = "required",
  inputRef,
  enterKeyHint,
  onInputKeyDown,
  autoFocus,
  label,
}: CreateJobCityAutocompleteProps) {
  const isOptional = variant === "optional";
  const isCompact = size === "compact";
  const floating = Boolean(label);
  const generatedId = useId();
  const inputId = "city";
  const listId = `${generatedId}-city-suggestions`;
  const [inputValue, setInputValue] = useState(() => confirmedCity.trim());
  const [predictions, setPredictions] = useState<CityPrediction[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [internalGpsLoading, setInternalGpsLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const gpsLoading = onGpsClick ? externalGpsLoading : internalGpsLoading;
  const suppressInvalidateRef = useRef(false);
  const pickingRef = useRef(false);
  const requestIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serviceRef = useRef<google.maps.places.AutocompleteService | null>(
    null,
  );
  const inputElRef = useRef<HTMLInputElement | null>(null);
  const fieldRowRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef<HTMLUListElement | null>(null);
  const [searching, setSearching] = useState(false);
  const { data: recentAddresses = [] } = useRecentJobAddresses(true);
  const [menuBox, setMenuBox] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    id: GOOGLE_MAPS_SCRIPT_ID,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const setInputNode = useCallback(
    (node: HTMLInputElement | null) => {
      inputElRef.current = node;
      assignRef(inputRef, node);
    },
    [inputRef],
  );

  useEffect(() => {
    if (!isLoaded || typeof google === "undefined" || !google.maps?.places) {
      return;
    }
    serviceRef.current = new google.maps.places.AutocompleteService();
  }, [isLoaded]);

  useEffect(() => {
    if (confirmedCity.trim()) {
      setInputValue(confirmedCity);
      setPredictions([]);
      setOpen(false);
    }
  }, [confirmedCity]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const applySelection = useCallback(
    (selection: CityPlaceSelection) => {
      suppressInvalidateRef.current = true;
      setInputValue(selection.label);
      onPickCity(selection);
      setPredictions([]);
      setOpen(false);
      queueMicrotask(() => {
        suppressInvalidateRef.current = false;
      });
    },
    [onPickCity],
  );

  const fetchPredictions = useCallback(
    (query: string) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const trimmed = query.trim();
      if (!isLoaded || trimmed.length < 2) {
        requestIdRef.current += 1;
        setSearching(false);
        setPredictions([]);
        setOpen(recentAddresses.length > 0 && trimmed.length === 0);
        return;
      }

      setSearching(true);
      setOpen(true);
      debounceRef.current = setTimeout(() => {
        const requestId = ++requestIdRef.current;
        serviceRef.current?.getPlacePredictions(
          {
            input: trimmed,
            types: ["(cities)"],
            componentRestrictions: { country: "il" },
          },
          (results, status) => {
            if (requestId !== requestIdRef.current) return;
            setSearching(false);
            if (
              status !== google.maps.places.PlacesServiceStatus.OK ||
              !results?.length
            ) {
              setPredictions([]);
              setOpen(true);
              return;
            }
            setPredictions(
              results.map((result) => ({
                placeId: result.place_id,
                label:
                  result.structured_formatting?.main_text || result.description,
                secondary:
                  result.structured_formatting?.secondary_text || undefined,
              })),
            );
            setHighlight(0);
            setOpen(true);
          },
        );
      }, 140);
    },
    [isLoaded, recentAddresses.length],
  );

  const handleInputChange = (value: string) => {
    setInputValue(value);
    onInputChange?.(value);
    if (suppressInvalidateRef.current) return;
    onInvalidateSelection();
    fetchPredictions(value);
  };

  const pickPrediction = useCallback(
    (prediction: CityPrediction) => {
      if (pickingRef.current) return;
      pickingRef.current = true;
      if (
        prediction.source === "recent" &&
        typeof prediction.lat === "number" &&
        typeof prediction.lng === "number"
      ) {
        applySelection({
          label: prediction.label,
          placeId: prediction.placeId,
          lat: prediction.lat,
          lng: prediction.lng,
        });
        pickingRef.current = false;
        return;
      }
      setResolving(true);
      const finish = (selection: CityPlaceSelection) => {
        applySelection(selection);
        setResolving(false);
        pickingRef.current = false;
      };
      const fallback: CityPlaceSelection = {
        label: prediction.label,
        placeId: prediction.placeId,
        lat: null,
        lng: null,
      };

      if (typeof google === "undefined" || !google.maps?.Geocoder) {
        finish(fallback);
        return;
      }

      const geocoder = new google.maps.Geocoder();
      geocoder.geocode({ placeId: prediction.placeId }, (results, status) => {
        if (status === "OK" && results?.[0]) {
          const selection = cityPlaceFromGeocoderResult(results[0]);
          finish(
            selection ?? {
              ...fallback,
              lat: results[0].geometry?.location?.lat() ?? null,
              lng: results[0].geometry?.location?.lng() ?? null,
            },
          );
          return;
        }
        finish(fallback);
      });
    },
    [applySelection],
  );

  const recentPredictions = useMemo(() => {
    const q = inputValue.trim().toLowerCase();
    return recentAddresses
      .filter((item) => !q || item.address.toLowerCase().includes(q))
      .map((item): CityPrediction => ({
        placeId: `recent:${item.address.toLowerCase()}`,
        label: item.address,
        secondary: "From a previous job",
        lat: item.lat,
        lng: item.lng,
        source: "recent",
      }));
  }, [recentAddresses, inputValue]);

  const searchPredictions = useMemo(() => {
    const recentKeys = new Set(
      recentPredictions.map((item) => item.label.toLowerCase().replace(/\s+/g, " ")),
    );
    return predictions.filter(
      (item) => !recentKeys.has(item.label.toLowerCase().replace(/\s+/g, " ")),
    );
  }, [predictions, recentPredictions]);

  const visiblePredictions = useMemo(
    () => [...recentPredictions, ...searchPredictions],
    [recentPredictions, searchPredictions],
  );

  usePortaledMenuScroll(listScrollRef, Boolean(open && menuBox));

  useEffect(() => {
    if (recentPredictions.length === 0) return;
    if (document.activeElement === inputElRef.current) {
      setOpen(true);
    }
  }, [recentPredictions.length]);

  const handleGpsClick = useCallback(async () => {
    if (onGpsClick) {
      onGpsClick();
      return;
    }
    setInternalGpsLoading(true);
    try {
      const { lat, lng } = await getCurrentLocation();
      const selection = await geocodeCoordsToCityPlace(lat, lng);
      if (!selection) {
        return;
      }
      applySelection(selection);
    } finally {
      setInternalGpsLoading(false);
    }
  }, [onGpsClick, applySelection]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (open && visiblePredictions.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlight((index) => (index + 1) % visiblePredictions.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlight(
          (index) =>
            (index - 1 + visiblePredictions.length) % visiblePredictions.length,
        );
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        pickPrediction(visiblePredictions[highlight] ?? visiblePredictions[0]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
    }
    onInputKeyDown?.(event);
  };

  useEffect(() => {
    if (!open) {
      setMenuBox(null);
      return;
    }

    const updateBox = () => {
      const el = fieldRowRef.current ?? inputElRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setMenuBox({
        top: rect.bottom + 8,
        left: rect.left,
        width: rect.width,
      });
    };

    updateBox();
    window.addEventListener("resize", updateBox);
    window.addEventListener("scroll", updateBox, true);
    return () => {
      window.removeEventListener("resize", updateBox);
      window.removeEventListener("scroll", updateBox, true);
    };
  }, [open, visiblePredictions.length, searching, inputValue]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (inputElRef.current?.contains(target)) return;
      if (listRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const fieldHeightClass = floating ? "h-14" : isCompact ? "h-10" : "h-14";
  const textSizeClass = floating || isCompact ? "text-base" : "text-lg";
  const gpsButtonClass = floating || !isCompact ? "h-14 w-14" : "h-10 w-10";
  const helperText =
    floating || isOptional
      ? isOptional
        ? isConfirmed
          ? "City from the list or GPS is saved. Edit the field to change it."
          : "Optional — pick a city from suggestions or use GPS. You can skip this."
        : null
      : isConfirmed
        ? "City selected. Change the text only if you want to pick a different city."
        : "Pick a city from the list.";

  const inputClass = cn(
    fieldHeightClass,
    "min-w-0 w-full border-slate-200/90 bg-white shadow-sm ring-offset-background transition-shadow focus-visible:ring-2 focus-visible:ring-primary/35 dark:border-white/[0.12] dark:bg-white/[0.04]",
    textSizeClass,
    floating &&
      "rounded-xl border-2 pt-5 shadow-none placeholder:text-transparent focus-visible:ring-offset-0",
    inputClassName,
  );

  const suggestionMenu =
    open && menuBox && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            style={{
              position: "fixed",
              top: menuBox.top,
              left: menuBox.left,
              width: menuBox.width,
            }}
            data-location-picker-menu=""
            className="z-[10050] overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.45),0_8px_20px_-12px_rgba(15,23,42,0.18)] ring-1 ring-black/[0.04] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95 dark:ring-white/[0.06]"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 dark:border-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                {recentPredictions.length > 0 && searchPredictions.length === 0 && !inputValue.trim()
                  ? "Previous"
                  : "Cities"}
              </p>
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
              ) : (
                <p className="text-[11px] font-medium text-zinc-400">
                  {visiblePredictions.length
                    ? `${visiblePredictions.length} match${visiblePredictions.length === 1 ? "" : "es"}`
                    : "No matches"}
                </p>
              )}
            </div>
            <ul
              ref={listScrollRef}
              data-scroll-lock-scrollable
              className="max-h-64 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
            >
              {visiblePredictions.length === 0 && !searching ? (
                <li className="px-3 py-8 text-center">
                  <MapPin className="mx-auto mb-2 h-5 w-5 text-zinc-300" />
                  <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                    No cities found
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    Try a different spelling, then pick from the list.
                  </p>
                </li>
              ) : (
                visiblePredictions.map((prediction, index) => {
                  const active = index === highlight;
                  const isRecent = prediction.source === "recent";
                  const showSearchHeader =
                    !isRecent &&
                    index === recentPredictions.length &&
                    recentPredictions.length > 0;
                  const region = regionLabel(prediction.secondary);
                  const Icon = isRecent ? Clock : MapPin;
                  return (
                    <li key={prediction.placeId} role="option" aria-selected={active}>
                      {showSearchHeader ? (
                        <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                          Cities
                        </p>
                      ) : index === 0 && recentPredictions.length > 0 && searchPredictions.length > 0 ? (
                        <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                          Previous
                        </p>
                      ) : null}
                      <button
                        type="button"
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors",
                          active
                            ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                            : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-white/5",
                        )}
                        onMouseEnter={() => setHighlight(index)}
                        onPointerDown={(event) => {
                          if (event.pointerType !== "mouse") return;
                          event.preventDefault();
                          event.stopPropagation();
                          pickPrediction(prediction);
                        }}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          pickPrediction(prediction);
                        }}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                            active
                              ? "bg-white/15 text-white dark:bg-zinc-950/10 dark:text-zinc-950"
                              : "bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-300",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block truncate text-sm",
                              active ? "font-semibold" : "font-medium",
                            )}
                          >
                            {active
                              ? prediction.label
                              : highlightQuery(prediction.label, inputValue)}
                          </span>
                          {region ? (
                            <span
                              className={cn(
                                "mt-0.5 block truncate text-[11px] leading-none",
                                active
                                  ? "text-white/70 dark:text-zinc-600"
                                  : "text-zinc-400",
                              )}
                            >
                              {region}
                            </span>
                          ) : null}
                        </span>
                        {active ? (
                          <Check className="h-4 w-4 shrink-0 opacity-90" strokeWidth={2.5} />
                        ) : null}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="hidden border-t border-zinc-100 px-3 py-1.5 text-[11px] text-zinc-400 sm:flex sm:justify-between dark:border-white/10">
              <span>↑↓ to move</span>
              <span>Enter to select</span>
            </div>
          </div>,
          document.body,
        )
      : null;

  if (loadError) {
    return (
      <div className="space-y-2">
        <div className="flex gap-2">
          <Input
            readOnly
            value={confirmedCity}
            placeholder={label || "City search unavailable"}
            className={cn(
              fieldHeightClass,
              "flex-1 border-slate-200/90 bg-white opacity-80 dark:border-white/[0.12] dark:bg-white/[0.04]",
              textSizeClass,
              inputClassName,
            )}
          />
        </div>
        <p className="text-sm text-destructive">
          Google Maps could not load. Add{" "}
          <code className="rounded bg-muted px-1">VITE_GOOGLE_MAPS_API_KEY</code>{" "}
          to choose a city from suggestions.
        </p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="space-y-2">
        <Input
          readOnly
          value={confirmedCity}
          placeholder="Loading city search…"
          className={cn(
            fieldHeightClass,
            "border-slate-200/90 bg-white dark:border-white/[0.12] dark:bg-white/[0.04]",
            textSizeClass,
            inputClassName,
          )}
        />
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading city search…
        </p>
      </div>
    );
  }

  return (
    <div className="create-job-city-field space-y-2">
      <div ref={fieldRowRef} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            id={inputId}
            ref={setInputNode}
            placeholder={floating ? " " : "Start typing, then pick a city from the list"}
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => {
              if (recentPredictions.length > 0) setOpen(true);
              if (!isConfirmed && inputValue.trim().length >= 2) {
                fetchPredictions(inputValue);
              }
            }}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            autoFocus={autoFocus}
            enterKeyHint={enterKeyHint}
            inputMode="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            disabled={resolving}
            className={cn(inputClass, floating && "peer")}
            aria-invalid={
              isOptional ? false : !isConfirmed && inputValue.length > 0
            }
          />
          {floating ? (
            <label
              htmlFor={inputId}
              className={cn(
                "pointer-events-none absolute start-3 z-10 origin-start bg-background px-1 text-muted-foreground transition-all duration-200",
                inputValue
                  ? "top-0 -translate-y-1/2 text-[11px] font-semibold"
                  : "top-1/2 -translate-y-1/2 text-base",
                "peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-primary",
                "peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:-translate-y-1/2 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-semibold",
              )}
            >
              {label}
            </label>
          ) : null}
          {resolving ? (
            <Loader2 className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleGpsClick}
          disabled={gpsLoading}
          className={cn(
            "shrink-0 rounded-xl border-2 border-zinc-200/90 bg-white shadow-none hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04]",
            gpsButtonClass,
          )}
          title="Use my current location (sets city from GPS)"
        >
          {gpsLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Navigation className="h-5 w-5" />
          )}
        </Button>
      </div>
      {suggestionMenu}
      {helperText ? (
        <p
          className={cn(
            "text-slate-500 dark:text-slate-400",
            isCompact ? "text-xs" : "text-sm",
          )}
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
