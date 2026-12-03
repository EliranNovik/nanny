import { supabaseAdmin } from "../../../supabase";
import { publicSiteOrigin } from "./emailLayout";
import { deterministicStorySlug, slugifyStoryLabel } from "./storySlug";

export type WatchVideoItem = { url: string; label: string };

export type WatchLibraryVideo = WatchVideoItem & {
  poster: string | null;
  source: "newsletter" | "template" | "upload";
  sourceName?: string;
  slug: string;
  description?: string | null;
  eyebrow?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  category?: string | null;
};

const VIDEO_TOKEN_RE =
  /\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(?:left|center|right))?\]\]/gi;
const BARE_VIDEO_LINE_RE =
  /^(https?:\/\/\S+\.(?:mp4|webm|mov)(?:\?\S*)?)$/i;
const BUCKET = "engagement-email-assets";

type CompactVideo =
  | { u: string; t?: string }
  | { p: string; t?: string }; // path inside engagement-email-assets

type WatchPayload = {
  v: CompactVideo[];
  i?: number;
};

const ASSETS_MARKER = "/storage/v1/object/public/engagement-email-assets/";

function compactItem(item: WatchVideoItem): CompactVideo {
  const url = item.url.trim();
  const title = (item.label || "Watch video").trim() || "Watch video";
  try {
    const u = new URL(url);
    const idx = u.pathname.indexOf(ASSETS_MARKER);
    if (idx !== -1) {
      return {
        p: decodeURIComponent(u.pathname.slice(idx + ASSETS_MARKER.length)),
        t: title === "Watch video" ? undefined : title,
      };
    }
  } catch {
    // fall through
  }
  return {
    u: url,
    t: title === "Watch video" ? undefined : title,
  };
}

function expandItem(
  item: CompactVideo,
  assetHost?: string,
): WatchVideoItem | null {
  const title = ("t" in item && item.t?.trim()) || "Watch video";
  if ("p" in item && item.p) {
    const host =
      assetHost ||
      process.env.SUPABASE_URL?.replace(/\/$/, "") ||
      "https://vpdlhlxvhoiyoetugsfx.supabase.co";
    return {
      url: `${host}${ASSETS_MARKER}${item.p
        .split("/")
        .map((part) => encodeURIComponent(part))
        .join("/")}`,
      label: title,
    };
  }
  if ("u" in item && item.u?.trim()) {
    return { url: item.u.trim(), label: title };
  }
  return null;
}

/** Infer supabase origin from the first full URL in the list (for path expansion). */
function inferAssetHost(items: CompactVideo[]): string | undefined {
  for (const item of items) {
    if (!("u" in item) || !item.u) continue;
    try {
      const u = new URL(item.u);
      if (u.pathname.includes(ASSETS_MARKER)) {
        return u.origin;
      }
    } catch {
      // continue
    }
  }
  return undefined;
}

function withStoryMeta(
  video: Omit<WatchLibraryVideo, "slug"> & { slug?: string | null },
): WatchLibraryVideo {
  const slug =
    (video.slug && String(video.slug).trim()) ||
    deterministicStorySlug(video.label, video.url);
  return { ...video, slug };
}

/**
 * Public Stories landing URL for an email video card.
 * Prefers /stories/:slug with UTM params.
 */
export function buildWatchPageUrl(
  items: WatchVideoItem[],
  startIndex = 0,
  opts?: {
    campaign?: string;
    /** Prefer library slug when known (url → slug). */
    slugByUrl?: Map<string, string> | Record<string, string>;
  },
): string {
  const cleaned = items
    .map((i) => ({
      url: i.url.trim(),
      label: (i.label || "Watch video").trim() || "Watch video",
    }))
    .filter((i) => i.url);
  if (!cleaned.length) return publicSiteOrigin();

  const index = Math.max(0, Math.min(startIndex, cleaned.length - 1));
  const start = cleaned[index];
  const fromMap =
    opts?.slugByUrl instanceof Map
      ? opts.slugByUrl.get(start.url)
      : opts?.slugByUrl?.[start.url];
  const slug =
    (fromMap && String(fromMap).trim()) ||
    deterministicStorySlug(start.label, start.url);
  const params = new URLSearchParams({
    utm_source: "email",
    utm_medium: "newsletter",
    utm_campaign: opts?.campaign?.trim() || "stories",
    utm_content: slug,
  });
  return `${publicSiteOrigin()}/stories/${encodeURIComponent(slug)}?${params.toString()}`;
}

