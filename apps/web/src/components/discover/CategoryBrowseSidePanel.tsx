import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { Loader2, PanelRightClose } from "lucide-react";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import { useAuth } from "@/context/AuthContext";
import { ListingImageCornerBadges } from "@/components/discover/ListingImageSaveButton";
import { useDiscoverOpenHelpRequests } from "@/hooks/data/useDiscoverOpenHelpRequests";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  filterOpenHelpRequestsByCategory,
  type DiscoverHomeCategoryFilter,
} from "@/lib/discoverHomeCategoryFilter";
import { fetchDiscoverOffersForYou } from "@/lib/fetchDiscoverOffersForYou";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import { listingUserNotes } from "@/lib/localizedListingCopy";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import { openHelpRequestTitle } from "@/lib/openHelpRequestDisplay";
import { avatarUrl } from "@/lib/imageTransform";
import { personInitials } from "@/lib/personInitials";
import { isolatedOfferPostPath } from "@/lib/profilePostShare";
import { feedCategoryLabel } from "@/lib/globalFeedPostUi";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

const asideClass =
  "flex h-full min-h-0 w-[196px] shrink-0 flex-col self-stretch overflow-hidden border-s border-zinc-200/80 bg-white transition-[width] duration-200 dark:border-white/[0.08] dark:bg-[#101214] lg:w-[228px] xl:w-[260px]";

type PanelItem = {
  id: string;
  title: string;
  imageUrl: string;
  href: string;
  verified: boolean;
  rating: number | null;
  ratingCount: number | null;
  postedAgo: string | null;
  authorName: string;
  authorPhotoUrl: string | null;
};

function postedAgoLabel(value: string | null | undefined, language: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDistanceToNow(date, {
    addSuffix: true,
    locale: dateFnsLocaleFor(language),
  });
}

export function CategoryBrowseSidePanel({
  categoryId,
  otherSub = null,
  mode,
  onCollapse,
}: {
  categoryId: DiscoverHomeCategoryFilter;
  otherSub?: string | null;
  mode: "hire" | "work";
  onCollapse?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const title = feedCategoryLabel(t, categoryId, otherSub);
  const { data: requests = [], isLoading: requestsLoading } = useDiscoverOpenHelpRequests(
    mode === "work",
    user?.id ?? null,
    80,
  );
  const { data: offers = [], isLoading: offersLoading } = useQuery({
    queryKey: ["categoryBrowseSideOffers", categoryId, otherSub, user?.id ?? null],
    enabled: mode === "hire",
    staleTime: 60_000,
    queryFn: () => fetchDiscoverOffersForYou(user?.id ?? null, 16, categoryId, otherSub),
  });

  const items: PanelItem[] =
    mode === "hire"
      ? offers.slice(0, 12).map((offer) => ({
          id: offer.id,
          title:
            listingUserNotes(offer.caption, offer.generatedBody, offer.generatedTitle) ||
            offer.title,
          imageUrl: offer.imageUrl || categoryIllustrationSrc(offer.categoryId, offer.customCategory),
          href: isolatedOfferPostPath(offer.id),
          verified: offer.authorVerified,
          rating: offer.authorRating,
          ratingCount: offer.authorRatingCount,
          postedAgo: postedAgoLabel(offer.createdAt, i18n.language),
          authorName: offer.authorName,
          authorPhotoUrl: offer.authorPhotoUrl,
        }))
      : filterOpenHelpRequestsByCategory(requests, categoryId, otherSub)
          .slice(0, 12)
          .map((row) => {
            const details = row.service_details ?? null;
            const photo = details ? jobRequestImageUrls(details)[0] : null;
            const rating = Number(row.client_average_rating);
            const generated = parseGeneratedPostCopy(row.ai_generated_copy);
            const freeText = listingUserNotes(
              null,
              generated?.short_text,
              generated?.title,
              row.notes,
            );
            return {
              id: row.id,
              title: freeText || openHelpRequestTitle(row, t),
              imageUrl: photo || categoryIllustrationSrc(categoryId, otherSub),
              href: isolatedOpenRequestPath(row.id),
              verified: row.is_verified === true,
              rating: Number.isFinite(rating) && rating > 0 ? rating : null,
              ratingCount: row.client_total_ratings ?? null,
              postedAgo: postedAgoLabel(row.created_at, i18n.language),
              authorName: row.client_display_name?.trim() || t("categoryBrowse.member"),
              authorPhotoUrl: row.client_photo_url?.trim() || null,
            };
          });
  const loading = mode === "hire" ? offersLoading : requestsLoading;

  return (
    <aside className={asideClass} aria-label={title}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] pt-[calc(env(safe-area-inset-top,0px)+18px)] [scrollbar-width:none] xl:px-3 [&::-webkit-scrollbar]:hidden">
        <header className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-[15px] font-extrabold tracking-[-0.3px] text-zinc-900 dark:text-zinc-50 xl:text-[17px]">
            {title}
          </h2>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label={t("categoryBrowse.hidePanel")}
            >
              <PanelRightClose className="h-4 w-4 rtl-flip-icon" />
            </button>
          ) : null}
        </header>
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-zinc-500">{t("categoryBrowse.noPostsYet")}</p>
        ) : (
          <div className="space-y-3 xl:space-y-4">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.href)}
                className="group flex w-full flex-col bg-transparent p-0 text-start"
              >
                <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-zinc-100 shadow-sm ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:ring-white/[0.08]">
                  <img src={item.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  <ListingImageCornerBadges
                    verifiedLabel={item.verified ? t("feed.global.verified") : null}
                    rating={item.rating}
                    ratingCount={item.ratingCount}
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[58%] bg-gradient-to-t from-black/90 via-black/55 to-transparent",
                    )}
                  />
                  <span className="absolute inset-x-0 bottom-0 z-[2] px-3 pb-2">
                    <span className="line-clamp-1 text-[12.5px] font-bold leading-[1.2] text-white">
                      {item.title.replace(/\s+/g, " ").trim()}
                    </span>
                    {item.postedAgo ? (
                      <span className="mt-1 flex items-center gap-1.5">
                        <span className="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-white/25 ring-1 ring-white/70">
                          {item.authorPhotoUrl ? (
                            <img
                              src={avatarUrl.xs(item.authorPhotoUrl) || item.authorPhotoUrl}
                              alt=""
                              className="h-full w-full object-contain object-center"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-[8px] font-bold text-white">
                              {personInitials(item.authorName)}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 truncate text-[11px] font-medium text-white/80">
                          {item.postedAgo}
                        </span>
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
