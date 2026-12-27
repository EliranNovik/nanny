import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { BadgeCheck, Check, Loader2, MapPin, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { acceptOpenHelpRequest } from "@/lib/acceptOpenHelpRequest";
import { isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import { personInitials } from "@/lib/personInitials";
import {
  fetchRecommendationsForOffer,
  logRecommendationAction,
  type MatchSource,
  type RecommendedRequestForOffer,
} from "@/lib/postRecommendations";
import { cn } from "@/lib/utils";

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

export function OfferRecommendedRequests({
  postId,
  enabled = true,
  layout = "default",
}: {
  postId: string | null | undefined;
  enabled?: boolean;
  layout?: "default" | "grid";
}) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [acceptedIds, setAcceptedIds] = useState<Record<string, boolean>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["recommendations", "for-offer", postId],
    enabled: Boolean(postId) && enabled,
    staleTime: 30_000,
    queryFn: () => fetchRecommendationsForOffer(postId!, 8),
  });

  const items = data?.items ?? [];
  if (!postId || (!isLoading && items.length === 0)) return null;

  const handleOpenRequest = (item: RecommendedRequestForOffer) => {
    logRecommendationAction({
      logId: item.logId,
      sourceType: "profile_post",
      sourceId: postId,
      candidateId: item.candidateId,
      action: "view_request",
    });
    navigate(isolatedOpenRequestPath(item.candidateId));
  };

  const handleICanHelp = async (item: RecommendedRequestForOffer) => {
    if (submittingId || acceptedIds[item.candidateId] || item.alreadyAccepted) {
      return;
    }
    setSubmittingId(item.candidateId);
    try {
      await acceptOpenHelpRequest(item.candidateId);
      setAcceptedIds((prev) => ({ ...prev, [item.candidateId]: true }));
      logRecommendationAction({
        logId: item.logId,
        sourceType: "profile_post",
        sourceId: postId,
        candidateId: item.candidateId,
        action: "i_can_help",
      });
      void queryClient.invalidateQueries({
        queryKey: ["recommendations", "for-offer", postId],
      });
      addToast({
        title: "Sent!",
        description: "The requester can now see you offered to help.",
      });
    } catch (err) {
      addToast({
        title: "Could not send",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section
      aria-label="Matching open requests for your offer"
      className={cn(
        "space-y-3",
        layout === "grid" ? "w-full" : "mx-auto mb-6 w-full max-w-5xl",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-500" aria-hidden />
          <h3 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white">
            Matching open requests
          </h3>
        </div>
        {items.length > 0 ? (
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            {items.length} {items.length === 1 ? "request" : "requests"}
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <div
          className={
            layout === "grid"
              ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
              : "flex flex-wrap justify-center gap-3"
          }
        >
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className={cn(
                "h-32 w-full animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800/70",
                layout === "default" && "sm:w-[calc(50%-0.5rem)]",
              )}
            />
          ))}
        </div>
      ) : (
        <div
          className={
            layout === "grid"
              ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
              : "flex flex-wrap justify-center gap-3"
          }
        >
          {items.map((item) => {
            const isAccepted =
              Boolean(acceptedIds[item.candidateId]) || item.alreadyAccepted;
            const isBusy = submittingId === item.candidateId;
            return (
              <div
                key={item.candidateId}
                className={cn(
                  "flex w-full flex-col justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-sm transition hover:border-emerald-300 dark:border-white/10 dark:bg-[#1d1f21] dark:hover:border-emerald-500/40",
                  layout === "default" && "sm:w-[calc(50%-0.5rem)]",
                )}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenRequest(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenRequest(item);
                    }
                  }}
                  className="flex cursor-pointer items-start gap-3 text-left"
                >
                  <Avatar className="h-10 w-10 shrink-0 rounded-xl">
                    <AvatarImage
                      src={item.imageUrl || item.clientPhotoUrl || undefined}
                      alt={item.clientName}
                      className="object-cover"
                    />
                    <AvatarFallback className="rounded-xl bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">
                      {personInitials(item.clientName)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                        {item.clientName}
                      </span>
                      {item.clientVerified ? (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 text-sky-500"
                          aria-label="Verified"
                        />
                      ) : null}
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold",
                          item.matchSource === "semantic_only"
                            ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"
                            : item.matchSource === "hybrid"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
                        )}
                      >
                        {matchBadgeLabel(item.matchSource)}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                      {item.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.distanceKm !== null ? (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3" />
                          {item.distanceKm} km
                        </span>
                      ) : item.locationCity ? (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3" />
                          {item.locationCity}
                        </span>
                      ) : null}
                      {item.whenTimeframe ? (
                        <span className="capitalize">
                          {item.whenTimeframe.replace(/_/g, " ")}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-white/5">
                  <button
                    type="button"
                    disabled={isAccepted || isBusy}
                    onClick={() => void handleICanHelp(item)}
                    className={cn(
                      "inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition active:scale-[0.98]",
                      isAccepted
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                        : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200",
                    )}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isAccepted ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Offered to help
                      </>
                    ) : (
                      "I can help"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenRequest(item)}
                    className="inline-flex h-8 items-center justify-center rounded-full border border-zinc-200 bg-transparent px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
                  >
                    View
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
