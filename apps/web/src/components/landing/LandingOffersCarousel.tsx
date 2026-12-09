import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { queryKeys } from "@/hooks/data/keys";
import { fetchDiscoverOffersForYou } from "@/lib/fetchDiscoverOffersForYou";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";

export function LandingOffersCarousel() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const carouselRef = useRef<HTMLDivElement>(null);
  const viewerLocation =
    typeof profile?.location_lat === "number" &&
    typeof profile?.location_lng === "number"
      ? {
          lat: profile.location_lat,
          lng: profile.location_lng,
          city: profile.city ?? null,
        }
      : null;
  const isAdmin = profile?.is_admin === true;
  const offerLimit = isAdmin ? 200 : 10;
  const excludeUserId = isAdmin ? null : user?.id;

  const { data: offers = [], isLoading } = useQuery({
    queryKey: queryKeys.discoverOffersForYou(excludeUserId, offerLimit),
    queryFn: () => fetchDiscoverOffersForYou(excludeUserId, offerLimit),
    staleTime: 60_000,
  });

  if (!isLoading && offers.length === 0) return null;

  const scrollCarousel = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (el) el.scrollBy({ left: direction * (el.clientWidth * 0.78), behavior: "smooth" });
  };

  return (
    <section
      className="relative w-full scroll-reveal py-16 opacity-0 translate-y-10 transition-all duration-1000 md:py-24"
      aria-labelledby="landing-offers-heading"
    >
      <div className="mx-auto flex w-full max-w-[90rem] items-end justify-between gap-6 px-5 sm:px-8 lg:px-12">
        <div className="min-w-0 max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="h-px w-10 bg-orange-500" aria-hidden />
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-600">
              {t("landing.offersCarousel.eyebrow")}
            </p>
          </div>
          <h2
            id="landing-offers-heading"
            className="mt-4 text-4xl font-black leading-[0.96] tracking-[-0.05em] text-zinc-950 md:text-5xl lg:text-6xl"
          >
            {t("discover.offersForYou")}
          </h2>
          <p className="mt-4 max-w-2xl text-lg font-medium leading-relaxed text-zinc-600">
            {t("landing.offersCarousel.subtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 pb-1">
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollCarousel(-1)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-950 text-white shadow-[0_14px_32px_-16px_rgba(24,24,27,0.7)] transition hover:scale-105 hover:bg-orange-600 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4 rtl-flip-icon" />
          </button>
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scrollCarousel(1)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-950 text-white shadow-[0_14px_32px_-16px_rgba(24,24,27,0.7)] transition hover:scale-105 hover:bg-orange-600 active:scale-95"
          >
            <ChevronRight className="h-4 w-4 rtl-flip-icon" />
          </button>
        </div>
      </div>

      <div className="relative mt-8 w-full md:mt-10">
        <DiscoverHomeOffersForYou
          className="w-full"
          layout="carousel"
          showSortButton={false}
          hideHeading
          variant="landing"
          showCarouselNav={false}
          listingSort="newest"
          viewerLocation={viewerLocation}
          carouselRef={carouselRef}
        />
      </div>
    </section>
  );
}
