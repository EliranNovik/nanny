import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import type { ProfileSnippet } from "@/components/profile/ProfilePostsFeed";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import type { ProfilePostMediaItem } from "@/lib/profilePostMedia";
import { supabase } from "@/lib/supabase";

const JOB_IMAGES_BUCKET = "job-images";
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v)(?:$|\?)/i;
const HEIC_EXT_RE = /\.(heic|heif)(?:$|\?)/i;

function isVideoUrl(url: string): boolean {
  return VIDEO_EXT_RE.test(url);
}

/** Mobile stores posters beside videos as `clip.mp4.jpg`. */
function videoPosterUrl(videoUrl: string): string {
  const queryAt = videoUrl.search(/[?#]/);
  return queryAt === -1
    ? `${videoUrl}.jpg`
    : `${videoUrl.slice(0, queryAt)}.jpg${videoUrl.slice(queryAt)}`;
}

function absoluteJobMediaUrl(candidate: string): string | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  // Storage path from older / mobile clients — resolve against known public buckets.
  const clean = trimmed.replace(/^\/+/, "");
  if (!clean) return null;
  if (clean.startsWith("public-profile-media/")) {
    const { data } = supabase.storage
      .from("public-profile-media")
      .getPublicUrl(clean.slice("public-profile-media/".length));
    return data.publicUrl || null;
  }
  if (clean.startsWith(`${JOB_IMAGES_BUCKET}/`)) {
    const { data } = supabase.storage
      .from(JOB_IMAGES_BUCKET)
      .getPublicUrl(clean.slice(JOB_IMAGES_BUCKET.length + 1));
    return data.publicUrl || null;
  }
  const { data } = supabase.storage.from(JOB_IMAGES_BUCKET).getPublicUrl(clean);
  return data.publicUrl || null;
}

/**
 * URLs safe to put in an <img> for request cards.
 * - Accepts string URLs or { url | uri | public_url | storage_path | src | path }
 * - Maps video URLs to their poster (`…mp4.jpg`)
 * - Skips HEIC/HEIF (browsers can't paint them)
 */
export function jobRequestImageUrls(
  serviceDetails: Record<string, unknown> | null | undefined,
): string[] {
  if (!serviceDetails || typeof serviceDetails !== "object") return [];
  const raw =
    serviceDetails.images ?? serviceDetails.photos ?? serviceDetails.media;
  if (!Array.isArray(raw)) return [];
  const urls: string[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    let candidate: string | null = null;
    let forcedVideo = false;
    let forcedHeic = false;
    if (typeof entry === "string" && entry.trim()) {
      candidate = entry.trim();
    } else if (entry && typeof entry === "object") {
      const record = entry as Record<string, unknown>;
      const mediaType = String(record.media_type ?? record.type ?? "").toLowerCase();
      const mime = String(record.mime_type ?? record.content_type ?? record.mime ?? "").toLowerCase();
      forcedVideo =
        mediaType === "video" || mime.startsWith("video/");
      forcedHeic =
        mediaType.includes("heic") ||
        mediaType.includes("heif") ||
        mime.includes("heic") ||
        mime.includes("heif");
      for (const key of ["url", "uri", "public_url", "src", "image", "path", "storage_path"]) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) {
          candidate = value.trim();
          break;
        }
      }
    }
    if (!candidate) continue;

    let absolute = absoluteJobMediaUrl(candidate);
    if (!absolute) continue;

    if (forcedVideo || isVideoUrl(absolute)) {
      absolute = videoPosterUrl(absolute);
    }
    // Browsers cannot paint Apple HEIC in a normal <img>.
    if (
      forcedHeic ||
      HEIC_EXT_RE.test(absolute.split("?")[0] ?? "")
    ) {
      continue;
    }

    if (seen.has(absolute)) continue;
    seen.add(absolute);
    urls.push(absolute);
  }
  return urls;
}

export function jobRequestMediaItems(
  serviceDetails: Record<string, unknown> | null | undefined,
): ProfilePostMediaItem[] {
  return jobRequestImageUrls(serviceDetails).map((storage_path) => ({
    storage_path,
    media_type: "image" as const,
  }));
}

