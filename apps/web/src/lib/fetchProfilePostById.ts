import { supabase } from "@/lib/supabase";
import { debugProfilePostDeepLink } from "@/lib/profilePostDeepLinkDebug";
import { parseGeneratedPostCopy, type GeneratedPostCopy } from "@/lib/generatedPostCopy";
import { mediaUrl as optimizedMediaUrl } from "@/lib/imageTransform";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { withProfilePostTranslationOverlays } from "@/lib/profilePostTranslations";
import type { ProfilePostTranslationOverlay } from "@/lib/profilePostTranslations";

const preloadedImageRatios = new Map<string, number>();

/** Start a detail-page image early and remember its ratio for the first paint. */
export function preloadProfilePostImage(src: string | null | undefined) {
  if (!src || typeof window === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  const remember = () => {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (width > 0 && height > 0) preloadedImageRatios.set(src, width / height);
  };
  img.onload = remember;
  img.src = src;
  if (img.complete) remember();
}

export function preloadedProfilePostImageRatio(
  src: string | null | undefined,
): number | null {
  if (!src) return null;
  return preloadedImageRatios.get(src) ?? null;
}

type ProfileSnippet = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  is_verified?: boolean;
  live_until?: string | null;
};

export type FetchedProfilePost = {
  id: string;
  author_id: string;
  caption: string | null;
  media_type: "image" | "video" | null;
  storage_path: string | null;
  tagged_user_ids: string[];
  created_at: string;
  author?: ProfileSnippet;
  like_count: number;
  comment_count: number;
  share_click_count: number;
  share_distinct_user_count: number;
  liked_by_me: boolean;
  tagged_profiles: ProfileSnippet[];
  source: "post";
  post_type_id?: string | null;
  post_types?: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  } | null;
  post_metadata?: any | null;
  ai_generated_copy?: GeneratedPostCopy | null;
  original_language?: string | null;
  translation_overlay?: ProfilePostTranslationOverlay | null;
};

const POST_CORE_SELECT =
  "id, author_id, caption, media_type, storage_path, tagged_user_ids, created_at, post_type_id, post_metadata, custom_category, ai_generated_copy, original_language, post_types (id, name, emoji, color), author:profiles!author_id (id, full_name, photo_url, is_verified, telegram_username, role, city, whatsapp_number_e164, share_whatsapp, share_telegram, average_rating, total_ratings)";

function embeddedRow<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function postFromRow(row: Record<string, unknown>): FetchedProfilePost {
  const taggedIds = (row.tagged_user_ids as string[]) ?? [];
  const authorId = row.author_id as string;
  const author = embeddedRow(row.author as ProfileSnippet | ProfileSnippet[] | null);
  return {
    id: row.id as string,
    author_id: authorId,
    caption: row.caption as string | null,
    media_type: row.media_type as "image" | "video" | null,
    storage_path: row.storage_path as string | null,
    tagged_user_ids: taggedIds,
    created_at: row.created_at as string,
    author: author ? { ...author, live_until: author.live_until ?? null } : undefined,
    like_count: 0,
    comment_count: 0,
    share_click_count: 0,
    share_distinct_user_count: 0,
    liked_by_me: false,
    tagged_profiles: [],
    source: "post",
    post_type_id: row.post_type_id as string | null,
    post_types: embeddedRow(
      row.post_types as FetchedProfilePost["post_types"] | NonNullable<FetchedProfilePost["post_types"]>[] | null,
    ),
    post_metadata: (() => {
      const meta = row.post_metadata as Record<string, unknown> | null;
      const custom = (row.custom_category as string | null)?.trim();
      if (!custom) return meta || null;
      return { ...(meta ?? {}), custom_category: custom };
    })(),
    ai_generated_copy: parseGeneratedPostCopy(row.ai_generated_copy),
    original_language: (row.original_language as string | null) ?? null,
    translation_overlay: null,
  };
}

function preloadHero(post: Pick<FetchedProfilePost, "media_type" | "storage_path">) {
  if (typeof window === "undefined" || post.media_type !== "image" || !post.storage_path) return;
  const heroSrc = optimizedMediaUrl.hero(publicProfileMediaPublicUrl(post.storage_path));
  if (heroSrc) preloadProfilePostImage(heroSrc);
}

/**
 * The post row and its author, in one request. This is what the detail page paints first.
 */
