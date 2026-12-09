import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import {
  GOOGLE_MAP_EMBED_OPTIONS,
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_SCRIPT_ID,
  ISRAEL_LAT_LNG_BOUNDS,
  isLatLngInIsrael,
} from "@/lib/googleMapsLoader";
import {
  createAddressAutocompleteSessionToken,
  fetchAddressSuggestions,
  resolveAddressSuggestion,
  type AddressSuggestion,
} from "@/lib/placesAddressAutocomplete";
import { useRecentJobAddresses } from "@/hooks/data/useRecentJobAddresses";
import { usePortaledMenuScroll } from "@/lib/portaledMenuScroll";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Check, Clock, Loader2, MapPin } from "lucide-react";
import { listingCityPart } from "@/lib/localizedListingCopy";

const mapContainerStyle = {
  width: "100%",
  height: "300px",
};

const defaultCenter = {
  lat: 32.0853,
  lng: 34.7818,
};

interface LocationValue {
  address: string;
  lat?: number;
  lng?: number;
}

interface LocationPickerProps {
  label: string;
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  placeholder?: string;
  /** When true, only autocomplete / map picks update the saved value (not free typing). */
  requireSelection?: boolean;
  /** Restrict suggestions to cities (skip POIs like parking lots). */
  citiesOnly?: boolean;
  /** Hide the map pin toggle (parent can show a shared map). */
  hideMap?: boolean;
  labelClassName?: string;
  inputClassName?: string;
}

