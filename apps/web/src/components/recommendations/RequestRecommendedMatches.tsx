import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  MapPin,
  MessageCircle,
  Sparkles,
  Star,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage, initialsGradient } from "@/components/ui/avatar";
import { personInitials } from "@/lib/personInitials";
import { isolatedOfferPostPath } from "@/lib/profilePostShare";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { AvailabilityCard } from "@/components/profile/PublicProfileAppFeatures";
import { parseAvailability } from "@/lib/availability";
import {
  fetchRecommendationsForRequest,
  logRecommendationAction,
  type MatchSource,
  type RecommendedMatchForRequest,
} from "@/lib/postRecommendations";
import { cn } from "@/lib/utils";

function shortCityLabel(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const first = s.split(",")[0]?.trim();
  return first || s;
}

function matchBadgeLabel(source: MatchSource): string {
  switch (source) {
    case "hybrid":
      return "Best match";
    case "semantic_only":
      return "AI match";
    default:
      return "Service match";
  }
}

function MatchSourceBadge({
  source,
  overlay = false,
}: {
  source: MatchSource;
  overlay?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold",
        overlay
          ? source === "semantic_only"
            ? "bg-violet-600/95 text-white shadow-md backdrop-blur-sm"
            : source === "hybrid"
              ? "bg-orange-600/95 text-white shadow-md backdrop-blur-sm"
              : "bg-emerald-600/95 text-white shadow-md backdrop-blur-sm"
          : source === "semantic_only"
            ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
            : source === "hybrid"
              ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300"
              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
      )}
    >
      {matchBadgeLabel(source)}
    </span>
  );
}

function useRequestRecommendations(
  jobId: string | null | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["recommendations", "for-request", jobId],
    enabled: Boolean(jobId) && enabled,
    staleTime: 30_000,
    queryFn: () => fetchRecommendationsForRequest(jobId!, 9),
  });
}

