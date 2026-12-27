import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { Loader2, PanelRightClose, Star } from "lucide-react";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import { useAuth } from "@/context/AuthContext";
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
import { useTranslation } from "react-i18next";

const asideClass =
  "flex min-h-0 w-[236px] shrink-0 flex-col overflow-hidden border-s border-zinc-200/80 bg-white transition-[width] duration-200 dark:border-white/[0.08] dark:bg-[#101214] md:fixed md:end-0 md:top-[5.5rem] md:z-20 md:h-[calc(100dvh-5.5rem)] lg:w-[272px] xl:w-[312px]";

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
                className="group flex w-full items-center gap-2.5 rounded-xl p-1.5 text-start transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.05]"
              >
                <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-100 ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:ring-white/[0.08]">
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[12.5px] font-bold leading-snug text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
                    {item.title.replace(/\s+/g, " ").trim()}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span className="h-4 w-4 shrink-0 overflow-hidden rounded-full bg-zinc-200 ring-1 ring-black/[0.06] dark:bg-zinc-700 dark:ring-white/10">
                      {item.authorPhotoUrl ? (
                        <img
                          src={avatarUrl.xs(item.authorPhotoUrl) || item.authorPhotoUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[7px] font-bold text-zinc-700 dark:text-zinc-200">
                          {personInitials(item.authorName)}
                        </span>
                      )}
                    </span>
                    {typeof item.rating === "number" ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-zinc-700 dark:text-zinc-200">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                        {item.rating.toFixed(1)}
                      </span>
                    ) : null}
                    {item.postedAgo ? (
                      <span className="min-w-0 truncate">{item.postedAgo}</span>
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