export function LocationPicker({
  label,
  value,
  onChange,
  placeholder,
  requireSelection = false,
  citiesOnly = false,
  hideMap = false,
  labelClassName,
  inputClassName,
}: LocationPickerProps) {
  const [showMap, setShowMap] = useState(false);
  const [draftAddress, setDraftAddress] = useState(value.address);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [resolvingSelection, setResolvingSelection] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listScrollRef = useRef<HTMLUListElement>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(
    null,
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressInvalidateRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const requestIdRef = useRef(0);

  onChangeRef.current = onChange;

  const { data: recentAddresses = [] } = useRecentJobAddresses(citiesOnly);

  useEffect(() => {
    setDraftAddress(value.address);
  }, [value.address]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    id: GOOGLE_MAPS_SCRIPT_ID,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    void (async () => {
      const token = await createAddressAutocompleteSessionToken();
      if (!cancelled) sessionTokenRef.current = token;
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest("[data-location-picker-menu]")) {
        return;
      }
      setSuggestionsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const updateDropdownPosition = useCallback(() => {
    const input = inputRef.current;
    if (!input) {
      setDropdownStyle(null);
      return;
    }
    const rect = input.getBoundingClientRect();
    setDropdownStyle({
      position: "fixed",
      top: rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      zIndex: 10060,
    });
  }, []);

  const queryText = (requireSelection ? draftAddress : value.address).trim();

  const recentSuggestions = useMemo(() => {
    const q = queryText.toLowerCase();
    return recentAddresses
      .filter((item) => !q || item.address.toLowerCase().includes(q))
      .map((item): AddressSuggestion => {
        const main = item.address.split(",")[0]?.trim() || item.address;
        const rest = item.address
          .split(",")
          .slice(1)
          .join(",")
          .replace(/,\s*Israel$/i, "")
          .trim();
        return {
          id: `recent:${item.address.toLowerCase()}`,
          label: item.address,
          mainText: main,
          secondaryText: rest || "From a previous job",
          lat: item.lat,
          lng: item.lng,
          source: "recent",
        };
      });
  }, [recentAddresses, queryText]);

  const searchSuggestions = useMemo(() => {
    const recentKeys = new Set(
      recentSuggestions.map((item) =>
        item.label.toLowerCase().replace(/\s+/g, " "),
      ),
    );
    return suggestions.filter((item) => {
      const key = item.label.toLowerCase().replace(/\s+/g, " ");
      return !recentKeys.has(key);
    });
  }, [suggestions, recentSuggestions]);

  const combinedSuggestions = useMemo(
    () => [...recentSuggestions, ...searchSuggestions],
    [recentSuggestions, searchSuggestions],
  );

  const showSuggestions =
    suggestionsOpen &&
    (loadingSuggestions || combinedSuggestions.length > 0);

  usePortaledMenuScroll(
    listScrollRef,
    Boolean(showSuggestions && dropdownStyle),
  );

  useEffect(() => {
    if (recentSuggestions.length === 0) return;
    if (document.activeElement === inputRef.current) {
      setSuggestionsOpen(true);
    }
  }, [recentSuggestions.length]);

  useEffect(() => {
    if (!showSuggestions) {
      setDropdownStyle(null);
      return;
    }
    updateDropdownPosition();
    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);
    return () => {
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [showSuggestions, combinedSuggestions, loadingSuggestions, updateDropdownPosition]);

  const center =
    value.lat && value.lng ? { lat: value.lat, lng: value.lng } : defaultCenter;

  const applyResolvedAddress = useCallback(
    (resolved: { address: string; lat: number; lng: number }) => {
      const address = citiesOnly
        ? listingCityPart(resolved.address) || resolved.address
        : resolved.address;
      suppressInvalidateRef.current = true;
      setDraftAddress(address);
      onChangeRef.current({ ...resolved, address });
      setSuggestions([]);
      setSuggestionsOpen(false);
      queueMicrotask(() => {
        suppressInvalidateRef.current = false;
      });
    },
    [citiesOnly],
  );

  const handleMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const lat = e.latLng.lat();
      const lng = e.latLng.lng();

      const geocoder = new google.maps.Geocoder();
      if (!isLatLngInIsrael(lat, lng)) return;
      geocoder.geocode(
        { location: { lat, lng }, componentRestrictions: { country: "IL" } },
        (results, status) => {
          if (status === "OK" && results?.[0]) {
            applyResolvedAddress({
              address: results[0].formatted_address,
              lat,
              lng,
            });
            return;
          }
          applyResolvedAddress({
            address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
            lat,
            lng,
          });
        },
      );
    },
    [applyResolvedAddress],
  );

  const queueSuggestionFetch = useCallback((query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      const requestId = ++requestIdRef.current;
      setLoadingSuggestions(true);
      void (async () => {
        try {
          const nextSuggestions = await fetchAddressSuggestions(
            trimmed,
            sessionTokenRef.current,
            { citiesOnly },
          );
          if (requestId !== requestIdRef.current) return;
          setSuggestions(nextSuggestions);
          setHighlight(0);
          setSuggestionsOpen(true);
        } finally {
          if (requestId === requestIdRef.current) {
            setLoadingSuggestions(false);
          }
        }
      })();
    }, 220);
  }, [citiesOnly]);

  const handleAddressChange = (address: string) => {
    setDraftAddress(address);
    setSuggestionsOpen(true);
    if (suppressInvalidateRef.current) return;
    if (!requireSelection) {
      onChangeRef.current({ address, lat: value.lat, lng: value.lng });
      queueSuggestionFetch(address);
      return;
    }
    if (value.lat != null && value.lng != null) {
      onChangeRef.current({ address: "", lat: undefined, lng: undefined });
    }
    queueSuggestionFetch(address);
  };

  const handleSelectSuggestion = (suggestion: AddressSuggestion) => {
    const label =
      suggestion.mainText?.trim() ||
      suggestion.label.split(",")[0]?.trim() ||
      suggestion.label;
    suppressInvalidateRef.current = true;
    setDraftAddress(label);
    setSuggestionsOpen(false);
    setResolvingSelection(true);
    void (async () => {
      try {
        const resolved = await resolveAddressSuggestion(suggestion);
        if (resolved) {
          applyResolvedAddress(resolved);
        } else {
          onChangeRef.current({ address: label, lat: undefined, lng: undefined });
        }
        sessionTokenRef.current = await createAddressAutocompleteSessionToken();
      } finally {
        setResolvingSelection(false);
        queueMicrotask(() => {
          suppressInvalidateRef.current = false;
        });
      }
    })();
  };

  const inputValue = requireSelection ? draftAddress : value.address;
  const hasSelection = value.lat != null && value.lng != null && Boolean(value.address);

  const suggestionsMenu =
    showSuggestions && dropdownStyle
      ? createPortal(
          <div
            role="listbox"
            data-location-picker-menu
            style={dropdownStyle}
            className="pointer-events-auto overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.45),0_8px_20px_-12px_rgba(15,23,42,0.18)] ring-1 ring-black/[0.04] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95 dark:ring-white/[0.06]"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 dark:border-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                {recentSuggestions.length > 0 && searchSuggestions.length === 0 && !queryText
                  ? "Previous"
                  : citiesOnly
                    ? "Cities"
                    : "Places in Israel"}
              </p>
              {loadingSuggestions ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
              ) : (
                <p className="text-[11px] font-medium text-zinc-400">
                  {combinedSuggestions.length
                    ? `${combinedSuggestions.length} match${combinedSuggestions.length === 1 ? "" : "es"}`
                    : "No matches"}
                </p>
              )}
            </div>
            <ul
              ref={listScrollRef}
              data-scroll-lock-scrollable
              className="max-h-64 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
            >
              {recentSuggestions.length > 0 && searchSuggestions.length > 0 ? (
                <li className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Previous
                </li>
              ) : null}
              {combinedSuggestions.map((suggestion, index) => {
                const active = index === highlight;
                const isRecent = suggestion.source === "recent";
                const showSearchHeader =
                  isRecent === false &&
                  index === recentSuggestions.length &&
                  recentSuggestions.length > 0;
                const main =
                  suggestion.mainText?.trim() ||
                  suggestion.label.split(",")[0]?.trim() ||
                  suggestion.label;
                const secondary =
                  suggestion.secondaryText?.replace(/,\s*Israel$/i, "").trim() ||
                  suggestion.label
                    .split(",")
                    .slice(1)
                    .join(",")
                    .replace(/,\s*Israel$/i, "")
                    .trim();
                const Icon = isRecent ? Clock : MapPin;
                return (
                  <li key={suggestion.id} role="option" aria-selected={active}>
                    {showSearchHeader ? (
                      <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        {citiesOnly ? "Cities" : "Places in Israel"}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      disabled={resolvingSelection}
                      onMouseEnter={() => setHighlight(index)}
                      onPointerDown={(event) => {
                        if (event.pointerType !== "mouse") return;
                        event.preventDefault();
                        event.stopPropagation();
                        handleSelectSuggestion(suggestion);
                      }}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleSelectSuggestion(suggestion);
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors",
                        active
                          ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                          : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-white/5",
                      )}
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
                        <span className="block truncate text-sm font-medium">{main}</span>
                        {secondary ? (
                          <span
                            className={cn(
                              "mt-0.5 block truncate text-[11px] leading-none",
                              active
                                ? "text-white/70 dark:text-zinc-600"
                                : "text-zinc-400",
                            )}
                          >
                            {secondary}
                          </span>
                        ) : null}
                      </span>
                      {active ? (
                        <Check className="h-4 w-4 shrink-0 opacity-90" strokeWidth={2.5} />
                      ) : null}
                    </button>
                  </li>
                );
              })}
              {loadingSuggestions && searchSuggestions.length === 0 && queryText ? (
                <li className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Searching places…
                </li>
              ) : null}
            </ul>
          </div>,
          document.body,
        )
      : null;

  if (loadError) {
    return (
      <div className="space-y-3">
        <label className={cn("text-sm font-medium", labelClassName)}>{label}</label>
        <Input
          placeholder={placeholder || "Enter address"}
          value={inputValue}
          onChange={(e) => handleAddressChange(e.target.value)}
          className={cn("flex-1", inputClassName)}
        />
        <p className="text-xs text-destructive">Error loading Google Maps</p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="space-y-3">
        <label className={cn("text-sm font-medium", labelClassName)}>{label}</label>
        <Input
          placeholder={placeholder || "Enter address"}
          value={inputValue}
          readOnly
          className={cn("flex-1", inputClassName)}
        />
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading map…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <label className={cn("text-sm font-medium", labelClassName)}>{label}</label>

      <div ref={containerRef} className="relative flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            ref={inputRef}
            placeholder={placeholder || "Enter address or click on map"}
            value={inputValue}
            onChange={(e) => handleAddressChange(e.target.value)}
            onFocus={() => {
              updateDropdownPosition();
              if (combinedSuggestions.length > 0) setSuggestionsOpen(true);
            }}
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={showSuggestions}
            className={cn("w-full", inputClassName)}
          />
        </div>
        {hideMap ? null : (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setShowMap(!showMap)}
          title={showMap ? "Hide map" : "Show map"}
          className="h-12 w-12 shrink-0 rounded-xl"
        >
          <MapPin className="h-4 w-4" />
        </Button>
        )}
      </div>
      {requireSelection ? (
        <p className="text-xs text-muted-foreground">
          {hasSelection
            ? "Location saved. Search again or use the map to change it."
            : hideMap
              ? "Pick a place from the suggestions."
              : "Pick a place from the suggestions or tap the map pin."}
        </p>
      ) : null}

      {!hideMap && showMap ? (
        <div className="relative">
          <div className="overflow-hidden rounded-lg border-2 border-border">
            <GoogleMap
              mapContainerStyle={mapContainerStyle}
              center={center}
              zoom={13}
              onClick={handleMapClick}
              options={{
                ...GOOGLE_MAP_EMBED_OPTIONS,
                restriction: {
                  latLngBounds: ISRAEL_LAT_LNG_BOUNDS,
                  strictBounds: false,
                },
                streetViewControl: false,
                mapTypeControl: false,
                fullscreenControl: false,
              }}
            >
              {value.lat && value.lng ? (
                <Marker position={{ lat: value.lat, lng: value.lng }} />
              ) : null}
            </GoogleMap>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Click anywhere on the map to set the location, or search for an address above
          </p>
        </div>
      ) : null}

      {suggestionsMenu}
    </div>
  );
}
