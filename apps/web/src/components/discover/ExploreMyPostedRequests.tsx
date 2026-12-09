import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { MessageSquare, MoreHorizontal, Pencil, Share2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  NEARBY_LISTING_BODY,
  NEARBY_LISTING_CARD,
  NEARBY_LISTING_GRID,
  NEARBY_LISTING_IMAGE,
  NEARBY_LISTING_MENU,
} from "@/components/jobs/jobCardSharedClasses";
import { categoryIllustrationSrc, helpCategoryIdFromServiceDetails } from "@/lib/discoverCategoryTileIcons";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useFreelancerRequests } from "@/hooks/data/useFreelancerRequests";
import { ListingPageSkeleton } from "@/components/loading/PageSkeletons";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import {
  feedCategoryLabel,
  feedLocationDisplayLabel,
} from "@/lib/globalFeedPostUi";
import {
  listingCityPart,
  listingUserNotes,
  listingWhenLabel,
  localizedListingTitle,
} from "@/lib/localizedListingCopy";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { canonicalJobServiceType } from "@/lib/serviceCategories";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import { openHelpRequestTitle } from "@/lib/openHelpRequestDisplay";
import { editOpenRequestPath } from "@/lib/editPostPaths";
import {
  buildJobRequestSharePayload,
} from "@/lib/jobRequestShare";
import {
  copyTextToClipboard,
  isTouchMobileShareEnvironment,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { useToast } from "@/components/ui/toast";

type MyRequestJob = {
  id: string;
  service_type?: string | null;
  location_city?: string | null;
  created_at: string;
  notes?: string | null;
  service_details?: Record<string, unknown> | null;
  ai_generated_copy?: unknown;
  when_timeframe?: string | null;
  custom_when_at?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_rate_type?: string | null;
  acceptedCount?: number;
};

const MY_REQUESTS_LIST_GRID_MODAL =
  "grid grid-cols-1 items-stretch gap-5 md:grid-cols-2";

/**
 * Explore → **My requests**: open client job requests with elapsed timer + accepted-helper count.
 * Card chrome matches Offers / Requests near you on desktop.
 */
export function ExploreMyPostedRequests({
  variant = "page",
}: {
  /** `"modal"` — 2 columns on desktop (discover home sheet). */
  variant?: "page" | "modal";
}) {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { data, isLoading } = useFreelancerRequests(user?.id);
  const jobs = (data?.myOpenRequests ?? []) as MyRequestJob[];
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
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
    if (jobs.length === 0) return;
    async function fetchCounts() {
      const jobIds = jobs.map((j) => j.id);
      const { data: comments } = await supabase
        .from("job_request_comments")
        .select("job_request_id");

      if (comments) {
        const counts: Record<string, number> = {};
        for (const c of comments) {
          if (jobIds.includes(c.job_request_id)) {
            counts[c.job_request_id] = (counts[c.job_request_id] || 0) + 1;
          }
        }
        setCommentCounts(counts);
      }
    }
    fetchCounts();
  }, [jobs]);

  const shareRequest = async (
    job: MyRequestJob,
    title: string,
    notes: string,
    imageUrl?: string | null,
  ) => {
    const payload = buildJobRequestSharePayload({
      jobId: job.id,
      authorName: profile?.full_name,
      caption: notes,
      title,
      body: notes,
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
          eyebrow: t("share.requestEyebrow", { defaultValue: "Request" }),
          title,
          subtitle: notes,
        },
      });
      if (copied) {
        addToast({
          title: "Link copied",
          description: "Paste anywhere to share this request.",
          variant: "success",
        });
      }
    }
  };

  if (!user?.id) return null;

  const gridClass =
    variant === "modal" ? MY_REQUESTS_LIST_GRID_MODAL : NEARBY_LISTING_GRID;

  return (
    <section className="space-y-4" aria-label="Your posted requests for help">
      {isLoading ? (
        <ListingPageSkeleton
          count={variant === "modal" ? 4 : 6}
          stacked
          gridClassName={gridClass}
        />
      ) : jobs.length === 0 ? (
        <div className="rounded-[20px] border-0 bg-zinc-50 px-4 py-10 text-center shadow-sm dark:bg-zinc-900/50">
          <p className="text-lg font-bold text-foreground">
            No open requests
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Post a request for help to see it here with a live timer and how
            many helpers accepted.
          </p>
          {profile?.role === "client" || profile?.role === "freelancer" ? (
            <Link
              to="/client/create?postType=request_help"
              className="mt-5 inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
            >
              Post a request
            </Link>
          ) : null}
        </div>
      ) : (
        <div className={gridClass}>
          {jobs.map((job) => {
            const accepted =
              typeof job.acceptedCount === "number" ? job.acceptedCount : 0;
            const comments = commentCounts[job.id] ?? 0;
            const categoryId = canonicalJobServiceType(
              job.service_type,
              job.service_details,
            );
            const detailsHint = helpCategoryIdFromServiceDetails(
              job.service_details,
            );
            const category = feedCategoryLabel(t, categoryId, detailsHint);
            const generatedCopy = parseGeneratedPostCopy(job.ai_generated_copy);
            const freeText = listingUserNotes(
              null,
              generatedCopy?.short_text,
              generatedCopy?.title,
              job.notes,
            )
              .replace(/\s+/g, " ")
              .trim();
            const location = feedLocationDisplayLabel(
              t,
              listingCityPart(job.location_city),
            );
            const listingTitle = (
              localizedListingTitle(t, {
                kind: "request",
                categoryLabel: category,
                when: listingWhenLabel(t, job.when_timeframe, job.custom_when_at),
                location,
              }) || openHelpRequestTitle(job, t)
            )
              .replace(/\s+/g, " ")
              .trim();
            const notesToShow =
              freeText &&
              freeText.toLocaleLowerCase() !== listingTitle.toLocaleLowerCase()
                ? freeText
                : "";
            const image =
              jobRequestImageUrls(job.service_details ?? null)[0] ||
              categoryIllustrationSrc(categoryId, detailsHint, job.notes);
            const timeAgo = formatDistanceToNow(new Date(job.created_at), {
              addSuffix: true,
              locale: dateFnsLocaleFor(i18n.language),
            });

            return (
              <div
                key={job.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/client/jobs/${job.id}/live`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    navigate(`/client/jobs/${job.id}/live`);
                  }
                }}
                className={cn(
                  NEARBY_LISTING_CARD,
                  "overflow-visible",
                  "focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                )}
              >
                <div className={cn(NEARBY_LISTING_IMAGE, "rounded-s-[20px] md:rounded-s-none md:rounded-t-[20px]")}>
                  <img
                    src={image}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 md:group-hover:scale-[1.04]"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-[2] hidden items-center justify-end gap-1.5 md:flex">
                    {comments > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900/70 px-2.5 py-1.5 text-[12px] font-bold leading-none text-white shadow-sm backdrop-blur-md">
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                        {comments}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "inline-flex rounded-full px-3.5 py-1.5 text-[16px] font-bold leading-none text-white shadow-md",
                        accepted > 0 ? "bg-emerald-600" : "bg-zinc-500",
                      )}
                    >
                      {accepted} accepted
                    </span>
                  </div>
                </div>

                <div className={NEARBY_LISTING_BODY}>
                  {accepted > 0 ? (
                    <span className="mb-1 inline-flex w-fit rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-800 md:hidden dark:text-emerald-300">
                      {accepted} accepted
                    </span>
                  ) : null}
                  <p className="mt-0.5 line-clamp-2 w-full break-normal text-[15px] font-bold leading-snug text-zinc-900 [overflow-wrap:normal] [word-break:normal] dark:text-white md:text-[16px]">
                    {listingTitle}
                  </p>
                  {notesToShow ? (
                    <p className="mt-0.5 line-clamp-2 w-full break-normal text-[13px] font-medium leading-snug text-zinc-700 dark:text-zinc-300 md:text-[14px]">
                      {notesToShow}
                    </p>
                  ) : null}
                  {category ? (
                    <p className="mt-1 truncate text-[12px] font-semibold text-zinc-600 dark:text-zinc-400 md:mt-1.5 md:w-fit md:max-w-full md:rounded-full md:bg-zinc-100 md:px-2.5 md:py-1 md:font-semibold md:text-zinc-700 dark:md:bg-zinc-800 dark:md:text-zinc-300">
                      {category}
                    </p>
                  ) : null}
                  <p className="mt-0.5 truncate text-[12px] font-medium text-zinc-500 dark:text-zinc-400 md:text-[13px]">
                    {[location, timeAgo].filter(Boolean).join(" · ")}
                  </p>
                </div>

                <div className={NEARBY_LISTING_MENU}>
                  <button
                    type="button"
                    aria-label="Request options"
                    aria-expanded={openMenuId === job.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenMenuId((current) => (current === job.id ? null : job.id));
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200/90 bg-zinc-50 text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.96] dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden />
                  </button>
                  {openMenuId === job.id ? (
                    <div
                      onClick={(event) => event.stopPropagation()}
                      onMouseDown={(event) => event.stopPropagation()}
                      className="absolute bottom-full end-0 z-30 mb-1.5 w-44 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          void shareRequest(job, listingTitle, notesToShow || freeText, image);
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
                          navigate(editOpenRequestPath(job.id));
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