export async function fetchProfilePostCore(
  postId: string,
): Promise<FetchedProfilePost | null> {
  const { data: row, error } = await supabase
    .from("profile_posts")
    .select(POST_CORE_SELECT)
    .eq("id", postId)
    .maybeSingle();

  if (error || !row) {
    debugProfilePostDeepLink("fetchProfilePostById: not found", {
      postId,
      error: error?.message ?? null,
    });
    return null;
  }

  const post = postFromRow(row as unknown as Record<string, unknown>);
  debugProfilePostDeepLink("fetchProfilePostById: found", {
    postId,
    authorId: post.author_id,
    mediaType: post.media_type,
  });
  preloadHero(post);
  return post;
}

export type ProfilePostExtras = Pick<
  FetchedProfilePost,
  | "like_count"
  | "comment_count"
  | "share_click_count"
  | "share_distinct_user_count"
  | "liked_by_me"
  | "tagged_profiles"
  | "translation_overlay"
> & {
  live_until: string | null;
};

/** Counts, like state, tagged people, and translation. Safe to apply after the post is on screen. */
export async function fetchProfilePostExtras(
  post: Pick<FetchedProfilePost, "id" | "author_id" | "tagged_user_ids" | "original_language">,
  viewerUserId: string | null,
  viewerLocale?: string | null,
): Promise<ProfilePostExtras> {
  const taggedIds = post.tagged_user_ids ?? [];
  const [taggedRes, likedRes, engRes, shareRes, fpRes] = await Promise.all([
    taggedIds.length
      ? supabase
          .from("profiles")
          .select("id, full_name, photo_url, is_verified, telegram_username, role, city, whatsapp_number_e164, share_whatsapp, share_telegram, average_rating, total_ratings")
          .in("id", [...new Set(taggedIds)].slice(0, 200))
      : Promise.resolve({ data: [], error: null }),
    viewerUserId
      ? supabase
          .from("profile_post_likes")
          .select("post_id")
          .eq("user_id", viewerUserId)
          .eq("post_id", post.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc("get_profile_post_engagement_counts", {
      p_post_ids: [post.id],
    }),
    supabase.rpc("get_profile_post_share_stats", {
      p_post_ids: [post.id],
    }),
    supabase
      .from("freelancer_profiles")
      .select("user_id, live_until")
      .eq("user_id", post.author_id)
      .maybeSingle(),
  ]);

  const engRow = (engRes.data ?? [])[0] as
    | { like_count: number | string; comment_count: number | string }
    | undefined;
  const shareRow = (shareRes.data ?? [])[0] as
    | { click_count: number | string; distinct_user_count: number | string }
    | undefined;
  const profileMap = new Map<string, ProfileSnippet>(
    (taggedRes.data ?? []).map((p) => [p.id as string, p as ProfileSnippet]),
  );

  let translation_overlay: FetchedProfilePost["translation_overlay"] = null;
  if (viewerLocale) {
    const [overlaid] = await withProfilePostTranslationOverlays(
      [{ id: post.id, original_language: post.original_language, translation_overlay: null }],
      viewerLocale,
    );
    translation_overlay = overlaid?.translation_overlay ?? null;
  }

  return {
    like_count: Number(engRow?.like_count ?? 0),
    comment_count: Number(engRow?.comment_count ?? 0),
    share_click_count: Number(shareRow?.click_count ?? 0),
    share_distinct_user_count: Number(shareRow?.distinct_user_count ?? 0),
    liked_by_me: Boolean(likedRes.data),
    tagged_profiles: taggedIds
      .map((id) => profileMap.get(id))
      .filter(Boolean) as ProfileSnippet[],
    live_until:
      (fpRes.data as { live_until: string | null } | null)?.live_until ?? null,
    translation_overlay,
  };
}

export function applyProfilePostExtras(
  post: FetchedProfilePost,
  extras: ProfilePostExtras,
): FetchedProfilePost {
  return {
    ...post,
    like_count: extras.like_count,
    comment_count: extras.comment_count,
    share_click_count: extras.share_click_count,
    share_distinct_user_count: extras.share_distinct_user_count,
    liked_by_me: extras.liked_by_me,
    tagged_profiles: extras.tagged_profiles,
    translation_overlay: extras.translation_overlay,
    author: post.author
      ? { ...post.author, live_until: extras.live_until }
      : post.author,
  };
}

/**
 * Load a single profile post by id with author, counts, and like state.
 * Used for shared deep links (`/community/feed?post=`).
 */
export async function fetchProfilePostById(
  postId: string,
  viewerUserId: string | null,
  viewerLocale?: string | null,
): Promise<FetchedProfilePost | null> {
  const post = await fetchProfilePostCore(postId);
  if (!post) return null;
  const extras = await fetchProfilePostExtras(post, viewerUserId, viewerLocale);
  return applyProfilePostExtras(post, extras);
}
