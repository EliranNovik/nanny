import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { MoreHorizontal, Pencil, Share2 } from "lucide-react";
import {
  NEARBY_LISTING_BODY,
  NEARBY_LISTING_CARD,
  NEARBY_LISTING_GRID,
  NEARBY_LISTING_IMAGE,
  NEARBY_LISTING_MENU,
} from "@/components/jobs/jobCardSharedClasses";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  canonicalJobServiceType,
} from "@/lib/serviceCategories";
import {
  GLOBAL_POSTS_PATH,
  buildProfilePostSharePayloadSync,
  copyTextToClipboard,
  isolatedOfferPostPath,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { ListingPageSkeleton } from "@/components/loading/PageSkeletons";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import {
  feedCategoryLabel,
  feedLocationDisplayLabel,
} from "@/lib/globalFeedPostUi";
import {
  listingCityPart,
  listingUserNotes,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { publicProfileMediaUrl } from "@/lib/publicProfileMedia";
import { editProfilePostPath } from "@/lib/editPostPaths";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { useToast } from "@/components/ui/toast";

type MyOfferRow = {
  id: string;
  created_at: string;
  caption: string | null;
  custom_category: string | null;
  post_metadata: Record<string, unknown> | null;
  media_type: string | null;
  storage_path: string | null;
  ai_generated_copy: unknown;
};

function categoryFromOffer(row: MyOfferRow): {
  id: string | null;
  custom: string | null;
} {
  const meta = row.post_metadata;
  const custom =
    (typeof meta?.custom_category === "string" && meta.custom_category.trim()) ||
    row.custom_category?.trim() ||
    null;
  const raw =
    (typeof meta?.service === "string" && meta.service) ||
    (typeof meta?.category === "string" && meta.category) ||
    custom ||
    null;
  return {
    id: canonicalJobServiceType(raw, {
      ...(meta ?? {}),
      ...(custom ? { custom_category: custom } : {}),
    }),
    custom,
  };
}

function offerBudgetLabel(meta: Record<string, unknown> | null): string | null {
  if (!meta) return null;
  const raw = meta.rate ?? meta.budget;
  const amount = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rateType = typeof meta.rate_type === "string" ? meta.rate_type : null;
  const suffix = rateType === "per_hour" || rateType === "hourly" ? "/hr" : "";
  return `₪${amount}${suffix}`;
}

const LIST_GRID_MODAL = "grid grid-cols-1 items-stretch gap-5 md:grid-cols-2";

/**
 * Discover home → **My offers**: same photo-top boxes as Offers near you.
 */
export function ExploreMyPostedOffers({
  variant = "page",
}: {
  variant?: "page" | "modal";
}) {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [offers, setOffers] = useState<MyOfferRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [shareModal, setShareModal] = useState<ShareLinkModalData | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = () => setOpenMenuId(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  useEffect(() => {
    if (!user?.id) {
      setOffers([]);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    void supabase
      .from("profile_posts")
      .select(
        "id, created_at, caption, custom_category, post_metadata, media_type, storage_path, ai_generated_copy",
      )
      .eq("author_id", user.id)
      .eq("post_type_id", "offer_service")
      .order("created_at", { ascending: false })
      .limit(40)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn("[ExploreMyPostedOffers]", error);
          setOffers([]);
        } else {
          setOffers((data ?? []) as MyOfferRow[]);
        }
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const shareOffer = async (
    offer: MyOfferRow,
    title: string,
    imageUrl?: string | null,
    notes?: string | null,
  ) => {
    const payload = buildProfilePostSharePayloadSync({
      postId: offer.id,
      authorName: profile?.full_name,
      caption: offer.caption,
      title,
      body: offer.caption,
    });
    let sharedViaNative = false;
    if (isTouchMobileShareEnvironment()) {
      const native = await shareViaNativeSheet(payload);
      if (native === "cancelled") return;
      sharedViaNative = native === "shared";
    }
    if (!sharedViaNative) {
      const copied = await copyTextToClipboard(payload.url);
      setShareModal({
        ...payload,
        autoCopied: copied,
        preview: {
          imageUrl,
          eyebrow: t("share.offerEyebrow", { defaultValue: "Offer" }),
          title,
          subtitle: notes || offer.caption,
        },
      });
      if (copied) {
        addToast({
          title: "Link copied",
          description: "Paste anywhere to share this offer.",
          variant: "success",
        });
      }
    }
  };

  if (!user?.id) return null;

  const gridClass = variant === "modal" ? LIST_GRID_MODAL : NEARBY_LISTING_GRID;

  return (
    <section className="space-y-4" aria-label="Your posted offers">
      {isLoading ? (
        <ListingPageSkeleton
          count={variant === "modal" ? 4 : 6}
          stacked
          gridClassName={gridClass}
        />
      ) : offers.length === 0 ? (
        <div className="rounded-[20px] border-0 bg-zinc-50 px-4 py-10 text-center shadow-sm dark:bg-zinc-900/50">
          <p className="text-lg font-bold text-foreground">No offers yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Post an offer to show what you can help with nearby.
          </p>
          <Link
            to={`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`}
            className="mt-5 inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
          >
            Post an offer
          </Link>
        </div>
      ) : (
        <div className={gridClass}>
          {offers.map((offer) => {
            const { id: categoryId, custom } = categoryFromOffer(offer);
            const categoryLabel = feedCategoryLabel(t, categoryId, custom);
            const location = feedLocationDisplayLabel(
              t,
              listingCityPart(
                typeof offer.post_metadata?.location === "string"
                  ? offer.post_metadata.location
                  : null,
              ),
            );
            const generatedCopy = parseGeneratedPostCopy(offer.ai_generated_copy);
            const listingTitle = (
              localizedListingTitle(t, {
                kind: "offer",
                categoryLabel,
                location,
              }) ||
              generatedCopy?.title?.trim() ||
              categoryLabel
            )
              .replace(/\s+/g, " ")
              .trim();
            const freeText = listingUserNotes(
              offer.caption,
              generatedCopy?.short_text,
              generatedCopy?.title,
            )
              .replace(/\s+/g, " ")
              .trim();
            const notesToShow =
              freeText &&
              freeText.toLocaleLowerCase() !== listingTitle.toLocaleLowerCase()
                ? freeText
                : "";
            const hasImage =
              offer.media_type === "image" && Boolean(offer.storage_path?.trim());
            const listingImageUrl = hasImage
              ? publicProfileMediaUrl(offer.storage_path!, {
                  width: 900,
                  quality: 82,
                  resize: "contain",
                })
              : categoryIllustrationSrc(categoryId, custom);
            const budgetLabel = offerBudgetLabel(offer.post_metadata);
            const timeAgo = formatDistanceToNow(new Date(offer.created_at), {
              addSuffix: true,
              locale: dateFnsLocaleFor(i18n.language),
            });

            return (
              <div
                key={offer.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(isolatedOfferPostPath(offer.id))}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    navigate(isolatedOfferPostPath(offer.id));
                  }
                }}
                className={cn(
                  NEARBY_LISTING_CARD,
                  "overflow-visible",
                  "focus-visible:ring-2 focus-visible:ring-orange-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                )}
              >
                <div className={cn(NEARBY_LISTING_IMAGE, "rounded-s-[20px] md:rounded-s-none md:rounded-t-[20px]")}>
                  <img
                    src={listingImageUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 md:group-hover:scale-[1.04]"
                    loading="lazy"
                    decoding="async"
                  />
                  {budgetLabel ? (
                    <span className="absolute bottom-2.5 end-2.5 z-[2] hidden md:inline-flex">
                      <span className="inline-flex rounded-full bg-orange-600 px-3.5 py-1.5 text-[16px] font-bold leading-none text-white shadow-md">
                        {budgetLabel}
                      </span>
                    </span>
                  ) : null}
                </div>

                <div className={NEARBY_LISTING_BODY}>
                  <p className="mt-0.5 line-clamp-2 w-full break-normal text-[15px] font-bold leading-snug text-zinc-900 [overflow-wrap:normal] [word-break:normal] dark:text-white md:text-[16px]">
                    {listingTitle}
                  </p>
                  {notesToShow ? (
                    <p className="mt-0.5 line-clamp-2 w-full break-normal text-[13px] font-medium leading-snug text-zinc-700 dark:text-zinc-300 md:text-[14px]">
                      {notesToShow}
                    </p>
                  ) : null}
                  {categoryLabel ? (
                    <p className="mt-1 truncate text-[12px] font-semibold text-zinc-600 dark:text-zinc-400 md:mt-1.5 md:w-fit md:max-w-full md:rounded-full md:bg-zinc-100 md:px-2.5 md:py-1 md:font-semibold md:text-zinc-700 dark:md:bg-zinc-800 dark:md:text-zinc-300">
                      {categoryLabel}
                    </p>
                  ) : null}
                  <p className="mt-0.5 truncate text-[12px] font-medium text-zinc-500 dark:text-zinc-400 md:text-[13px]">
                    {[location, timeAgo].filter(Boolean).join(" · ")}
                  </p>
                </div>

                <div className={NEARBY_LISTING_MENU}>
                  <button
                    type="button"
                    aria-label="Offer options"
                    aria-expanded={openMenuId === offer.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenMenuId((current) => (current === offer.id ? null : offer.id));
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200/90 bg-zinc-50 text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.96] dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden />
                  </button>
                  {openMenuId === offer.id ? (
                    <div
                      onClick={(event) => event.stopPropagation()}
                      onMouseDown={(event) => event.stopPropagation()}
                      className="absolute bottom-full end-0 z-30 mb-1.5 w-44 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          void shareOffer(offer, listingTitle, listingImageUrl, notesToShow || freeText);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          navigate(editProfilePostPath(offer.id));
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Pencil className="h-3.5 w-3.5 shrink-0" />
                        Edit
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ShareLinkModal
        open={Boolean(shareModal)}
        onOpenChange={(open) => {
          if (!open) setShareModal(null);
        }}
        url={shareModal?.url ?? ""}
        title={shareModal?.title ?? ""}
        text={shareModal?.text ?? ""}
        autoCopied={shareModal?.autoCopied ?? false}
        preview={shareModal?.preview}
      />
    </section>
  );
}
