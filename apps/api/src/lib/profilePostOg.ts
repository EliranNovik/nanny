import { supabaseAdmin } from "../supabase";
import {
  brandMarkImageUrl,
  buildShareOgHtml,
  categoryIconImageUrl,
  parseGeneratedCopy,
  parseShareUuid,
  publicProfileMediaObjectUrl,
  publicSiteOrigin,
  resolveShareTitle,
  shareCategoryId,
  truncateOgText,
  type ShareOgMeta,
} from "./shareOgCommon";
import { loadPublicProfileMediaBuffer, toShareOgJpeg } from "./shareOgImage";

export {
  buildShareOgHtml,
  parseShareUuid as parseProfilePostShareId,
} from "./shareOgCommon";

type MediaItem = {
  storage_path?: string;
  media_type?: string;
};

function firstOgImagePath(post: {
  media_type: string | null;
  storage_path: string | null;
  post_metadata: unknown;
}): string | null {
  if (post.media_type === "image" && post.storage_path) {
    return post.storage_path;
  }

  const meta = post.post_metadata as Record<string, unknown> | null;
  const items = meta?.media_items;
  if (Array.isArray(items)) {
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as MediaItem;
      if (item.media_type === "image" && item.storage_path) {
        return item.storage_path;
      }
    }
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as MediaItem;
      if (item.storage_path) return item.storage_path;
    }
  }

  if (post.storage_path) return post.storage_path;
  return null;
}

export async function fetchProfilePostOgMeta(
  postId: string,
  opts?: { pageOrigin?: string | null; apiOrigin?: string | null },
): Promise<ShareOgMeta | null> {
  const cleanId = parseShareUuid(postId);
  if (!cleanId) return null;

  const { data: post, error } = await supabaseAdmin
    .from("profile_posts")
    .select(
      "id, author_id, caption, created_at, post_type_id, post_metadata, custom_category, ai_generated_copy, media_type, storage_path",
    )
    .eq("id", cleanId)
    .maybeSingle();

  if (error || !post) return null;

  const { data: author } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", post.author_id as string)
    .maybeSingle();

  const authorName = (author?.full_name as string | null)?.trim() || "Member";
  const generatedCopy = parseGeneratedCopy(post.ai_generated_copy);
  const postMetadata = (post.post_metadata as Record<string, unknown> | null) ?? null;
  const caption = (post.caption as string | null) ?? "";
  const title = truncateOgText(
    generatedCopy?.title?.trim() ||
      resolveShareTitle({
        generatedCopy,
        postTypeId: post.post_type_id as string | null,
        postMetadata,
        caption,
      }),
    90,
  );
  const description = truncateOgText(
    generatedCopy?.short_text?.trim() ||
      generatedCopy?.feed_preview?.trim() ||
      caption,
    180,
  );

  const origin = publicSiteOrigin(opts?.pageOrigin);
  const imagePath = firstOgImagePath({
    media_type: post.media_type as string | null,
    storage_path: post.storage_path as string | null,
    post_metadata: post.post_metadata,
  });
  const categoryImage = categoryIconImageUrl(
    origin,
    shareCategoryId({
      postTypeId: post.post_type_id as string | null,
      postMetadata,
      customCategory: post.custom_category as string | null,
    }),
  );
  const apiOrigin = (opts?.apiOrigin || "").replace(/\/$/, "");
  const imageUrl = imagePath
    ? apiOrigin
      ? `${apiOrigin}/api/og/profile-post/${encodeURIComponent(cleanId)}/image`
      : publicProfileMediaObjectUrl(imagePath)
    : categoryImage || brandMarkImageUrl(origin);

  const canonicalUrl = origin
    ? `${origin}/posts/${encodeURIComponent(cleanId)}`
    : `/posts/${encodeURIComponent(cleanId)}`;

  return {
    id: cleanId,
    title,
    description,
    authorName,
    imageUrl,
    canonicalUrl,
    imageWidth: imagePath ? 1200 : 512,
    imageHeight: imagePath ? 1200 : 512,
    imageType: imagePath ? "image/jpeg" : "image/png",
  };
}

export async function renderProfilePostOgJpeg(
  postId: string,
): Promise<{ jpeg: Buffer; width: number; height: number } | null> {
  const cleanId = parseShareUuid(postId);
  if (!cleanId) return null;

  const { data: post, error } = await supabaseAdmin
    .from("profile_posts")
    .select("media_type, storage_path, post_metadata")
    .eq("id", cleanId)
    .maybeSingle();

  if (error || !post) return null;

  const imagePath = firstOgImagePath({
    media_type: post.media_type as string | null,
    storage_path: post.storage_path as string | null,
    post_metadata: post.post_metadata,
  });
  if (!imagePath) return null;

  const source = await loadPublicProfileMediaBuffer(imagePath);
  if (!source) return null;
  return toShareOgJpeg(source);
}

export function buildProfilePostOgHtml(meta: ShareOgMeta): string {
  return buildShareOgHtml(meta);
}
