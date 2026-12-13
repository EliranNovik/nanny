import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageFrame } from "@/components/page-frame";
import { UserSearch } from "@/components/UserSearch";
import { LandingCategorySearchButton } from "@/components/landing/LandingCategorySearchButton";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { SearchHelperProfilesPanel } from "@/components/discover/SearchHelperProfilesPanel";
import { useAuth } from "@/context/AuthContext";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";

/** Public search: the Get help search field, then every category carousel of offers. */
export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();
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
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#09090b] md:h-full"
    >
      <div className="flex min-h-0 w-full flex-1 overflow-hidden bg-white dark:bg-[#09090b]">
      <main className="min-h-0 w-full flex-1 overflow-y-auto bg-white overscroll-y-contain [scrollbar-width:none] dark:bg-[#09090b] [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex w-full max-w-6xl flex-col bg-white px-4 pb-12 pt-4 dark:bg-[#09090b] md:px-6 md:pt-6">
          <UserSearch
            size="lg"
            autoFocus
            openOnAutoFocus={false}
            categoryProfiles
            placeholder={t("discoverHome.searchPlaceholder")}
            className="relative z-30 mx-0 w-full max-w-none"
            endSlot={<LandingCategorySearchButton />}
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
