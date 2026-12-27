import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { communityFeedScrollState } from "@/lib/communityFeedNav";
import { GLOBAL_POSTS_PATH, isolatedOfferPostPath } from "@/lib/profilePostShare";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import {
  BadgeCheck,
  Bookmark,
  Briefcase,
  CalendarDays,
  Flame,
  Heart,
  MessageCircle,
  MessageSquareText,
  MessagesSquare,
  PlayCircle,
  Star,
  UserCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDiscoverSidePostsLive } from "@/hooks/useCommunityPostsLive";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { publicProfileMediaUrl } from "@/lib/publicProfileMedia";
import { avatarUrl } from "@/lib/imageTransform";
import { getServiceCategoryImage } from "@/lib/serviceCategories";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import { bidirectionalTextProps } from "@/lib/textDirection";

type FavoritePostAuthor = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  is_verified: boolean | null;
  average_rating?: number | null;
  total_ratings?: number | null;
};

type FavoritePostRow = {
  id: string;
  author_id: string;
  caption: string | null;
  media_type: "image" | "video" | null;
  storage_path: string | null;
  post_type_id?: string | null;
  custom_category?: string | null;
  post_metadata?: {
    category?: string | null;
    service?: string | null;
    custom_category?: string | null;
    other_type?: string | null;
  } | null;
  created_at: string;
  like_count?: number;
  comment_count?: number;
  author: FavoritePostAuthor | null;
};

/** Side panel width at each desktop breakpoint (visible from md / 768px). */
export const FAVORITES_SIDE_PANEL_WIDTH_CLASS =
  "md:w-[340px] lg:w-[380px] xl:w-[440px] 2xl:w-[500px]";

/** Matches fixed panel width + right inset so feed header filters do not sit under the panel. */
export const FAVORITES_SIDE_PANEL_RESERVE_CLASS =
  "md:max-w-[calc(100%-356px)] lg:max-w-[calc(100%-396px)] xl:max-w-[calc(100%-456px)] 2xl:max-w-[calc(100%-516px)]";

/** Fixed panel offset: slightly below app nav for a small gap from the feed header. */
export const FAVORITES_SIDE_PANEL_FIXED_TOP_CLASS = "md:top-[4.75rem]";

export const FAVORITES_SIDE_PANEL_FIXED_MAX_H_CLASS =
  "md:max-h-[calc(100vh-4.75rem)]";

const SIDE_PANEL_THUMB_CLASS =
  "h-[84px] w-[118px] lg:h-[96px] lg:w-[144px] xl:h-[112px] xl:w-[168px] 2xl:h-[124px] 2xl:w-[188px]";

const SIDE_PANEL_SECTION_TITLE_CLASS =
  "min-w-0 text-[13px] font-black uppercase leading-tight tracking-wide text-zinc-700 dark:text-zinc-200 lg:text-[14px] xl:text-[15px]";

const SIDE_PANEL_SECTION_CLASS = "mb-4 last:mb-0";

const SIDE_PANEL_SECTION_HEADER_CLASS =
  "sticky top-0 z-[2] -mx-3 mb-1.5 flex items-center justify-between gap-2 bg-white px-3 py-3 dark:bg-[#09090b]";

const SIDE_PANEL_PAGE_HEADER_CLASS =
  "sticky top-0 z-[1] mb-1.5 flex items-center justify-between gap-2 bg-white px-1 py-1.5 dark:bg-[#101214]";

const SIDE_PANEL_POSTS_LIST_CLASS = "space-y-1.5";

function categoryIdFromSidePanelPost(post: FavoritePostRow): string | null {
  const meta = post.post_metadata;
  if (!meta) return null;
  if (post.post_type_id === "request_help") return meta.category ?? null;
  if (post.post_type_id === "offer_service") return meta.service ?? null;
  return null;
}

const TEXT_POST_GRADIENTS = [
  "from-violet-600 via-purple-600 to-indigo-700",
  "from-orange-500 via-amber-500 to-rose-500",
  "from-emerald-500 via-teal-600 to-cyan-700",
  "from-sky-500 via-blue-600 to-indigo-600",
  "from-rose-500 via-pink-600 to-fuchsia-700",
  "from-amber-500 via-orange-600 to-red-600",
  "from-teal-500 via-emerald-600 to-green-700",
  "from-indigo-500 via-blue-600 to-violet-700",
];

function textPostGradientForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return TEXT_POST_GRADIENTS[hash % TEXT_POST_GRADIENTS.length]!;
}

function sidePanelThumbUrl(post: FavoritePostRow): string | null {
  const path = post.storage_path?.trim();
  // Side-panel thumbs are ~190px wide. A small WebP loads far faster than the original file.
  if (path && post.media_type !== "video") {
    return publicProfileMediaUrl(path, {
      width: 384,
      height: 256,
      quality: 68,
      resize: "cover",
    });
  }
  // Community & event text-only posts render a designed gradient + icon instead of a repeated stock photo.
  if (post.post_type_id === "community" || post.post_type_id === "event") {
    return null;
  }
  const meta = post.post_metadata;
  const primary = categoryIdFromSidePanelPost(post);
  const sub =
    (typeof meta?.custom_category === "string" && meta.custom_category.trim()) ||
    (typeof meta?.other_type === "string" && meta.other_type.trim()) ||
    (typeof post.custom_category === "string" && post.custom_category.trim()) ||
    null;
  return categoryIllustrationSrc(primary, sub) || getServiceCategoryImage(primary);
}

async function fetchAuthorMap(
  authorIds: string[],
): Promise<Map<string, FavoritePostAuthor>> {
  if (authorIds.length === 0) return new Map();
  const { data: profs, error } = await supabase
    .from("profiles")
    .select("id, full_name, photo_url, is_verified, average_rating, total_ratings")
    .in("id", authorIds);
  if (error) throw error;
  return new Map<string, FavoritePostAuthor>(
    (profs ?? []).map((p: Record<string, unknown>) => [
      p.id as string,
      {
        id: p.id as string,
        full_name: (p.full_name as string | null) ?? null,
        photo_url: (p.photo_url as string | null) ?? null,
        is_verified: (p.is_verified as boolean | null) ?? null,
        average_rating:
          typeof p.average_rating === "number" ? p.average_rating : null,
        total_ratings:
          typeof p.total_ratings === "number" ? p.total_ratings : null,
      },
    ]),
  );
}

function useFavoritesPosts(
  userId: string | undefined,
  postTypeIds?: string[] | null,
) {
  return useQuery({
    queryKey: ["discover-favorites-side-posts", userId ?? null, postTypeIds ?? null],
    enabled: !!userId,
    staleTime: 0,
    queryFn: async (): Promise<FavoritePostRow[]> => {
      if (!userId) return [];

      const { data: favs, error: favErr } = await supabase
        .from("profile_favorites")
        .select("favorite_user_id")
        .eq("user_id", userId);
      if (favErr) throw favErr;
      const authorIds = (favs ?? []).map(
        (r: { favorite_user_id: string }) => r.favorite_user_id,
      );
      if (authorIds.length === 0) return [];

      let postsQuery = supabase
        .from("profile_posts")
        .select(
          "id, author_id, caption, media_type, storage_path, created_at, post_type_id, post_metadata",
        )
        .in("author_id", authorIds)
        .order("created_at", { ascending: false })
        .limit(20);
      if (postTypeIds?.length) {
        postsQuery = postsQuery.in("post_type_id", postTypeIds);
      }
      const { data: postsData, error: postsErr } = await postsQuery;
      if (postsErr) throw postsErr;

      const posts = (postsData ?? []) as Array<{
        id: string;
        author_id: string;
        caption: string | null;
        media_type: "image" | "video" | null;
        storage_path: string | null;
        post_type_id?: string | null;
        post_metadata?: FavoritePostRow["post_metadata"];
        created_at: string;
      }>;
      if (posts.length === 0) return [];

      const byAuthor = await fetchAuthorMap([
        ...new Set(posts.map((p) => p.author_id)),
      ]);

      return posts.map<FavoritePostRow>((p) => ({
        id: p.id,
        author_id: p.author_id,
        caption: p.caption,
        media_type: p.media_type,
        storage_path: p.storage_path,
        post_type_id: p.post_type_id,
        post_metadata: p.post_metadata,
        created_at: p.created_at,
        author: byAuthor.get(p.author_id) ?? null,
      }));
    },
  });
}

