import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2, PanelRightClose, PlayCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeedPost } from "@/components/profile/ProfilePostsFeed";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import {
  OTHER_HELP_SUBCATEGORY_UI,
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
} from "@/lib/discoverCategoryTileIcons";
import { canonicalJobServiceType } from "@/lib/serviceCategories";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { linkedJobRequestIdFromPost } from "@/lib/createJobFromRequestHelpCompose";
import { isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type PanelItem = {
  id: string;
  source: "post" | "job_request";
  postTypeId: string;
  title: string;
  createdAt: string;
  mediaType: "image" | "video" | null;
  thumbUrl: string | null;
  isCategoryImage: boolean;
  linkedJobRequestId?: string | null;
};

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Member";
}

const authorPostsAsideClass =
  "flex h-full min-h-0 w-[196px] lg:w-[228px] xl:w-[260px] shrink-0 flex-col self-stretch overflow-hidden border-s border-zinc-200/80 bg-white transition-[width] duration-200 dark:border-white/[0.08] dark:bg-[#101214]";

/** Holds the right column while the post detail is still loading. */
export function AuthorPostsSidePanelSkeleton({
  onCollapse,
}: {
  onCollapse?: () => void;
}) {
  return (
    <aside className={authorPostsAsideClass} aria-hidden>
      <div className="min-h-0 flex-1 space-y-3 xl:space-y-3.5 overflow-hidden px-2.5 xl:px-3 pt-[calc(env(safe-area-inset-top,0px)+18px)]">
        <header className="flex items-center justify-between gap-2 pb-0.5">
          <Skeleton className="h-5 w-32" />
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Hide panel"
            >
              <PanelRightClose className="h-4 w-4 rtl-flip-icon" />
            </button>
          ) : null}
        </header>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="aspect-[16/10] w-full rounded-2xl" />
        ))}
      </div>
    </aside>
  );
}

function relativeDate(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
  if (days === 0) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day");
  if (days < 7) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(date);
}