function OfferMatchCard({
  item,
  onViewOffer,
  onContactHelper,
}: {
  item: RecommendedMatchForRequest;
  onViewOffer: (item: RecommendedMatchForRequest) => void;
  onContactHelper: (item: RecommendedMatchForRequest) => void;
}) {
  const fallbackImage = categoryIllustrationSrc(item.categoryId ?? "other_help");
  const displayImage = item.imageUrl || fallbackImage;

  return (
    <div className="group flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm transition hover:border-zinc-300 sm:w-[270px] md:w-[290px] dark:border-white/10 dark:bg-[#1a1c1e] dark:hover:border-white/20">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onViewOffer(item)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onViewOffer(item);
          }
        }}
        className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden bg-zinc-100 dark:bg-zinc-800"
      >
        <img
          src={displayImage}
          alt={item.title}
          onError={(e) => {
            if (e.currentTarget.src !== fallbackImage) {
              e.currentTarget.src = fallbackImage;
            }
          }}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          loading="lazy"
        />
        <div className="absolute start-2.5 top-2.5">
          <MatchSourceBadge source={item.matchSource} overlay />
        </div>
        {item.budgetLabel ? (
          <span className="absolute bottom-2.5 end-2.5 rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            {item.budgetLabel}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8 shrink-0 rounded-full">
              <AvatarImage
                src={item.helperPhotoUrl || undefined}
                alt={item.helperName}
                className="object-cover"
              />
              <AvatarFallback className="bg-orange-100 text-[11px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-200">
                {personInitials(item.helperName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                  {item.helperName}
                </span>
                {item.helperVerified ? (
                  <BadgeCheck
                    className="h-3.5 w-3.5 shrink-0 text-sky-500"
                    aria-label="Verified"
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                {item.ratingCount > 0 && item.ratingAvg ? (
                  <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                    <Star className="h-3 w-3 fill-current" />
                    {item.ratingAvg.toFixed(1)} ({item.ratingCount})
                  </span>
                ) : (
                  <span>New helper</span>
                )}
                {shortCityLabel(item.helperCity) || item.distanceKm !== null ? (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>
                      {[
                        shortCityLabel(item.helperCity),
                        item.distanceKm !== null ? `${item.distanceKm} km` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <p
            role="button"
            tabIndex={0}
            onClick={() => onViewOffer(item)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onViewOffer(item);
              }
            }}
            className="line-clamp-2 cursor-pointer text-sm font-bold leading-snug text-zinc-900 hover:underline dark:text-white"
          >
            {item.title}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-white/5">
          <button
            type="button"
            onClick={() => onViewOffer(item)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-zinc-900 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <span>View offer</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onContactHelper(item)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-transparent px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Contact</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function RequestRecommendedOffers({
  jobId,
  enabled = true,
}: {
  jobId: string | null | undefined;
  enabled?: boolean;
}) {
  const navigate = useNavigate();
  const { data, isLoading } = useRequestRecommendations(jobId, enabled);

  const allItems = data?.items ?? [];
  const offers =
    data?.offers ?? allItems.filter((item) => item.kind === "offer_post");

  if (!jobId || (!isLoading && offers.length === 0)) {
    return null;
  }

  const handleViewOffer = (item: RecommendedMatchForRequest) => {
    logRecommendationAction({
      logId: item.logId,
      sourceType: "job_request",
      sourceId: jobId,
      candidateId: item.candidateId,
      action: "view_offer",
    });
    navigate(isolatedOfferPostPath(item.candidateId));
  };

  const handleContactHelper = (item: RecommendedMatchForRequest) => {
    logRecommendationAction({
      logId: item.logId,
      sourceType: "job_request",
      sourceId: jobId,
      candidateId: item.candidateId,
      action: "contact_helper",
    });
    navigate(`/profile/${item.helperId}`);
  };

  return (
    <section
      aria-label="Offers matching your request"
      className="w-full space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-orange-500" aria-hidden />
          <h3 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white">
            Offers matching your request
          </h3>
        </div>
        {offers.length > 0 ? (
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            {offers.length} {offers.length === 1 ? "offer" : "offers"}
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <div className="flex flex-wrap justify-center gap-3.5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-56 w-full animate-pulse rounded-2xl bg-zinc-100 sm:w-[calc(50%-0.5rem)] dark:bg-zinc-800/70"
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3.5">
          {offers.map((item) => (
            <OfferMatchCard
              key={`offer:${item.candidateId}`}
              item={item}
              onViewOffer={handleViewOffer}
              onContactHelper={handleContactHelper}
            />
          ))}
        </div>
      )}
    </section>
  );
}

const HELPER_SIDEBAR_ROW_CLASS =
  "group relative flex w-full cursor-pointer flex-col items-start gap-2.5 rounded-2xl bg-zinc-50/80 p-3.5 text-left ring-1 ring-zinc-950/[0.05] transition hover:bg-white hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:bg-zinc-900/60 dark:ring-white/10 dark:hover:bg-zinc-900";

const HELPER_SIDEBAR_THUMB_CLASS =
  "relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-zinc-200 ring-1 ring-black/[0.05] dark:bg-zinc-800";

export function RequestRecommendedHelpersSidebar({
  jobId,
  enabled = true,
}: {
  jobId: string | null | undefined;
  enabled?: boolean;
}) {
  const navigate = useNavigate();
  const { data, isLoading } = useRequestRecommendations(jobId, enabled);

  const allItems = data?.items ?? [];
  const helpers =
    data?.helpers ?? allItems.filter((item) => item.kind === "helper_profile");

  if (!jobId || (!isLoading && helpers.length === 0)) {
    return null;
  }

  const handleContactHelper = (item: RecommendedMatchForRequest) => {
    logRecommendationAction({
      logId: item.logId,
      sourceType: "job_request",
      sourceId: jobId,
      candidateId: item.candidateId,
      action: "contact_helper",
    });
    navigate(`/profile/${item.helperId}`);
  };

  return (
    <aside
      aria-label="Recommended helpers for your request"
      className="flex w-full min-h-0 flex-col px-4 pb-6 lg:fixed lg:end-0 lg:top-[5.5rem] lg:z-20 lg:h-[calc(100dvh-5.5rem)] lg:w-[22rem] lg:overflow-hidden lg:border-s lg:border-zinc-200/80 lg:bg-white lg:px-0 lg:pb-0 lg:dark:border-white/10 lg:dark:bg-background xl:w-[24rem]"
    >
      <div className="relative z-20 flex items-center justify-between gap-2 pb-2 pt-5 lg:px-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-orange-500" aria-hidden />
          <h2 className="text-[18px] font-black tracking-tight text-zinc-900 dark:text-white">
            Recommended helpers
          </h2>
        </div>
        {helpers.length > 0 ? (
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            {helpers.length}
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pb-20 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:px-3.5">

      {isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="flex flex-col items-start gap-2.5 rounded-2xl bg-zinc-50/80 p-3.5 dark:bg-zinc-900/60"
            >
              <div className={cn(HELPER_SIDEBAR_THUMB_CLASS, "animate-pulse")} />
              <div className="flex w-full flex-col gap-2">
                <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-700/70" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {helpers.map((item) => {
            const availability = parseAvailability(item.availability);
            return (
              <div
                key={`helper:${item.candidateId}`}
                role="link"
                tabIndex={0}
                onClick={() => handleContactHelper(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleContactHelper(item);
                }}
                className={HELPER_SIDEBAR_ROW_CLASS}
              >
                <div className="pointer-events-none absolute end-2.5 top-2.5 flex items-center gap-1.5">
                  <MatchSourceBadge source={item.matchSource} />
                  {item.helperVerified ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold leading-none text-sky-500">
                      <BadgeCheck className="h-4 w-4" fill="#0ea5e9" color="#ffffff" aria-hidden />
                      Verified
                    </span>
                  ) : null}
                </div>

                {item.isLiveNow ? (
                  <span
                    className="pointer-events-none absolute bottom-3.5 end-3.5 z-10 flex h-3.5 w-3.5 items-center justify-center"
                    role="status"
                    aria-label="Available now"
                  >
                    <span className="absolute -inset-1 rounded-full bg-emerald-400/35 blur-[3px]" />
                    <span className="relative h-2.5 w-2.5 rounded-full border-[1.5px] border-white bg-emerald-500 shadow-[0_0_8px_2px_rgba(16,185,129,0.85)] dark:border-zinc-950" />
                  </span>
                ) : null}

                <span className="flex w-full items-center gap-3">
                  <span className={HELPER_SIDEBAR_THUMB_CLASS}>
                    {item.helperPhotoUrl ? (
                      <img
                        src={item.helperPhotoUrl}
                        alt={item.helperName}
                        width={56}
                        height={56}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span
                        className="flex h-full w-full items-center justify-center text-lg font-black text-white"
                        style={{
                          backgroundImage: initialsGradient(
                            item.helperName || item.helperId,
                          ),
                        }}
                      >
                        {personInitials(item.helperName)}
                      </span>
                    )}
                  </span>

                  <span className="min-w-0 flex-1 space-y-0.5 text-left">
                    <span
                      className={cn(
                        "flex items-center gap-1.5",
                        item.helperVerified ? "pe-36" : "pe-24",
                      )}
                    >
                      <span className="truncate text-[14.5px] font-bold leading-tight text-zinc-900 dark:text-white">
                        {item.helperName}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-[12px] font-medium leading-tight text-zinc-500">
                      {item.ratingCount > 0 && item.ratingAvg ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200">
                          <Star
                            className="h-3 w-3 fill-amber-400 text-amber-400"
                            aria-hidden
                          />
                          <span className="tabular-nums">
                            {item.ratingAvg.toFixed(1)}
                          </span>
                          <span>({item.ratingCount})</span>
                        </span>
                      ) : (
                        <span>New helper</span>
                      )}
                      {item.distanceKm !== null ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                          <span>{item.distanceKm} km</span>
                        </span>
                      ) : shortCityLabel(item.helperCity) ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="truncate">{shortCityLabel(item.helperCity)}</span>
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>

                <span className="flex w-full min-w-0 flex-col items-start text-left">
                  <AvailabilityCard value={availability} compact />

                  {item.budgetLabel ? (
                    <span className="mt-2 text-[13px] font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {item.budgetLabel}
                    </span>
                  ) : null}

                  <span className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleContactHelper(item);
                      }}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-orange-400/80 bg-white px-3.5 text-xs font-semibold text-orange-600 transition hover:bg-orange-50 active:scale-[0.98] dark:border-orange-400/70 dark:bg-transparent dark:text-orange-300 dark:hover:bg-orange-500/10"
                    >
                      <MessageCircle
                        className="h-3.5 w-3.5"
                        strokeWidth={2.2}
                        aria-hidden
                      />
                      Message
                    </button>
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </aside>
  );
}
