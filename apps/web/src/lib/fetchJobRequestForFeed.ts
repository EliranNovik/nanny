import { supabase } from "@/lib/supabase";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import { fetchOpenJobRequestById } from "@/lib/fetchAcceptedJobRequestsForFeed";
import { preloadProfilePostImage } from "@/lib/fetchProfilePostById";
import { mediaUrl as optimizedMediaUrl } from "@/lib/imageTransform";
import {
  mapOpenHelpRequestToFeedPost,
  type JobRequestFeedPost,
} from "@/lib/openHelpRequestFeedPost";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";

type JobRequestEngagement = {
  job_id: string;
  like_count: number | string;
  share_click_count: number | string;
  comment_count?: number | string;
  liked_by_me: boolean;
};

export async function fetchJobRequestEngagement(
  jobIds: string[],
  viewerUserId: string | null,
): Promise<
  Map<
    string,
    {
      like_count: number;
      share_click_count: number;
      comment_count: number;
      liked_by_me: boolean;
    }
  >
> {
  const map = new Map<
    string,
    {
      like_count: number;
      share_click_count: number;
      comment_count: number;
      liked_by_me: boolean;
    }
  >();
  if (jobIds.length === 0) return map;

  const { data, error } = await supabase.rpc("get_job_request_feed_engagement", {
    p_job_ids: jobIds,
    p_viewer_id: viewerUserId,
  });

  if (error) {
    console.error("[fetchJobRequestEngagement]", error);
    return map;
  }

  for (const row of (data ?? []) as JobRequestEngagement[]) {
    map.set(row.job_id, {
      like_count: Number(row.like_count) || 0,
      share_click_count: Number(row.share_click_count) || 0,
      comment_count: Number(row.comment_count) || 0,
      liked_by_me: Boolean(row.liked_by_me),
    });
  }
  return map;
}

export function applyJobRequestEngagement(
  posts: JobRequestFeedPost[],
  engagement: Map<
    string,
    {
      like_count: number;
      share_click_count: number;
      comment_count: number;
      liked_by_me: boolean;
    }
  >,
): JobRequestFeedPost[] {
  return posts.map((p) => {
    const e = engagement.get(p.id);
    if (!e) return p;
    return {
      ...p,
      like_count: e.like_count,
      share_click_count: e.share_click_count,
      comment_count: e.comment_count,
      liked_by_me: e.liked_by_me,
    };
  });
}

/**
 * Load a single open help request for shared deep links (`/community/feed?request=`).
 */
export async function fetchJobRequestForFeedById(
  jobId: string,
  viewerUserId: string | null,
): Promise<JobRequestFeedPost | null> {
  // Table first — the discover RPC can take several seconds and misses newly posted rows.
  let row = await fetchOpenJobRequestById(jobId);
  if (!row) {
    await new Promise((resolve) => setTimeout(resolve, 280));
    row = await fetchOpenJobRequestById(jobId);
  }
  if (!row) {
    const { data, error } = await supabase.rpc("get_discover_open_help_request_by_id", {
      p_id: jobId,
    });
    row = !error && data?.length
      ? (data[0] as DiscoverOpenHelpRequestRow)
      : null;
    if (!row) {
      console.error("[fetchJobRequestForFeedById]", error?.message ?? "not found");
      return null;
    }
  }
  const author =
    row.client_id
      ? {
          id: row.client_id,
          full_name: row.client_display_name,
          photo_url: row.client_photo_url,
          is_verified: row.is_verified ?? null,
        }
      : undefined;
  const base = mapOpenHelpRequestToFeedPost(row, author);
  if (base.media_type === "image" && base.storage_path) {
    preloadProfilePostImage(
      optimizedMediaUrl.hero(publicProfileMediaPublicUrl(base.storage_path)),
    );
  }
  const [engagement, authorProfileRes] = await Promise.all([
    fetchJobRequestEngagement([jobId], viewerUserId),
    row.client_id
      ? supabase
          .from("profiles")
          .select(
            "id, full_name, photo_url, is_verified, telegram_username, role, city, bio, whatsapp_number_e164, share_whatsapp, share_telegram, average_rating, total_ratings",
          )
          .eq("id", row.client_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const e = engagement.get(jobId);
  const hydratedAuthor =
    author && authorProfileRes.data
      ? {
          ...author,
          ...(authorProfileRes.data as Partial<typeof author>),
          id: author.id,
        }
      : author;
  return {
    ...base,
    author: hydratedAuthor,
    like_count: e?.like_count ?? 0,
    share_click_count: e?.share_click_count ?? 0,
    comment_count: e?.comment_count ?? 0,
    liked_by_me: e?.liked_by_me ?? false,
  };
}