function metaString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function detailsRecord(details: unknown): Record<string, unknown> | null {
  if (!details) return null;
  if (typeof details === "string") {
    try {
      const parsed = JSON.parse(details) as unknown;
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof details === "object" ? (details as Record<string, unknown>) : null;
}

function categoryIdFromPostMeta(
  postTypeId: string,
  meta: Record<string, unknown> | null | undefined,
  customCategory: string | null | undefined,
): string | null {
  if (typeof meta?.service === "string" && meta.service.trim()) return meta.service.trim();
  if (typeof meta?.category === "string" && meta.category.trim()) return meta.category.trim();
  if (typeof meta?.custom_category === "string" && meta.custom_category.trim()) {
    return meta.custom_category.trim();
  }
  if (customCategory?.trim()) return customCategory.trim();
  if (postTypeId === "event") return "event_help";
  if (postTypeId === "community") return "other_help";
  return postTypeId || null;
}

/** Other-help subcategory id, so the side panel can show that icon instead of the generic Other image. */
function otherSubcategoryId(
  ...values: Array<string | null | undefined>
): string | null {
  for (const value of values) {
    const id = value?.trim().toLowerCase();
    if (id && OTHER_HELP_SUBCATEGORY_UI[id]) return id;
  }
  return null;
}

function requestThumb(row: DiscoverOpenHelpRequestRow): {
  url: string;
  isCategoryImage: boolean;
} {
  const details = detailsRecord(row.service_details);
  const categoryId = canonicalJobServiceType(row.service_type, details);
  const subcategory = otherSubcategoryId(
    helpCategoryIdFromServiceDetails(details),
    row.service_type,
  );
  const fromImages = details ? jobRequestImageUrls(details)[0] : null;
  if (fromImages) return { url: fromImages, isCategoryImage: false };
  if (categoryId && categoryId !== "other_help") {
    return { url: categoryIllustrationSrc(categoryId), isCategoryImage: true };
  }
  if (subcategory) {
    return { url: categoryIllustrationSrc(subcategory), isCategoryImage: true };
  }
  return { url: categoryIllustrationSrc(categoryId || row.service_type), isCategoryImage: true };
}

export function AuthorPostsSidePanel({
  post,
  selectedKey,
  onCollapse,
}: {
  post: FeedPost;
  selectedKey?: string | null;
  onCollapse?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const authorId = post.author_id;
  const authorName = post.author?.full_name?.trim() || t("common.member", { defaultValue: "Member" });

  const { data: items = [], isPending } = useQuery({
    queryKey: ["post-detail-author-posts", authorId],
    staleTime: 60_000,
    queryFn: async (): Promise<PanelItem[]> => {
      const [profilePostsResult, requestsResult] = await Promise.all([
        supabase
          .from("profile_posts")
          .select(
            "id, caption, created_at, post_type_id, ai_generated_copy, media_type, storage_path, post_metadata, custom_category",
          )
          .eq("author_id", authorId)
          .order("created_at", { ascending: false })
          .limit(60),
        supabase.rpc("get_discover_open_help_requests", { p_limit: 200 }),
      ]);
      if (profilePostsResult.error) throw profilePostsResult.error;
      if (requestsResult.error) throw requestsResult.error;

      const profileItems: PanelItem[] = (profilePostsResult.data ?? []).map((row) => {
        const copy = row.ai_generated_copy as { title?: string } | null;
        const storagePath =
          typeof row.storage_path === "string" && row.storage_path.trim()
            ? row.storage_path.trim()
            : null;
        const mediaType =
          row.media_type === "video" || row.media_type === "image"
            ? row.media_type
            : storagePath
              ? "image"
              : null;
        const postTypeId = String(row.post_type_id || "community");
        const meta =
          row.post_metadata && typeof row.post_metadata === "object"
            ? (row.post_metadata as Record<string, unknown>)
            : null;
        const linkedJobRequestId = linkedJobRequestIdFromPost({
          source: "post",
          id: String(row.id),
          post_type_id: postTypeId,
          post_metadata: meta,
        });
        const customCategory =
          typeof row.custom_category === "string" ? row.custom_category : null;
        const categoryId = categoryIdFromPostMeta(postTypeId, meta, customCategory);
        const subcategory = otherSubcategoryId(
          metaString(meta?.other_type),
          metaString(meta?.subcategory),
          metaString(meta?.custom_category),
          customCategory,
        );
        return {
          id: String(row.id),
          source: "post" as const,
          postTypeId,
          linkedJobRequestId,
          title:
            String(row.caption || "").trim() ||
            copy?.title?.trim() ||
            t("feed.postType.community", { defaultValue: "Community" }),
          createdAt: String(row.created_at),
          mediaType,
          thumbUrl: storagePath
            ? publicProfileMediaPublicUrl(storagePath)
            : categoryIllustrationSrc(subcategory || categoryId),
          isCategoryImage: !storagePath,
        };
      });
      const requestItems: PanelItem[] = ((requestsResult.data ?? []) as DiscoverOpenHelpRequestRow[])
        .filter((row) => row.client_id === authorId)
        .map((row) => {
          const thumb = requestThumb(row);
          return {
            id: row.id,
            source: "job_request" as const,
            postTypeId: "request_help",
            linkedJobRequestId: row.id,
            title:
              String(row.notes || "").trim() ||
              t("feed.postType.request_help", { defaultValue: "Request" }),
            createdAt: String(row.created_at || ""),
            mediaType: null,
            thumbUrl: thumb.url,
            isCategoryImage: thumb.isCategoryImage,
          };
        });

      const merged = [...profileItems, ...requestItems];
      const jobRequestIds = new Set(
        merged.filter((item) => item.source === "job_request").map((item) => item.id),
      );
      return merged
        .filter((item, index, all) => {
          if (
            item.source === "post" &&
            item.linkedJobRequestId &&
            jobRequestIds.has(item.linkedJobRequestId)
          ) {
            return false;
          }
          return (
            all.findIndex(
              (candidate) => candidate.id === item.id && candidate.source === item.source,
            ) === index
          );
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
  });

  const currentKey = selectedKey || `${post.source}:${post.id}`;
  const otherItems = items.filter((item) => {
    if (`${item.source}:${item.id}` === currentKey) return false;
    if (
      post.source === "job_request" &&
      item.linkedJobRequestId === post.id
    ) {
      return false;
    }
    if (
      post.source === "post" &&
      item.source === "job_request" &&
      post.post_metadata &&
      typeof post.post_metadata === "object" &&
      String((post.post_metadata as { job_request_id?: unknown }).job_request_id ?? "") ===
        item.id
    ) {
      return false;
    }
    return true;
  });

  if (!isPending && otherItems.length === 0) return null;

  return (
    <aside className={authorPostsAsideClass}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 xl:px-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] pt-[calc(env(safe-area-inset-top,0px)+18px)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <header className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-[15px] xl:text-[17px] font-extrabold tracking-[-0.3px] text-zinc-900 dark:text-zinc-50">
            {t("postDetailPanel.moreBy", {
              name: firstName(authorName),
              defaultValue: `More by ${firstName(authorName)}`,
            })}
          </h2>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label={t("feed.sidePanel.close", { defaultValue: "Hide panel" })}
            >
              <PanelRightClose className="h-4 w-4 rtl-flip-icon" />
            </button>
          ) : null}
        </header>
        {isPending ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-zinc-500">
            {t("postDetailPanel.empty", { defaultValue: "No posts yet" })}
          </p>
        ) : (
          <div className="space-y-3 xl:space-y-4">
            {otherItems.map((item) => {
              const selected = currentKey === `${item.source}:${item.id}`;
              return (
                <button
                  key={`${item.source}:${item.id}`}
                  type="button"
                  disabled={selected}
                  onClick={() =>
                    navigate(
                      item.source === "job_request"
                        ? isolatedOpenRequestPath(item.id)
                        : `/offers/${item.id}`,
                    )
                  }
                  className="group flex w-full flex-col bg-transparent p-0 text-start"
                >
                  <span
                    className={cn(
                      "relative block aspect-[16/10] w-full shrink-0 overflow-hidden rounded-2xl bg-zinc-100 shadow-sm ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:ring-white/[0.08]",
                      selected && "ring-2 ring-orange-500 dark:ring-orange-500",
                    )}
                  >
                    {item.mediaType === "video" && item.thumbUrl ? (
                      <>
                        <video
                          src={item.thumbUrl}
                          className="absolute inset-0 h-full w-full bg-zinc-900 object-contain"
                          muted
                          playsInline
                          preload="metadata"
                        />
                        <span className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center bg-black/20 pb-8">
                          <PlayCircle
                            className="h-7 w-7 text-white drop-shadow"
                            strokeWidth={2.1}
                            aria-hidden
                          />
                        </span>
                      </>
                    ) : item.isCategoryImage ? (
                      <img
                        src={
                          item.thumbUrl ||
                          categoryIllustrationSrc("other_help")
                        }
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <>
                        <img
                          src={
                            item.thumbUrl ||
                            categoryIllustrationSrc("other_help")
                          }
                          alt=""
                          aria-hidden
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-md"
                        />
                        <img
                          src={
                            item.thumbUrl ||
                            categoryIllustrationSrc("other_help")
                          }
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="relative z-[1] h-full w-full object-contain"
                        />
                      </>
                    )}
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[44%] bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                    />
                    <span className="absolute end-2.5 top-2.5 z-10 flex max-w-[calc(100%-1.25rem)] items-center gap-1">
                      {selected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-2 py-0.5 text-[10.5px] font-bold text-white shadow-sm">
                          <Eye className="h-3 w-3" />{" "}
                          {t("postDetailPanel.viewing", { defaultValue: "Viewing" })}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[10.5px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md shadow-sm">
                        {t(`feed.postType.${item.postTypeId}`, {
                          defaultValue: item.postTypeId,
                        })}
                      </span>
                    </span>
                    <span className="absolute inset-x-0 bottom-0 z-10 flex min-w-0 flex-col gap-0.5 px-3 pb-1.5 pt-2">
                      <span className="line-clamp-2 text-[12.5px] xl:text-[13.5px] font-bold leading-[1.2] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                        {item.title}
                      </span>
                      {selected ? null : (
                        <span className="text-[11px] font-medium leading-none text-white/85 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                          {relativeDate(item.createdAt, i18n.language)}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
