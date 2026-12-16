import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { UserSearch } from "@/components/UserSearch";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { SearchHelperProfilesPanel } from "@/components/discover/SearchHelperProfilesPanel";
import { SearchGuestCommunityAndEvents } from "@/components/discover/SearchGuestCommunityAndEvents";
import { useAuth } from "@/context/AuthContext";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";

/** Public search: the Get help search field, then every category carousel of offers. */
export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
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
      className="flex flex-col bg-white dark:bg-[#09090b] max-md:min-h-[100dvh] max-md:overflow-visible md:min-h-0 md:flex-1 md:h-full md:overflow-hidden"
    >
      <div className="flex w-full bg-white dark:bg-[#09090b] max-md:overflow-visible md:min-h-0 md:flex-1 md:overflow-hidden">
      <main className="w-full bg-white dark:bg-[#09090b] max-md:overflow-visible md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-y-contain md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex w-full max-w-6xl flex-col bg-white px-4 pb-12 pt-4 dark:bg-[#09090b] md:px-6 md:pt-6">
          <UserSearch
            size="lg"
            autoFocus
            openOnAutoFocus={false}
            categoryProfiles
            placeholder={t("discoverHome.searchPlaceholder")}
            className="relative z-40 mx-auto w-full max-w-2xl md:hidden"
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
            className="pt-5 md:pt-0"
          />

          <div className="pt-6">
            <DiscoverHomeOffersForYou
              categoryFilter="all"
              viewerLocation={viewerLocation}
              showSortButton={false}
              groupByCategory
            />
            {!user ? <SearchGuestCommunityAndEvents /> : null}
          </div>
        </div>
      </main>
      <SearchHelperProfilesPanel />
      </div>
    </PageFrame>
  );
}
