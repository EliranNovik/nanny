import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { UserSearch } from "@/components/UserSearch";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import { SearchRequestsPanel } from "@/components/discover/SearchRequestsPanel";
import { useAuth } from "@/context/AuthContext";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";
import { usePageSeo } from "@/lib/seo";

/** Public browse requests page: category filter row, grouped request cards, and requests side panel. */
export default function BrowseRequestsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();

  usePageSeo({
    title: "Browse Help Requests Near You",
    description:
      "Browse open local help requests from neighbors on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
    path: "/browse-requests",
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
    navigate(discoverCategoryBrowsePath(id, "work", sub));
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
              variant="work"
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
              <DiscoverHomePostedHelpRequests
                categoryFilter="all"
                viewerLocation={viewerLocation}
                groupByCategory
              />
            </div>
          </div>
        </main>
        <SearchRequestsPanel />
      </div>
    </PageFrame>
  );
}