/** Legacy playlist URL (compat / internal). */
export function buildWatchPlaylistUrl(
  items: WatchVideoItem[],
  startIndex = 0,
): string {
  const cleaned = items
    .map((i) => ({
      url: i.url.trim(),
      label: (i.label || "Watch video").trim() || "Watch video",
    }))
    .filter((i) => i.url);
  if (!cleaned.length) return publicSiteOrigin();

  const index = Math.max(0, Math.min(startIndex, cleaned.length - 1));
  const payload: WatchPayload = {
    v: cleaned.map(compactItem),
    i: index,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${publicSiteOrigin()}/watch?p=${encoded}`;
}

/** Decode a watch `p` query value (shared shape with the web app). */
export function decodeWatchPayload(encoded: string): {
  videos: WatchVideoItem[];
  startIndex: number;
} | null {
  try {
    const json = Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = JSON.parse(json) as WatchPayload;
    if (!parsed?.v || !Array.isArray(parsed.v) || !parsed.v.length) return null;
    const host = inferAssetHost(parsed.v);
    const videos = parsed.v
      .map((item) => expandItem(item, host))
      .filter((x): x is WatchVideoItem => Boolean(x));
    if (!videos.length) return null;
    const startIndex = Math.max(
      0,
      Math.min(Number(parsed.i) || 0, videos.length - 1),
    );
    return { videos, startIndex };
  } catch {
    return null;
  }
}

/** Pull [[video:]] / bare mp4 lines out of a newsletter or template body. */
export function extractVideoItemsFromText(text: string): WatchVideoItem[] {
  const items: WatchVideoItem[] = [];
  const seen = new Set<string>();
  const push = (url: string, label?: string) => {
    const u = url.trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    items.push({
      url: u,
      label: (label || "Watch video").trim() || "Watch video",
    });
  };
  for (const match of text.matchAll(new RegExp(VIDEO_TOKEN_RE.source, "gi"))) {
    push(match[1], match[2]);
  }
  for (const line of text.split(/\n/)) {
    const t = line.trim();
    if (BARE_VIDEO_LINE_RE.test(t)) push(t);
  }
  return items;
}

function publicUrlForObject(objectPath: string): string {
  const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(objectPath);
  return data.publicUrl;
}

function labelFromObjectPath(objectPath: string): string {
  const base = objectPath.split("/").pop() || "Watch video";
  return (
    base
      .replace(/\.(mp4|webm|mov)$/i, "")
      .replace(/^\d+-/, "")
      .replace(/[_-]+/g, " ")
      .trim() || "Watch video"
  );
}

/**
 * All videos used in newsletters + journey email templates, plus uploaded
 * files still sitting in engagement-email-assets/templates.
 */
export async function listEngagementWatchLibrary(): Promise<WatchLibraryVideo[]> {
  const byUrl = new Map<string, WatchLibraryVideo>();

  const upsert = (
    url: string,
    label: string,
    source: WatchLibraryVideo["source"],
    sourceName?: string,
    meta?: Partial<WatchLibraryVideo>,
  ) => {
    const clean = url.trim();
    if (!clean) return;
    const existing = byUrl.get(clean);
    if (existing) {
      if (existing.label === "Watch video" && label !== "Watch video") {
        existing.label = label;
        if (!meta?.slug) {
          existing.slug = deterministicStorySlug(label, clean);
        }
      }
      if (meta?.slug && !existing.slug) existing.slug = meta.slug;
      if (meta?.description && !existing.description) {
        existing.description = meta.description;
      }
      if (meta?.eyebrow && !existing.eyebrow) existing.eyebrow = meta.eyebrow;
      if (meta?.ctaLabel && !existing.ctaLabel) existing.ctaLabel = meta.ctaLabel;
      if (meta?.ctaHref && !existing.ctaHref) existing.ctaHref = meta.ctaHref;
      if (meta?.category && !existing.category) existing.category = meta.category;
      if (meta?.poster && !existing.poster) existing.poster = meta.poster;
      return;
    }
    const poster =
      meta?.poster ||
      (/\.(mp4|webm|mov)(\?|$)/i.test(clean)
        ? `${clean.split("?")[0].split("#")[0]}.frame.jpg`
        : null);
    byUrl.set(
      clean,
      withStoryMeta({
        url: clean,
        label: label.trim() || "Watch video",
        poster,
        source,
        sourceName,
        slug: meta?.slug,
        description: meta?.description ?? null,
        eyebrow: meta?.eyebrow ?? null,
        ctaLabel: meta?.ctaLabel ?? null,
        ctaHref: meta?.ctaHref ?? null,
        category: meta?.category ?? null,
      }),
    );
  };

  const [{ data: newsletters }, { data: templates }, curatedResult] =
    await Promise.all([
      supabaseAdmin
        .from("engagement_newsletters")
        .select("name, text_body, updated_at")
        .order("updated_at", { ascending: false })
        .limit(100),
      supabaseAdmin
        .from("email_templates")
        .select("subject, text_body, communication_type_id, updated_at")
        .order("updated_at", { ascending: false })
        .limit(200),
      supabaseAdmin
        .from("engagement_watch_videos")
        .select(
          "video_url, label, poster_url, slug, description, eyebrow, cta_label, cta_href, category, sort_order, created_at",
        )
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

  // Curated admin-added videos first
  if (!curatedResult.error) {
    for (const row of curatedResult.data || []) {
      const url = String(row.video_url || "").trim();
      if (!url) continue;
      const label = String(row.label || "Watch video").trim() || "Watch video";
      const poster =
        (row.poster_url && String(row.poster_url).trim()) ||
        (/\.(mp4|webm|mov)(\?|$)/i.test(url)
          ? `${url.split("?")[0].split("#")[0]}.frame.jpg`
          : null);
      const slug =
        (row.slug && String(row.slug).trim()) ||
        slugifyStoryLabel(label) ||
        deterministicStorySlug(label, url);
      byUrl.set(
        url,
        withStoryMeta({
          url,
          label,
          poster,
          source: "upload",
          sourceName: "Stories",
          slug,
          description: row.description ? String(row.description) : null,
          eyebrow: row.eyebrow ? String(row.eyebrow) : null,
          ctaLabel: row.cta_label ? String(row.cta_label) : null,
          ctaHref: row.cta_href ? String(row.cta_href) : null,
          category: row.category ? String(row.category) : null,
        }),
      );
    }
  } else if (
    curatedResult.error.message?.includes("slug") ||
    curatedResult.error.message?.includes("description") ||
    curatedResult.error.message?.includes("cta_")
  ) {
    // Migration 180 not applied yet — fall back to basic columns
    const { data: basic } = await supabaseAdmin
      .from("engagement_watch_videos")
      .select("video_url, label, poster_url, sort_order, created_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(200);
    for (const row of basic || []) {
      const url = String(row.video_url || "").trim();
      if (!url) continue;
      const label = String(row.label || "Watch video").trim() || "Watch video";
      upsert(url, label, "upload", "Stories", {
        poster:
          (row.poster_url && String(row.poster_url).trim()) ||
          (/\.(mp4|webm|mov)(\?|$)/i.test(url)
            ? `${url.split("?")[0].split("#")[0]}.frame.jpg`
            : null),
      });
    }
  }

  for (const row of newsletters || []) {
    const body = String(row.text_body || "");
    for (const item of extractVideoItemsFromText(body)) {
      upsert(item.url, item.label, "newsletter", row.name || "Newsletter");
    }
  }

  for (const row of templates || []) {
    const body = String(row.text_body || "");
    for (const item of extractVideoItemsFromText(body)) {
      upsert(
        item.url,
        item.label,
        "template",
        row.subject || row.communication_type_id || "Template",
      );
    }
  }

  try {
    const { data: objects } = await supabaseAdmin.storage
      .from(BUCKET)
      .list("templates", {
        limit: 200,
        sortBy: { column: "created_at", order: "desc" },
      });
    for (const obj of objects || []) {
      if (!obj?.name || obj.name.endsWith(".jpg") || obj.name.endsWith(".png")) {
        continue;
      }
      if (!/\.(mp4|webm|mov)$/i.test(obj.name)) continue;
      const objectPath = `templates/${obj.name}`;
      upsert(
        publicUrlForObject(objectPath),
        labelFromObjectPath(objectPath),
        "upload",
        "Uploaded",
      );
    }
  } catch (err) {
    console.warn("[engagement/watch] storage list failed:", err);
  }

  try {
    const { data: hiddenRows, error: hiddenError } = await supabaseAdmin
      .from("engagement_watch_hidden")
      .select("video_url");
    if (!hiddenError && hiddenRows?.length) {
      const hidden = new Set(
        hiddenRows
          .map((row) => String(row.video_url || "").trim())
          .filter(Boolean),
      );
      return [...byUrl.values()].filter((video) => !hidden.has(video.url));
    }
  } catch (err) {
    console.warn("[engagement/watch] hidden list failed:", err);
  }

  return [...byUrl.values()];
}

export { slugifyStoryLabel, deterministicStorySlug };