export type JobRequestFeedPost = {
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
  source: "job_request";
  post_type_id: "request_help";
  post_types: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  };
  post_metadata: {
    category?: string | null;
    other_type?: string | null;
    location?: string | null;
    timeframe?: string | null;
    time_duration?: string | null;
    budget?: number | null;
    rate_type?: string | null;
    task_summary?: string | null;
    suggestion_slugs?: string[];
    follow_up?: Record<string, unknown>;
    service_details?: Record<string, unknown> | null;
    media_items?: ProfilePostMediaItem[];
  };
  row: DiscoverOpenHelpRequestRow;
  ai_generated_copy: ReturnType<typeof parseGeneratedPostCopy>;
};

export function mapOpenHelpRequestToFeedPost(
  row: DiscoverOpenHelpRequestRow,
  author?: ProfileSnippet,
): JobRequestFeedPost {
  const generatedCopy = parseGeneratedPostCopy(row.ai_generated_copy);
  const caption = row.notes?.trim() || null;
  const imageUrls = jobRequestImageUrls(
    (row.service_details as Record<string, unknown> | null | undefined) ?? null,
  );
  const primaryImage = imageUrls[0] ?? null;

  return {
    id: row.id,
    author_id: row.client_id ?? "",
    caption,
    media_type: primaryImage ? "image" : null,
    storage_path: primaryImage,
    tagged_user_ids: [],
    created_at: row.created_at ?? new Date().toISOString(),
    author:
      author ??
      (row.client_id
        ? {
            id: row.client_id,
            full_name: row.client_display_name,
            photo_url: row.client_photo_url,
            is_verified: row.is_verified ?? null,
          }
        : undefined),
    like_count: 0,
    comment_count: 0,
    share_click_count: 0,
    share_distinct_user_count: 0,
    liked_by_me: false,
    tagged_profiles: [],
    source: "job_request",
    post_type_id: "request_help",
    post_types: {
      id: "request_help",
      name: "Request Help",
      emoji: "🆘",
      color: "#dc2626",
    },
    post_metadata: {
      category: row.service_type,
      other_type:
        typeof (row.service_details as { other_type?: unknown } | null | undefined)
          ?.other_type === "string"
          ? ((row.service_details as { other_type?: string }).other_type ?? null)
          : null,
      location: row.location_city,
      timeframe: row.when_timeframe,
      time_duration: row.time_duration,
      budget: row.budget_min ?? row.budget_max ?? null,
      rate_type:
        row.budget_rate_type === "volunteer"
          ? "volunteer"
          : row.budget_rate_type === "per_hour"
            ? "per_hour"
            : row.budget_rate_type === "fixed"
              ? "fixed"
              : null,
      task_summary:
        typeof (row.service_details as { task_summary?: unknown } | null)?.task_summary ===
        "string"
          ? String((row.service_details as { task_summary?: string }).task_summary).trim()
          : null,
      suggestion_slugs: Array.isArray(
        (row.service_details as { suggestion_slugs?: unknown } | null)?.suggestion_slugs,
      )
        ? ((row.service_details as { suggestion_slugs: string[] }).suggestion_slugs)
        : undefined,
      follow_up:
        (row.service_details as { follow_up?: unknown } | null)?.follow_up &&
        typeof (row.service_details as { follow_up?: unknown }).follow_up === "object"
          ? ((row.service_details as { follow_up: Record<string, unknown> }).follow_up)
          : undefined,
      service_details: (row.service_details as Record<string, unknown> | null) ?? null,
      ...(imageUrls.length > 1
        ? {
            media_items: imageUrls.slice(1).map((storage_path) => ({
              storage_path,
              media_type: "image" as const,
            })),
          }
        : {}),
    },
    row,
    ai_generated_copy: generatedCopy,
  };
}

export function jobRequestMatchesFeedFilters(
  row: DiscoverOpenHelpRequestRow,
  filters: {
    when?: string | null;
    budgetMin?: number | null;
    budgetMax?: number | null;
    authorId?: string | null;
    favoriteAuthorIds?: string[] | null;
  },
): boolean {
  if (filters.authorId && row.client_id !== filters.authorId) return false;
  if (
    filters.favoriteAuthorIds &&
    row.client_id &&
    !filters.favoriteAuthorIds.includes(row.client_id)
  ) {
    return false;
  }

  if (filters.when && filters.when !== "any" && row.when_timeframe !== filters.when) {
    return false;
  }

  const amount = row.budget_min ?? row.budget_max;
  if (filters.budgetMin != null && (amount == null || amount < filters.budgetMin)) {
    return false;
  }
  if (filters.budgetMax != null && (amount == null || amount > filters.budgetMax)) {
    return false;
  }

  return true;
}
