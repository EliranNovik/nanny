import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, PanelRightOpen, Plus, Search } from "lucide-react";
import { CategoryBrowseSidePanel } from "@/components/discover/CategoryBrowseSidePanel";
import { CategoryTopProfiles } from "@/components/discover/CategoryTopProfiles";
import { PageFrame } from "@/components/page-frame";
import { useTabletViewport } from "@/hooks/useIsTabletViewport";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import { HomeListingSortButton } from "@/components/discover/HomeListingSortButton";
import { useAuth } from "@/context/AuthContext";
import { useKycGate } from "@/context/KycGateContext";
import { createRequestHref } from "@/lib/createJobRequestSubmit";
import { isIdentityVerified, roleAccountVerifyPath } from "@/lib/kyc";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  EMPTY_LISTING_FILTERS,
  isOtherHelpSubcategoryId,
  type DiscoverHomeListingFilters,
  type DiscoverHomeListingSort,
  type DiscoverHomeWhenFilter,
} from "@/lib/discoverHomeCategoryFilter";
import { readDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import { feedCategoryLabel, type ViewerLocation } from "@/lib/globalFeedPostUi";
import { isServiceCategoryId } from "@/lib/serviceCategories";
import { usePageSeo } from "@/lib/seo";
import {
  findIsraelSeoCity,
  localizedCityName,
  normalizeSeoLocale,
} from "@/lib/israelLocalSeo";
import { cn } from "@/lib/utils";

const SORT_CHIPS: { id: DiscoverHomeListingSort; labelKey: string }[] = [
  { id: "newest", labelKey: "categoryBrowse.newest" },
  { id: "nearest", labelKey: "categoryBrowse.nearest" },
  { id: "reviews", labelKey: "categoryBrowse.topReviews" },
];

export default function DiscoverCategoryBrowsePage() {
  const { t, i18n } = useTranslation();
  const { categoryId: rawCategoryId = "", citySlug = "" } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { guardKycAction } = useKycGate();
  const { isTablet } = useTabletViewport();
  const [sidePanelOpen, setSidePanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true,
  );
  const modeParam = searchParams.get("mode");
  const mode =
    modeParam === "work" || modeParam === "hire"
      ? modeParam
      : readDiscoverHomeIntent(profile?.role === "freelancer" ? "work" : "hire");
  const seoCity = findIsraelSeoCity(citySlug);
  const seoLocale = normalizeSeoLocale(searchParams.get("lang") || i18n.language);
  const seoCategoryLabel = rawCategoryId ? feedCategoryLabel(t, rawCategoryId) : "Local Help";
  const seoCityLabel = seoCity ? localizedCityName(seoCity, seoLocale) : null;
  const seoPath = rawCategoryId
    ? seoCity
      ? `/browse/${encodeURIComponent(rawCategoryId)}/${seoCity.slug}`
      : `/browse/${encodeURIComponent(rawCategoryId)}`
    : "/browse/cleaning";
  usePageSeo({
    title: seoCityLabel
      ? `${seoCategoryLabel} in ${seoCityLabel}, Israel · Helpers & Offers`
      : `${seoCategoryLabel} Helpers & Offers Near You`,
    description: seoCityLabel
      ? `Find trusted ${seoCategoryLabel.toLowerCase()} helpers, local offers, and open help requests in ${seoCityLabel}, Israel on Tebnu.`
      : `Find trusted ${seoCategoryLabel.toLowerCase()} helpers, local service offers, and open help requests near you on Tebnu.`,
    path: seoPath,
  });
  const subParam = searchParams.get("sub");
  const isDirectSubcategory = isOtherHelpSubcategoryId(rawCategoryId);
  const categoryId = isDirectSubcategory ? "other_help" : rawCategoryId;
  const otherSub = isDirectSubcategory
    ? rawCategoryId
    : categoryId === "other_help" && isOtherHelpSubcategoryId(subParam)
      ? subParam
      : null;
  const valid = isServiceCategoryId(categoryId);
  const title = feedCategoryLabel(t, categoryId, otherSub);
  const headingTitle = seoCityLabel ? `${title} · ${seoCityLabel}` : title;
  const isHire = mode === "hire";
  const [searchQuery, setSearchQuery] = useState("");
  const [listingSort, setListingSort] = useState<DiscoverHomeListingSort>(() =>
    seoCity ? "nearest" : "newest",
  );
  const [listingFilters, setListingFilters] =
    useState<DiscoverHomeListingFilters>(() =>
      seoCity
        ? { ...EMPTY_LISTING_FILTERS, distanceMaxKm: "20" }
        : EMPTY_LISTING_FILTERS,
    );

  useEffect(() => {
    setListingSort(seoCity ? "nearest" : "newest");
    setListingFilters((current) => ({
      ...current,
      distanceMaxKm: seoCity ? "20" : "",
    }));
  }, [seoCity]);

  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (seoCity) {
      return {
        city: seoCity.en,
        lat: seoCity.lat,
        lng: seoCity.lng,
      };
    }
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile, seoCity]);

  const tone = isHire ? "orange" : "emerald";
  const chipOn = isHire ? "bg-orange-500 text-white" : "bg-emerald-600 text-white";
  const chipOff = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200";

  const patchFilters = (next: Partial<DiscoverHomeListingFilters>) => {
    setListingFilters((current) => ({ ...current, ...next }));
  };

  const toggleWhen = (when: DiscoverHomeWhenFilter) => {
    patchFilters({ when: listingFilters.when === when ? "" : when });
  };

  if (!valid) {
    return (
      <div className="px-4 py-10">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("common.back")}
        </button>
        <p className="mt-6 text-lg font-bold">{t("categoryBrowse.unavailable")}</p>
      </div>
    );
  }

  return (
    <PageFrame
      variant="fullBleed"
      frameName="isolated-feed-post"
      className="flex flex-col bg-background max-md:min-h-[100dvh]"
    >
    <div className="flex w-full flex-1 flex-col bg-background md:flex-row">
    <main
      className={cn(
        "w-full min-w-0 flex-1 bg-background",
        isTablet && sidePanelOpen && valid && "md:pe-[236px] lg:pe-[272px] xl:pe-[312px]",
      )}
    >
    <div className="flex min-h-full w-full flex-col px-4 pb-10 pt-4 md:px-5 md:pt-6">
      <div className="flex items-center gap-3">
        <img
          src={categoryIllustrationSrc(otherSub ?? categoryId)}
          alt=""
          className="h-14 w-14 shrink-0 rounded-full object-cover shadow-sm"
        />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-500">
            {isHire ? t("categoryBrowse.offers") : t("categoryBrowse.helpRequests")}
          </p>
          <h1 className="truncate text-[2rem] font-black tracking-tight text-zinc-900 dark:text-white">
            {headingTitle}
          </h1>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 md:flex-row md:items-center">
        <div className="flex h-12 w-full min-w-0 items-center gap-2 rounded-full border border-black/[0.04] bg-zinc-50 pe-1.5 ps-4 dark:border-white/10 dark:bg-zinc-900 md:flex-1">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("categoryBrowse.searchPlaceholder", { title })}
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100"
          />
          <HomeListingSortButton
            value={listingSort}
            onChange={setListingSort}
            filters={listingFilters}
            onFiltersChange={setListingFilters}
            tone={tone}
            hideCategoryFilters
            className="shrink-0"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:shrink-0">
          {SORT_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setListingSort(chip.id)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold",
                listingSort === chip.id ? chipOn : chipOff,
              )}
            >
              {t(chip.labelKey)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => toggleWhen("now")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold",
              listingFilters.when === "now" ? chipOn : chipOff,
            )}
          >
            {t("categoryBrowse.now")}
          </button>
          <button
            type="button"
            onClick={() => toggleWhen("not_sure")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold",
              listingFilters.when === "not_sure" ? chipOn : chipOff,
            )}
          >
            {t("categoryBrowse.flexible")}
          </button>
        </div>
      </div>

      <div className="mt-5">
        <CategoryTopProfiles categoryId={categoryId} otherSub={otherSub} />
        <h2 className="mb-3 text-[22px] font-black tracking-tight text-zinc-900 dark:text-white">
          {headingTitle}
        </h2>
        {isHire ? (
          <DiscoverHomeOffersForYou
            categoryFilter={categoryId}
            otherSubFilter={otherSub}
            viewerLocation={viewerLocation}
            listingSort={listingSort}
            onListingSortChange={setListingSort}
            listingFilters={listingFilters}
            onListingFiltersChange={setListingFilters}
            searchQuery={searchQuery}
            hideHeading
            showSortButton={false}
            layout="carousel"
            stackOnMobile
            sparseActions={{ categoryId, otherSub }}
          />
        ) : (
          <DiscoverHomePostedHelpRequests
            enabled
            categoryFilter={categoryId}
            otherSubFilter={otherSub}
            viewerLocation={viewerLocation}
            listingSort={listingSort}
            listingFilters={listingFilters}
            searchQuery={searchQuery}
            hideHeading
            layout="carousel"
            stackOnMobile
            sparseActions={{ categoryId, otherSub }}
          />
        )}
      </div>
      <div className="flex w-full flex-1 flex-col justify-center gap-4 py-8">
        <button
          type="button"
          onClick={() =>
            guardKycAction("start_request", () =>
              navigate(createRequestHref({ service: categoryId, sub: otherSub })),
            )
          }
          className={cn(
            "flex w-full flex-col items-center justify-center gap-2 rounded-[28px] px-6 py-4 text-center shadow-[0_10px_30px_rgba(15,23,42,0.08)] transition hover:-translate-y-0.5 active:scale-[0.99] sm:flex-row sm:gap-10 sm:px-12 sm:py-3 sm:text-left",
            isHire
              ? "bg-orange-100 text-orange-900 dark:bg-orange-950/50 dark:text-orange-100"
              : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100",
          )}
        >
          <img
            src={
              isHire
                ? "/category-icons/post-request-banner-orange.png"
                : "/category-icons/post-request-banner-emerald.png"
            }
            alt=""
            className="h-28 w-auto object-contain sm:h-32"
          />
          <span className="flex flex-col items-center gap-3 sm:items-start">
            <span className="text-2xl font-black leading-tight">
              {t("categoryBrowse.postNewRequest", { title })}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-zinc-900">
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
              {t("categoryBrowse.postRequest")}
            </span>
          </span>
        </button>
        {profile && !isIdentityVerified(profile) ? (
          <button
            type="button"
            onClick={() => navigate(roleAccountVerifyPath(profile.role ?? "client"))}
            className="flex w-full flex-col items-center justify-center gap-3 rounded-[28px] bg-sky-100 px-6 py-8 text-center text-sky-900 shadow-[0_10px_30px_rgba(15,23,42,0.08)] transition hover:-translate-y-0.5 active:scale-[0.99] sm:flex-row sm:gap-10 sm:px-12 sm:py-6 sm:text-left dark:bg-sky-950/50 dark:text-sky-100"
          >
            <span className="flex flex-col items-center gap-3 sm:items-start">
              <span className="text-2xl font-black leading-tight">{t("categoryBrowse.verifyYourself")}</span>
              <span className="inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-bold text-zinc-900">
                {t("categoryBrowse.getVerified")}
              </span>
            </span>
          </button>
        ) : null}
      </div>
    </div>
    </main>
    {isTablet && sidePanelOpen && valid ? (
      <CategoryBrowseSidePanel
        categoryId={categoryId}
        otherSub={otherSub}
        mode={mode}
        onCollapse={() => setSidePanelOpen(false)}
      />
    ) : null}
    {isTablet && !sidePanelOpen ? (
      <button
        type="button"
        onClick={() => setSidePanelOpen(true)}
        className="fixed end-4 top-20 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-700 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-white/10 dark:bg-zinc-900/85 dark:text-zinc-100"
        aria-label={t("categoryBrowse.showPosts")}
      >
        <PanelRightOpen className="h-5 w-5 rtl-flip-icon" strokeWidth={2.25} />
      </button>
    ) : null}
    </div>
    </PageFrame>
  );
}
