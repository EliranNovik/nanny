import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { UserSearch } from "@/components/UserSearch";
import { DiscoverHomeCategoryFilterRow } from "@/components/discover/DiscoverHomeCategoryFilterRow";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import type { DiscoverHomeCategoryFilter } from "@/lib/discoverHomeCategoryFilter";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";
import { usePageSeo } from "@/lib/seo";

/** Public browse requests page: category filter row, grouped request cards, and requests side panel. */
export default function BrowseRequestsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();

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
        <aside className="hidden w-[18.5rem] shrink-0 flex-col gap-4 self-start p-4 pe-5 pt-6 lg:sticky lg:top-[5.5rem] lg:flex lg:h-[calc(100dvh-5.5rem)] lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="shrink-0 px-1 pt-1">
            <div className="relative h-36 w-full overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-900">
              <img
                src="/images/landing-hero-maya.jpg?v=5"
                alt=""
                className="h-full w-full object-cover object-[center_24%]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white/90 via-white/30 to-transparent dark:from-[#09090b]/90 dark:via-[#09090b]/30"
              />
              <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-950 backdrop-blur-md dark:bg-emerald-400/25 dark:text-emerald-100">
                {t("findHelpersPage.forHelpersBadge", "For helpers")}
              </span>
            </div>
            <div className="pt-3 text-center">
              <h3 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white">
                {t("findHelpersPage.createOfferBannerTitle", "Create an offer post")}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                {t(
                  "findHelpersPage.createOfferBannerBody",
                  "Share what you do and connect with clients nearby.",
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!openOfferComposeModal()) {
                    if (user) {
                      navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`);
                    } else {
                      openGuestAuthPrompt({ variant: "engage" });
                    }
                  }
                }}
                className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-full bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300"
              >
                {t("nav.createOffer", "Create an offer")}
              </button>
            </div>
          </div>

          <section className="mt-auto shrink-0 px-2 pb-3 pt-4 text-center">
            <p className="text-[20px] font-black leading-[1.06] tracking-[-0.04em] text-zinc-900 dark:text-white">
              Help is closer
              <span className="mt-0.5 block bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text italic text-transparent">
                in the app
              </span>
            </p>
            <p className="mt-1.5 text-[11.5px] font-medium leading-snug text-zinc-500 dark:text-zinc-400">
              Find people nearby wherever you are
            </p>
            <div className="relative mx-auto mt-3.5 h-60 w-[176px] overflow-hidden">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-3 top-4 h-40 rounded-full bg-gradient-to-b from-orange-500/25 via-rose-500/15 to-transparent blur-2xl"
              />
              <div className="relative rounded-t-[28px] bg-zinc-900 p-1.5 pb-0 shadow-[0_20px_40px_-14px_rgba(0,0,0,0.55)] ring-1 ring-black/10 dark:ring-white/15">
                <img
                  src="/images/landing-app-home-screenshot.png"
                  alt="Tebnu mobile app"
                  className="w-full rounded-t-[22px] object-cover object-top"
                  loading="lazy"
                />
              </div>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white via-white/80 to-transparent dark:from-[#09090b] dark:via-[#09090b]/80"
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <a
                href="https://apps.apple.com/il/app/tebnu/id6811976369"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-950 px-3 text-white shadow-sm transition hover:bg-zinc-900 active:scale-[0.98] dark:border-white/15 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                <img src="/app-store-apple.svg" alt="" className="h-4 w-4 shrink-0" />
                <span className="text-[12px] font-semibold tracking-tight">Apple</span>
              </a>
              <a
                href="https://play.google.com/store/apps/details?id=com.tebnu.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-950 px-3 text-white shadow-sm transition hover:bg-zinc-900 active:scale-[0.98] dark:border-white/15 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                <img src="/google-play-logo.svg" alt="" className="h-4 w-4 shrink-0" />
                <span className="text-[12px] font-semibold tracking-tight">Android</span>
              </a>
            </div>
          </section>
        </aside>
      </div>
    </PageFrame>
  );
}
