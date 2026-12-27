import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Plus } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { UserSearch } from "@/components/UserSearch";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { SearchHelperProfilesPanel } from "@/components/discover/SearchHelperProfilesPanel";
import { useAuth } from "@/context/AuthContext";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { usePageSeo } from "@/lib/seo";

/** Public search: the Get help search field, then every category carousel of offers. */
export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();

  usePageSeo({
    title: "Browse Local Help Offers Near You",
    description:
      "Browse local service offers from trusted helpers near you on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
    path: "/searchpage",
  });
  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile]);

  const openCategory = (id: DiscoverHomeCategoryFilter, sub?: string | null) => {
    if (id === "all") return;
    navigate(discoverCategoryBrowsePath(id, "hire", sub));
  };

  return (
    <PageFrame
      variant="fullBleed"
      frameName="isolated-feed-post"
      className="flex flex-col bg-background max-md:min-h-[100dvh]"
    >
      <div className="flex w-full flex-1 bg-background">
        <main className="w-full min-w-0 flex-1 bg-background">
          <div className="mx-auto flex w-full max-w-6xl flex-col bg-background px-4 pb-12 pt-4 md:px-6 md:pt-6">
            <UserSearch
              size="lg"
              autoFocus
              openOnAutoFocus={false}
              categoryProfiles
              placeholder={t("discoverHome.searchPlaceholder")}
              className="relative z-30 mx-0 w-full max-w-none md:hidden"
              inputClassName="pr-[10.5rem]"
              endSlot={
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(CLIENT_HELPERS_PAGE_PATH);
                  }}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#F97316] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_-12px_rgba(249,115,22,0.85)] transition hover:bg-orange-600 active:scale-[0.98]"
                >
                  {t("nav.findHelpers", "Find helpers")}
                  <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={2.25} />
                </button>
              }
            />

            <DiscoverHomeCategoryFilterRow
              variant="hire"
              selected="all"
              onSelect={(id) => {
                if (id === "other_help") return;
                openCategory(id);
              }}
              onOtherSubFilterChange={(sub) => {
                if (sub) openCategory("other_help", sub);
              }}
              defaultMoreOpen={false}
              className="pt-5"
              afterMore={
                <div className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2.5 self-center">
                  <button
                    type="button"
                    onClick={() => navigate("/client/create?postType=request_help")}
                    className="group inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-orange-600 to-orange-500 pe-4 ps-2 text-[13.5px] font-bold tracking-tight text-white shadow-[0_12px_24px_-10px_rgba(234,88,12,0.65)] ring-1 ring-orange-400/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-orange-500 hover:to-orange-600 active:scale-[0.98]"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/25 transition-transform duration-200 group-hover:scale-105">
                      <Plus className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden />
                    </span>
                    <span>
                      {t("nav.postRequest", { defaultValue: "Post a request" })}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!openOfferComposeModal()) {
                        navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`);
                      }
                    }}
                    className="group inline-flex h-11 items-center gap-2 rounded-full bg-white pe-4 ps-2 text-[13.5px] font-bold tracking-tight text-zinc-900 shadow-[0_8px_20px_-8px_rgba(28,25,23,0.18)] ring-1 ring-zinc-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-50 active:scale-[0.98] dark:bg-white dark:text-zinc-900 dark:ring-white/25 dark:hover:bg-zinc-100"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-900/[0.06] text-zinc-900 ring-1 ring-zinc-900/10 transition-transform duration-200 group-hover:scale-105">
                      <Plus className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden />
                    </span>
                    <span>
                      {t("nav.postOffer", { defaultValue: "Post an offer" })}
                    </span>
                  </button>
                </div>
              }
            />

            <div className="pt-6">
              <DiscoverHomeOffersForYou
                categoryFilter="all"
                viewerLocation={viewerLocation}
                showSortButton={false}
                groupByCategory
              />
            </div>
          </div>
        </main>
        <SearchHelperProfilesPanel />
      </div>
    </PageFrame>
  );
}