function useMostLikedPosts(postTypeIds?: string[] | null) {
  return useQuery({
    queryKey: ["discover-most-liked-side-posts", postTypeIds ?? null],
    staleTime: 0,
    queryFn: async (): Promise<FavoritePostRow[]> => {
      // Aggregate the latest likes to build a "popular right now" set.
      // 1000 most recent like events is more than enough to surface the top posts
      // without needing a dedicated server-side aggregate.
      const { data: likes, error: likesErr } = await supabase
        .from("profile_post_likes")
        .select("post_id, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (likesErr) throw likesErr;

      const counts = new Map<string, number>();
      for (const row of likes ?? []) {
        const id = (row as { post_id: string }).post_id;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const topIds = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([id]) => id);
      if (topIds.length === 0) return [];

      const { data: postsData, error: postsErr } = await supabase
        .from("profile_posts")
        .select(
          "id, author_id, caption, media_type, storage_path, created_at, post_type_id, post_metadata",
        )
        .in("id", topIds);
      if (postsErr) throw postsErr;
      let posts = (postsData ?? []) as Array<{
        id: string;
        author_id: string;
        caption: string | null;
        media_type: "image" | "video" | null;
        storage_path: string | null;
        created_at: string;
        post_type_id?: string | null;
        post_metadata?: FavoritePostRow["post_metadata"];
      }>;
      if (postTypeIds?.length) {
        posts = posts.filter(
          (p) => p.post_type_id != null && postTypeIds.includes(p.post_type_id),
        );
      }
      if (posts.length === 0) return [];

      const byAuthor = await fetchAuthorMap([
        ...new Set(posts.map((p) => p.author_id)),
      ]);

      const postById = new Map(posts.map((p) => [p.id, p] as const));
      // Preserve the count-ranked order from `topIds`.
      const ordered = topIds
        .map((id) => postById.get(id))
        .filter((p): p is (typeof posts)[number] => Boolean(p));

      return ordered.map<FavoritePostRow>((p) => ({
        id: p.id,
        author_id: p.author_id,
        caption: p.caption,
        media_type: p.media_type,
        storage_path: p.storage_path,
        post_type_id: p.post_type_id,
        post_metadata: p.post_metadata,
        created_at: p.created_at,
        like_count: counts.get(p.id) ?? 0,
        author: byAuthor.get(p.author_id) ?? null,
      }));
    },
  });
}

function useMostCommentedPosts(postTypeIds?: string[] | null) {
  return useQuery({
    queryKey: ["discover-most-commented-side-posts", postTypeIds ?? null],
    staleTime: 0,
    queryFn: async (): Promise<FavoritePostRow[]> => {
      // Aggregate the latest comments to surface the most-discussed posts.
      const { data: comments, error: commentsErr } = await supabase
        .from("profile_post_comments")
        .select("post_id, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (commentsErr) throw commentsErr;

      const counts = new Map<string, number>();
      for (const row of comments ?? []) {
        const id = (row as { post_id: string }).post_id;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const topIds = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([id]) => id);
      if (topIds.length === 0) return [];

      const { data: postsData, error: postsErr } = await supabase
        .from("profile_posts")
        .select(
          "id, author_id, caption, media_type, storage_path, created_at, post_type_id, post_metadata",
        )
        .in("id", topIds);
      if (postsErr) throw postsErr;
      let posts = (postsData ?? []) as Array<{
        id: string;
        author_id: string;
        caption: string | null;
        media_type: "image" | "video" | null;
        storage_path: string | null;
        created_at: string;
        post_type_id?: string | null;
        post_metadata?: FavoritePostRow["post_metadata"];
      }>;
      if (postTypeIds?.length) {
        posts = posts.filter(
          (p) => p.post_type_id != null && postTypeIds.includes(p.post_type_id),
        );
      }
      if (posts.length === 0) return [];

      const byAuthor = await fetchAuthorMap([
        ...new Set(posts.map((p) => p.author_id)),
      ]);

      const postById = new Map(posts.map((p) => [p.id, p] as const));
      const ordered = topIds
        .map((id) => postById.get(id))
        .filter((p): p is (typeof posts)[number] => Boolean(p));

      return ordered.map<FavoritePostRow>((p) => ({
        id: p.id,
        author_id: p.author_id,
        caption: p.caption,
        media_type: p.media_type,
        storage_path: p.storage_path,
        post_type_id: p.post_type_id,
        post_metadata: p.post_metadata,
        created_at: p.created_at,
        comment_count: counts.get(p.id) ?? 0,
        author: byAuthor.get(p.author_id) ?? null,
      }));
    },
  });
}

function useMyOwnPosts(
  userId: string | undefined,
  postTypeIds?: string[] | null,
) {
  return useQuery({
    queryKey: ["discover-my-own-side-posts", userId ?? null, postTypeIds ?? null],
    enabled: !!userId,
    staleTime: 0,
    queryFn: async (): Promise<FavoritePostRow[]> => {
      if (!userId) return [];

      let postsQuery = supabase
        .from("profile_posts")
        .select(
          "id, author_id, caption, media_type, storage_path, created_at, post_type_id, post_metadata",
        )
        .eq("author_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (postTypeIds?.length) {
        postsQuery = postsQuery.in("post_type_id", postTypeIds);
      }
      const { data: postsData, error: postsErr } = await postsQuery;
      if (postsErr) throw postsErr;

      const posts = (postsData ?? []) as Array<{
        id: string;
        author_id: string;
        caption: string | null;
        media_type: "image" | "video" | null;
        storage_path: string | null;
        post_type_id?: string | null;
        post_metadata?: FavoritePostRow["post_metadata"];
        created_at: string;
      }>;
      if (posts.length === 0) return [];

      // Only one author here (the current user), but reuse the helper for consistency.
      const byAuthor = await fetchAuthorMap([userId]);

      return posts.map<FavoritePostRow>((p) => ({
        id: p.id,
        author_id: p.author_id,
        caption: p.caption,
        media_type: p.media_type,
        storage_path: p.storage_path,
        post_type_id: p.post_type_id,
        post_metadata: p.post_metadata,
        created_at: p.created_at,
        author: byAuthor.get(p.author_id) ?? null,
      }));
    },
  });
}

function ThumbCard({
  post,
  onOpen,
  showLikeCount,
  showCommentCount,
  liftOnHover = false,
}: {
  post: FavoritePostRow;
  onOpen: () => void;
  showLikeCount?: boolean;
  showCommentCount?: boolean;
  /** Guest feed: light-mode card lifts off the white page. */
  liftOnHover?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const author = post.author;
  const authorName = author?.full_name?.trim() || t("feed.sidePanel.member");
  const hasMedia = Boolean(post.storage_path);
  const thumb = sidePanelThumbUrl(post);
  const isVideo = hasMedia && post.media_type === "video";
  const rawCaption = post.caption?.trim() || "";
  const translation = useContentTranslation({
    contentKind: "profile_post",
    contentId: post.id,
    title: null,
    body: rawCaption || null,
    enabled: Boolean(rawCaption),
    autoTranslate: true,
  });
  const caption =
    translation.displayBody?.trim() || rawCaption || t("feed.sidePanel.viewPost");
  const captionLayout = bidirectionalTextProps(caption);
  const postedAgo = (() => {
    try {
      return formatDistanceToNow(new Date(post.created_at), {
        addSuffix: true,
        locale: dateFnsLocaleFor(i18n.language),
      });
    } catch {
      return "";
    }
  })();

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group flex w-full items-start gap-2 rounded-xl p-1.5 text-left transition-all duration-200",
        "lg:gap-3 lg:rounded-2xl lg:p-2",
        liftOnHover
          ? "hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_16px_36px_-16px_rgba(24,24,27,0.45)] hover:ring-1 hover:ring-black/[0.06] dark:hover:translate-y-0 dark:hover:bg-white/[0.05] dark:hover:shadow-none dark:hover:ring-white/10"
          : "hover:bg-zinc-100/70 dark:hover:bg-white/[0.04]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40",
      )}
      aria-label={t("feed.sidePanel.openAuthorsPost", { name: authorName })}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800 lg:rounded-xl",
          SIDE_PANEL_THUMB_CLASS,
        )}
      >
        {thumb ? (
          <img
            src={thumb}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-gradient-to-br text-white transition-transform duration-300 group-hover:scale-[1.04]",
              textPostGradientForId(post.id),
            )}
          >
            <div className="pointer-events-none absolute -end-4 -top-4 h-16 w-16 rounded-full bg-white/15 blur-md" />
            {post.post_type_id === "event" ? (
              <CalendarDays className="h-8 w-8 drop-shadow-sm" strokeWidth={2} aria-hidden />
            ) : (
              <MessageSquareText className="h-8 w-8 drop-shadow-sm" strokeWidth={2} aria-hidden />
            )}
          </div>
        )}
        {post.post_type_id === "offer_service" &&
        typeof author?.average_rating === "number" &&
        author.average_rating > 0 ? (
          <span className="pointer-events-none absolute start-1.5 top-1.5 z-[2] inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden />
            <span className="tabular-nums">{author.average_rating.toFixed(1)}</span>
            {typeof author.total_ratings === "number" && author.total_ratings > 0 ? (
              <span className="text-white/80">({author.total_ratings})</span>
            ) : null}
          </span>
        ) : null}
        {isVideo ? (
          <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center bg-black/15">
            <PlayCircle
              className="h-9 w-9 text-white drop-shadow-md"
              strokeWidth={2.25}
              aria-hidden
            />
          </div>
        ) : null}
        {showLikeCount && typeof post.like_count === "number" && post.like_count > 0 ? (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            <Heart className="h-3 w-3 fill-rose-400 text-rose-400" strokeWidth={0} aria-hidden />
            {post.like_count}
          </span>
        ) : null}
        {showCommentCount && typeof post.comment_count === "number" && post.comment_count > 0 ? (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            <MessageCircle className="h-3 w-3 fill-sky-400 text-sky-400" strokeWidth={0} aria-hidden />
            {post.comment_count}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 py-1">
        <p
          dir={captionLayout.dir}
          className={cn(
            "line-clamp-2 break-words text-[13px] font-bold leading-snug text-zinc-900 dark:text-white lg:text-[14px] xl:text-[16px]",
            captionLayout.className,
          )}
        >
          {caption}
        </p>
        <div className="mt-1.5 flex items-center gap-1.5 lg:mt-2 lg:gap-2">
          <Avatar className="h-5 w-5 shrink-0 lg:h-6 lg:w-6">
            <AvatarImage
              src={avatarUrl.sm(author?.photo_url) ?? undefined}
              alt=""
            />
            <AvatarFallback className="bg-zinc-200 text-[11px] font-black text-zinc-700 dark:bg-zinc-700 dark:text-white">
              {authorName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="inline-flex min-w-0 items-center gap-1 truncate text-[12px] font-semibold text-zinc-600 dark:text-zinc-300 lg:text-[13.5px] xl:text-[14px]">
            <span className="truncate">{authorName}</span>
            {author?.is_verified ? (
              <BadgeCheck
                className="h-4 w-4 shrink-0"
                fill="#0ea5e9"
                color="#ffffff"
                aria-label={t("feed.sidePanel.verified")}
              />
            ) : null}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 lg:mt-1 lg:text-[12.5px]">
          {postedAgo}
        </p>
      </div>
    </button>
  );
}

function ThumbSkeletonRow() {
  return (
    <div className="flex items-start gap-2 rounded-xl p-1.5 lg:gap-3.5 lg:rounded-2xl lg:p-2">
      <div
        className={cn(
          "shrink-0 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800 lg:rounded-xl",
          SIDE_PANEL_THUMB_CLASS,
        )}
      />
      <div className="flex-1 space-y-2.5 py-1">
        <div className="h-3.5 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-3 w-2/5 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Bookmark;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-200 bg-white/40 p-6 text-center dark:border-white/10 dark:bg-white/[0.02]">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange-500 dark:bg-orange-500/10 dark:text-orange-300">
        <Icon className="h-6 w-6" strokeWidth={2.5} aria-hidden />
      </div>
      <p className="text-[14px] font-bold text-zinc-700 dark:text-zinc-200">
        {title}
      </p>
      <p className="mt-1.5 text-[13px] text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
    </div>
  );
}

/**
 * YouTube-style sidebar for the discover community feed.
 *
 * Two stacked sections, same card style:
 *  1) "From your favorites" — latest posts by profiles the viewer favorited.
 *  2) "Most liked" — community-wide popular posts (ranked by recent likes).
 */
export function FavoritesPostsSidePanel({
  postTypeIds = null,
  fixed = false,
  embedded = false,
  flushWithPage = false,
  onPostOpen,
}: {
  postTypeIds?: string[] | null;
  /** Pin to viewport top-right; panel scrolls independently (community feed page). */
  fixed?: boolean;
  /** Fill a parent that already sets the panel width (guest community feed). */
  embedded?: boolean;
  /** Section labels sit on the page color instead of a white panel. */
  flushWithPage?: boolean;
  /** Focus a post in the community feed (pins to top without full page reload). */
  onPostOpen?: (postId: string) => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const panelAriaLabel = t("feed.sidePanel.ariaLabel");
  useDiscoverSidePostsLive(user?.id);
  const { data: favPosts, isLoading: favLoading } = useFavoritesPosts(
    user?.id,
    postTypeIds,
  );
  const { data: popularPosts, isLoading: popularLoading } =
    useMostLikedPosts(postTypeIds);
  const { data: commentedPosts, isLoading: commentedLoading } =
    useMostCommentedPosts(postTypeIds);
  const { data: myPosts, isLoading: myLoading } = useMyOwnPosts(
    user?.id,
    postTypeIds,
  );
  const offerLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const {
    data: offerPages,
    isLoading: offersLoading,
    fetchNextPage: fetchMoreOffers,
    hasNextPage: hasMoreOffers,
    isFetchingNextPage: fetchingMoreOffers,
  } = useInfiniteQuery({
    queryKey: ["feed-side-panel-offers"],
    initialPageParam: 0,
    staleTime: 60_000,
    queryFn: async ({ pageParam }): Promise<FavoritePostRow[]> => {
      const pageSize = 12;
      const from = Number(pageParam) * pageSize;
      const to = from + pageSize - 1;
      const { data: rows, error } = await supabase
        .from("profile_posts")
        .select(
          "id, author_id, caption, media_type, storage_path, post_type_id, custom_category, post_metadata, created_at",
        )
        .eq("post_type_id", "offer_service")
        .order("created_at", { ascending: false })
        .range(from, to);
      if (error || !rows || rows.length === 0) return [];
      const authorIds = [...new Set(rows.map((r) => r.author_id).filter(Boolean))];
      const authorMap = new Map<string, FavoritePostAuthor>();
      if (authorIds.length > 0) {
        const { data: authors } = await supabase
          .from("profiles")
          .select("id, full_name, photo_url, is_verified, average_rating, total_ratings")
          .in("id", authorIds);
        for (const a of (authors ?? []) as FavoritePostAuthor[]) {
          authorMap.set(a.id, a);
        }
      }
      return rows.map((r) => ({
        ...(r as Omit<FavoritePostRow, "author">),
        author: authorMap.get(r.author_id as string) ?? null,
      }));
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === 12 ? allPages.length : undefined,
  });

  useEffect(() => {
    const el = offerLoadMoreRef.current;
    if (!el || !hasMoreOffers) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMoreOffers && !fetchingMoreOffers) {
          void fetchMoreOffers();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchMoreOffers, fetchingMoreOffers, hasMoreOffers]);

  const offerPosts = offerPages?.pages.flat() ?? [];

  const includePersonalSections = Boolean(user?.id);

  const openPost = (postId: string) => {
    if (onPostOpen) {
      onPostOpen(postId);
      return;
    }
    navigate(GLOBAL_POSTS_PATH, { state: communityFeedScrollState(postId) });
  };

  const hasFav = Array.isArray(favPosts) && favPosts.length > 0;
  const hasPopular = Array.isArray(popularPosts) && popularPosts.length > 0;
  const hasCommented =
    Array.isArray(commentedPosts) && commentedPosts.length > 0;
  const hasMine = Array.isArray(myPosts) && myPosts.length > 0;
  const headerClassName = flushWithPage
    ? SIDE_PANEL_PAGE_HEADER_CLASS
    : SIDE_PANEL_SECTION_HEADER_CLASS;

  if (fixed) {
    return (
      <aside
        className={cn(
          "hidden md:sticky md:flex md:flex-col md:shrink-0 md:self-start",
          FAVORITES_SIDE_PANEL_WIDTH_CLASS,
          FAVORITES_SIDE_PANEL_FIXED_TOP_CLASS,
          FAVORITES_SIDE_PANEL_FIXED_MAX_H_CLASS,
        )}
        aria-label={panelAriaLabel}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {renderPanelSections({
            t,
            includePersonalSections,
            favPosts,
            favLoading,
            hasFav,
            popularPosts,
            popularLoading,
            hasPopular,
            commentedPosts,
            commentedLoading,
            hasCommented,
            myPosts,
            myLoading,
            hasMine,
            offerPosts,
            offersLoading,
            fetchingMoreOffers,
            offerLoadMoreRef,
            openOffer: (postId: string) => navigate(isolatedOfferPostPath(postId)),
            openPost,
            headerClassName,
            liftOnHover: flushWithPage,
          })}
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "hidden md:flex md:flex-col md:self-start",
        embedded
          ? "w-full min-w-0"
          : cn("md:shrink-0", FAVORITES_SIDE_PANEL_WIDTH_CLASS),
      )}
      aria-label={panelAriaLabel}
    >
      <div className={cn(!embedded && "pr-1")}>
        {renderPanelSections({
          t,
          includePersonalSections,
          favPosts,
          favLoading,
          hasFav,
          popularPosts,
          popularLoading,
          hasPopular,
          commentedPosts,
          commentedLoading,
          hasCommented,
          myPosts,
          myLoading,
          hasMine,
          offerPosts,
          offersLoading,
          fetchingMoreOffers,
          offerLoadMoreRef,
          openOffer: (postId: string) => navigate(isolatedOfferPostPath(postId)),
          openPost,
          headerClassName,
          liftOnHover: flushWithPage,
        })}
      </div>
    </aside>
  );
}

function renderPanelSections({
  t,
  includePersonalSections,
  favPosts,
  favLoading,
  hasFav,
  popularPosts,
  popularLoading,
  hasPopular,
  commentedPosts,
  commentedLoading,
  hasCommented,
  myPosts,
  myLoading,
  hasMine,
  offerPosts,
  offersLoading,
  fetchingMoreOffers,
  offerLoadMoreRef,
  openOffer,
  openPost,
  headerClassName = SIDE_PANEL_SECTION_HEADER_CLASS,
  liftOnHover = false,
}: {
  t: ReturnType<typeof useTranslation>["t"];
  includePersonalSections: boolean;
  favPosts: FavoritePostRow[] | undefined;
  favLoading: boolean;
  hasFav: boolean;
  popularPosts: FavoritePostRow[] | undefined;
  popularLoading: boolean;
  hasPopular: boolean;
  commentedPosts: FavoritePostRow[] | undefined;
  commentedLoading: boolean;
  hasCommented: boolean;
  myPosts: FavoritePostRow[] | undefined;
  myLoading: boolean;
  hasMine: boolean;
  offerPosts: FavoritePostRow[];
  offersLoading: boolean;
  fetchingMoreOffers: boolean;
  offerLoadMoreRef: React.RefObject<HTMLDivElement>;
  openOffer: (postId: string) => void;
  openPost: (postId: string) => void;
  headerClassName?: string;
  liftOnHover?: boolean;
}) {
  return (
    <>
        {includePersonalSections ? (
        <section className={SIDE_PANEL_SECTION_CLASS}>
          <div className={headerClassName}>
            <h3 className={cn("flex min-w-0 items-center gap-1.5 lg:gap-2", SIDE_PANEL_SECTION_TITLE_CLASS)}>
              <Bookmark
                className="h-4 w-4 text-orange-500 lg:h-5 lg:w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {t("feed.sidePanel.fromYourFavorites")}
            </h3>
          </div>
          <div className={SIDE_PANEL_POSTS_LIST_CLASS}>
            {favLoading ? (
              Array.from({ length: 3 }).map((_, i) => <ThumbSkeletonRow key={i} />)
            ) : !hasFav ? (
              <EmptyState
                icon={Bookmark}
                title={t("feed.sidePanel.noPostsYet")}
                description={t("feed.sidePanel.noPostsYetDesc")}
              />
            ) : (
              favPosts!.map((post) => (
                <ThumbCard
                  key={post.id}
                  post={post}
                  liftOnHover={liftOnHover}
                  onOpen={() => openPost(post.id)}
                />
              ))
            )}
          </div>
        </section>
        ) : null}

        {/* Section 2: Most liked */}
        <section className={SIDE_PANEL_SECTION_CLASS}>
          <div className={headerClassName}>
            <h3 className={cn("flex min-w-0 items-center gap-1.5 lg:gap-2", SIDE_PANEL_SECTION_TITLE_CLASS)}>
              <Flame
                className="h-4 w-4 text-rose-500 lg:h-5 lg:w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {t("feed.sidePanel.mostLiked")}
            </h3>
          </div>
          <div className={SIDE_PANEL_POSTS_LIST_CLASS}>
            {popularLoading ? (
              Array.from({ length: 3 }).map((_, i) => <ThumbSkeletonRow key={i} />)
            ) : !hasPopular ? (
              <EmptyState
                icon={Flame}
                title={t("feed.sidePanel.noPopularYet")}
                description={t("feed.sidePanel.noPopularYetDesc")}
              />
            ) : (
              popularPosts!.map((post) => (
                <ThumbCard
                  key={post.id}
                  post={post}
                  showLikeCount
                  liftOnHover={liftOnHover}
                  onOpen={() => openPost(post.id)}
                />
              ))
            )}
          </div>
        </section>

        {/* Section 3: Most commented */}
        <section className={SIDE_PANEL_SECTION_CLASS}>
          <div className={headerClassName}>
            <h3 className={cn("flex min-w-0 items-center gap-1.5 lg:gap-2", SIDE_PANEL_SECTION_TITLE_CLASS)}>
              <MessagesSquare
                className="h-4 w-4 text-sky-500 lg:h-5 lg:w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {t("feed.sidePanel.mostCommented")}
            </h3>
          </div>
          <div className={SIDE_PANEL_POSTS_LIST_CLASS}>
            {commentedLoading ? (
              Array.from({ length: 3 }).map((_, i) => <ThumbSkeletonRow key={i} />)
            ) : !hasCommented ? (
              <EmptyState
                icon={MessagesSquare}
                title={t("feed.sidePanel.noDiscussedYet")}
                description={t("feed.sidePanel.noDiscussedYetDesc")}
              />
            ) : (
              commentedPosts!.map((post) => (
                <ThumbCard
                  key={post.id}
                  post={post}
                  showCommentCount
                  liftOnHover={liftOnHover}
                  onOpen={() => openPost(post.id)}
                />
              ))
            )}
          </div>
        </section>

        {includePersonalSections ? (
        <section className={SIDE_PANEL_SECTION_CLASS}>
          <div className={headerClassName}>
            <h3 className={cn("flex min-w-0 items-center gap-1.5 lg:gap-2", SIDE_PANEL_SECTION_TITLE_CLASS)}>
              <UserCircle2
                className="h-4 w-4 text-emerald-500 lg:h-5 lg:w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {t("feed.sidePanel.yourCommunityPosts")}
            </h3>
          </div>
          <div className={SIDE_PANEL_POSTS_LIST_CLASS}>
            {myLoading ? (
              Array.from({ length: 3 }).map((_, i) => <ThumbSkeletonRow key={i} />)
            ) : !hasMine ? (
              <EmptyState
                icon={UserCircle2}
                title={t("feed.sidePanel.noMineYet")}
                description={t("feed.sidePanel.noMineYetDesc")}
              />
            ) : (
              myPosts!.map((post) => (
                <ThumbCard
                  key={post.id}
                  post={post}
                  liftOnHover={liftOnHover}
                  onOpen={() => openPost(post.id)}
                />
              ))
            )}
          </div>
        </section>
        ) : null}

        {/* Section 5: Offers (infinite scroll) */}
        {(offersLoading || offerPosts.length > 0) ? (
        <section className={SIDE_PANEL_SECTION_CLASS}>
          <div className={headerClassName}>
            <h3 className={cn("flex min-w-0 items-center gap-1.5 lg:gap-2", SIDE_PANEL_SECTION_TITLE_CLASS)}>
              <Briefcase
                className="h-4 w-4 text-orange-500 lg:h-5 lg:w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {t("categoryBrowse.offers", { defaultValue: "Offers" })}
            </h3>
          </div>
          <div className={SIDE_PANEL_POSTS_LIST_CLASS}>
            {offersLoading ? (
              Array.from({ length: 3 }).map((_, i) => <ThumbSkeletonRow key={i} />)
            ) : (
              offerPosts.map((post) => (
                <ThumbCard
                  key={`offer:${post.id}`}
                  post={post}
                  liftOnHover={liftOnHover}
                  onOpen={() => openOffer(post.id)}
                />
              ))
            )}
            {fetchingMoreOffers ? (
              <ThumbSkeletonRow />
            ) : null}
            <div ref={offerLoadMoreRef} className="h-2 w-full" aria-hidden />
          </div>
        </section>
        ) : null}
    </>
  );
}
