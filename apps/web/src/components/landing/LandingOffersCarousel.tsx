import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useJsApiLoader } from "@react-google-maps/api";
import { ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, Loader2, LocateFixed, MapPin, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { queryKeys } from "@/hooks/data/keys";
import { fetchDiscoverOffersForYou } from "@/lib/fetchDiscoverOffersForYou";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import {
  EMPTY_LISTING_FILTERS,
  type DiscoverHomeListingFilters,
} from "@/lib/discoverHomeCategoryFilter";
import {
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_SCRIPT_ID,
} from "@/lib/googleMapsLoader";
import {
  createAddressAutocompleteSessionToken,
  fetchAddressSuggestions,
  resolveAddressSuggestion,
  type AddressSuggestion,
} from "@/lib/placesAddressAutocomplete";
import { geocodeCoordsToCityPlace } from "@/lib/cityPlace";
import { getCurrentLocation } from "@/lib/location";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";

export function LandingOffersCarousel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const browsePath = !user
    ? "/searchpage"
    : profile?.role === "freelancer"
      ? "/freelancer/home"
      : "/client/home";
  const [activeTab, setActiveTab] = useState<"offers" | "requests">("offers");
  const offersCarouselRef = useRef<HTMLDivElement>(null);
  const requestsCarouselRef = useRef<HTMLDivElement>(null);
  const locationBoxRef = useRef<HTMLDivElement>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  const [locationInput, setLocationInput] = useState("");
  const [selectedLocation, setSelectedLocation] = useState<ViewerLocation | null>(null);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [locatingLive, setLocatingLive] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [distanceKm, setDistanceKm] = useState(25);

  const { isLoaded: mapsLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    id: GOOGLE_MAPS_SCRIPT_ID,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const profileViewerLocation: ViewerLocation | null =
    typeof profile?.location_lat === "number" &&
      typeof profile?.location_lng === "number"
      ? {
        lat: profile.location_lat,
        lng: profile.location_lng,
        city: profile.city ?? null,
      }
      : null;

  const effectiveViewerLocation = selectedLocation ?? profileViewerLocation;

  const activeListingFilters: DiscoverHomeListingFilters = useMemo(
    () =>
      selectedLocation
        ? {
          ...EMPTY_LISTING_FILTERS,
          distanceMaxKm: String(distanceKm),
        }
        : EMPTY_LISTING_FILTERS,
    [selectedLocation, distanceKm],
  );

  const isAdmin = profile?.is_admin === true;
  const offerLimit = isAdmin ? 200 : 10;
  const excludeUserId = isAdmin ? null : user?.id;

  const { data: offers = [], isLoading } = useQuery({
    queryKey: queryKeys.discoverOffersForYou(excludeUserId, offerLimit),
    queryFn: () => fetchDiscoverOffersForYou(excludeUserId, offerLimit),
    staleTime: 60_000,
  });

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (locationBoxRef.current && !locationBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = locationInput.trim();
    if (
      !mapsLoaded ||
      !dropdownOpen ||
      trimmed.length < 2 ||
      (selectedLocation?.city && trimmed === selectedLocation.city)
    ) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setLoadingSuggestions(true);
    const timer = window.setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = await createAddressAutocompleteSessionToken();
        }
        const hits = await fetchAddressSuggestions(trimmed, sessionTokenRef.current, {
          citiesOnly: true,
        });
        if (!cancelled) {
          setSuggestions(hits.slice(0, 6));
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [locationInput, mapsLoaded, dropdownOpen, selectedLocation?.city]);

  const handleSelectSuggestion = async (item: AddressSuggestion) => {
    setLocationError(null);
    setDropdownOpen(false);
    const label = item.mainText || item.label;
    setLocationInput(label);
    const resolved = await resolveAddressSuggestion(item);
    sessionTokenRef.current = null;
    if (resolved) {
      const cityName = item.mainText || resolved.address || label;
      setSelectedLocation({
        lat: resolved.lat,
        lng: resolved.lng,
        city: cityName,
      });
      setLocationInput(cityName);
    }
  };

  const handleUseLiveLocation = async () => {
    setLocationError(null);
    setLocatingLive(true);
    setDropdownOpen(false);
    try {
      const coords = await getCurrentLocation();
      let cityName = t("discoverHome.search.currentLocation", {
        defaultValue: "Current location",
      });
      try {
        const place = await geocodeCoordsToCityPlace(coords.lat, coords.lng);
        if (place?.label) {
          cityName = place.label;
        }
      } catch {
        // Fallback to generic label if reverse geocode fails
      }
      setSelectedLocation({
        lat: coords.lat,
        lng: coords.lng,
        city: cityName,
      });
      setLocationInput(cityName);
    } catch {
      setLocationError(
        t("discoverHome.search.locationDenied", {
          defaultValue: "Location access denied — enable it in browser settings",
        }),
      );
    } finally {
      setLocatingLive(false);
    }
  };

  const handleClearLocation = () => {
    setSelectedLocation(null);
    setLocationInput("");
    setSuggestions([]);
    setLocationError(null);
    setDropdownOpen(false);
  };

  if (!isLoading && offers.length === 0 && activeTab === "offers") return null;

  const scrollCarousel = (direction: -1 | 1) => {
    const el =
      activeTab === "offers"
        ? offersCarouselRef.current
        : requestsCarouselRef.current;
    if (el) el.scrollBy({ left: direction * (el.clientWidth * 0.78), behavior: "smooth" });
  };

  return (
    <section
      className="relative w-full pb-12 pt-6 md:pb-16 md:pt-8"
      aria-labelledby="landing-offers-heading"
    >
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-4 px-5 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-orange-500" aria-hidden />
              <p className="text-[11px] font-black uppercase tracking-[0.26em] text-orange-700 dark:text-orange-400">
                {t("landing.offersCarousel.eyebrow")}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h2
                id="landing-offers-heading"
                className="text-2xl font-black leading-tight tracking-[-0.03em] text-zinc-950 dark:text-white md:text-3xl"
              >
                {activeTab === "offers"
                  ? t("discover.offersForYou")
                  : t("discover.requestsForYou", { defaultValue: "Requests for you" })}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) => (prev === "offers" ? "requests" : "offers"))
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-orange-300/80 bg-orange-50/90 px-3.5 py-1 text-[12.5px] font-bold text-orange-700 transition-all duration-150 hover:-translate-y-0.5 hover:border-orange-400 hover:bg-orange-700 hover:text-white active:scale-[0.98] dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-700 dark:hover:text-white"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />
                <span>
                  {activeTab === "offers"
                    ? t("landing.offersCarousel.showRequests", { defaultValue: "Show requests" })
                    : t("landing.offersCarousel.showOffers", { defaultValue: "Show offers" })}
                </span>
              </button>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm font-medium leading-relaxed text-zinc-600 dark:text-zinc-300 md:text-base">
              {activeTab === "offers"
                ? t("landing.offersCarousel.subtitle")
                : t("landing.requestsCarousel.subtitle", {
                  defaultValue: "Real tasks posted by neighbors who need a hand.",
                })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pb-1">
            {/* Location chooser (Google Places dropdown + live location) & km distance regulator */}
            <div className="flex flex-wrap items-center gap-3">
              <div ref={locationBoxRef} className="relative w-full max-w-xs sm:w-60">
                <div className="flex h-10 items-center gap-2 rounded-full border border-zinc-200/90 bg-white pe-1.5 ps-3.5 shadow-2xs transition-colors focus-within:border-orange-400 dark:border-white/10 dark:bg-zinc-900">
                  <MapPin className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
                  <input
                    type="text"
                    value={locationInput}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setLocationInput(e.target.value);
                      setDropdownOpen(true);
                      if (!e.target.value.trim()) {
                        setSelectedLocation(null);
                      }
                    }}
                    placeholder={t("landing.locationFilter.placeholder", {
                      defaultValue: "Choose city or area...",
                    })}
                    aria-label={t("landing.locationFilter.placeholder", {
                      defaultValue: "Choose city or area...",
                    })}
                    className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  {locationInput || selectedLocation ? (
                    <button
                      type="button"
                      onClick={handleClearLocation}
                      aria-label="Clear location"
                      className="rounded-full p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleUseLiveLocation()}
                    disabled={locatingLive}
                    title={t("landing.locationFilter.useLiveLocation", {
                      defaultValue: "Use live location",
                    })}
                    aria-label={t("landing.locationFilter.useLiveLocation", {
                      defaultValue: "Use live location",
                    })}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600 transition hover:bg-orange-100 disabled:opacity-60 dark:bg-orange-500/15 dark:text-orange-400 dark:hover:bg-orange-500/25"
                  >
                    {locatingLive ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {dropdownOpen && (suggestions.length > 0 || loadingSuggestions) ? (
                  <div className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white py-1 shadow-lg dark:border-white/10 dark:bg-zinc-900">
                    {loadingSuggestions && suggestions.length === 0 ? (
                      <div className="flex items-center gap-2 px-3.5 py-2.5 text-xs text-zinc-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />
                        <span>{t("common.loading", { defaultValue: "Loading..." })}</span>
                      </div>
                    ) : (
                      suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleSelectSuggestion(item)}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-start text-[13px] transition hover:bg-orange-50/70 dark:hover:bg-white/[0.06]"
                        >
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                          <span className="min-w-0 flex-1 truncate font-medium text-zinc-800 dark:text-zinc-100">
                            {item.mainText || item.label}
                            {item.secondaryText ? (
                              <span className="ms-1 font-normal text-zinc-400 dark:text-zinc-500">
                                {item.secondaryText}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>

              {selectedLocation ? (
                <div className="flex items-center gap-2.5 ps-1">
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(Number(e.target.value))}
                    aria-label={t("landing.locationFilter.distanceSlider", {
                      defaultValue: "Distance in kilometers",
                    })}
                    style={{
                      background: `linear-gradient(to right, #f97316 ${((distanceKm - 5) / 95) * 100}%, rgba(161, 161, 170, 0.3) ${((distanceKm - 5) / 95) * 100}%)`,
                    }}
                    className="h-1.5 w-24 cursor-pointer appearance-none rounded-full accent-orange-500 sm:w-28 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-orange-500 [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:ring-2 [&::-webkit-slider-thumb]:ring-white dark:[&::-webkit-slider-thumb]:ring-zinc-950"
                  />
                  <span className="min-w-[4.25rem] text-[13px] font-bold tabular-nums text-zinc-700 dark:text-zinc-200">
                    {t("landing.locationFilter.withinKm", {
                      km: distanceKm,
                      defaultValue: "Within {{km}} km",
                    })}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-label="Scroll left"
                onClick={() => scrollCarousel(-1)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-950 text-white transition hover:scale-105 hover:bg-orange-600 active:scale-95 dark:bg-white dark:text-zinc-950 dark:hover:bg-orange-500 dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4 rtl-flip-icon" />
              </button>
              <button
                type="button"
                aria-label="Scroll right"
                onClick={() => scrollCarousel(1)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-950 text-white transition hover:scale-105 hover:bg-orange-600 active:scale-95 dark:bg-white dark:text-zinc-950 dark:hover:bg-orange-500 dark:hover:text-white"
              >
                <ChevronRight className="h-4 w-4 rtl-flip-icon" />
              </button>
            </div>
          </div>
        </div>

        {locationError ? (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {locationError}
          </p>
        ) : null}
      </div>

      <div className="relative mt-5 w-full md:mt-6">
        {(() => {
          const showMoreEndSlot = (
            <div className="flex shrink-0 items-center justify-center self-stretch px-2">
              <button
                type="button"
                onClick={() => navigate(browsePath)}
                className="group inline-flex h-12 items-center gap-2 rounded-full border border-orange-300/80 bg-orange-50/90 px-6 text-[14px] font-bold text-orange-700 transition-all duration-150 hover:-translate-y-0.5 hover:border-orange-400 hover:bg-orange-700 hover:text-white active:scale-[0.98] dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-700 dark:hover:text-white"
              >
                <span>{t("common.showMore", { defaultValue: "Show more" })}</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100" aria-hidden />
              </button>
            </div>
          );
          return activeTab === "offers" ? (
            <DiscoverHomeOffersForYou
              className="w-full"
              layout="carousel"
              showSortButton={false}
              hideHeading
              variant="landing"
              showCarouselNav={false}
              listingSort="newest"
              viewerLocation={effectiveViewerLocation}
              listingFilters={activeListingFilters}
              carouselRef={offersCarouselRef}
              carouselEndSlot={showMoreEndSlot}
            />
          ) : (
            <DiscoverHomePostedHelpRequests
              className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12"
              layout="carousel"
              hideHeading
              listingSort="newest"
              viewerLocation={effectiveViewerLocation}
              listingFilters={activeListingFilters}
              carouselRef={requestsCarouselRef}
              carouselEndSlot={showMoreEndSlot}
            />
          );
        })()}
      </div>
    </section>
  );
}
