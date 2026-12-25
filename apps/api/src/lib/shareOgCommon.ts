export const PROFILE_POST_UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

export const PUBLIC_PROFILE_MEDIA_BUCKET = "public-profile-media";
export const JOB_IMAGES_BUCKET = "job-images";

const SERVICE_CATEGORY_LABELS: Record<string, string> = {
  cleaning: "Cleaning",
  cooking: "Cooking",
  pickup_delivery: "Pick up & delivery",
  nanny: "Nanny",
  home_maintenance: "Home Maintenance",
  technical_help: "Technical Help",
  other_help: "Other help",
};

export function parseShareUuid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.trim().match(PROFILE_POST_UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function encodeStoragePath(storagePath: string): string {
  return storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

const DEFAULT_PUBLIC_SITE_ORIGIN = "https://www.tebnu.com";
const API_HOST_RE = /onrender\.com|render\.com|localhost:\d+|127\.0\.0\.1/i;

function normalizeOrigin(raw: string | null | undefined): string {
  return (raw || "").trim().replace(/\/$/, "");
}

function isPublicSiteOrigin(origin: string): boolean {
  if (!/^https?:\/\//i.test(origin)) return false;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    if (!host) return false;
    if (API_HOST_RE.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

/** Public website origin for og:url. Never the API/Render host. */
export function publicSiteOrigin(preferred?: string | null): string {
  const candidates = [
    preferred,
    process.env.PUBLIC_SITE_ORIGIN,
    process.env.WEB_APP_ORIGIN,
    ...(process.env.CORS_ORIGIN?.split(",") ?? []),
    DEFAULT_PUBLIC_SITE_ORIGIN,
  ];
  for (const raw of candidates) {
    const origin = normalizeOrigin(raw);
    if (origin && isPublicSiteOrigin(origin)) return origin;
  }
  return DEFAULT_PUBLIC_SITE_ORIGIN;
}

/** @deprecated use publicSiteOrigin — kept so existing OG callers stay in sync */
export function webAppOrigin(preferred?: string | null): string {
  return publicSiteOrigin(preferred);
}

export function apiPublicOrigin(req?: {
  protocol?: string;
  get?: (header: string) => string | undefined;
}): string {
  const fromEnv = normalizeOrigin(
    process.env.API_PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || "",
  );
  if (fromEnv && /^https?:\/\//i.test(fromEnv)) return fromEnv;
  if (req?.get) {
    const host = req.get("x-forwarded-host") || req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    if (host) return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
  }
  return "";
}

/** Drop the old auto-title “not sure” when-phrase from stored generated copy. */
export function stripLegacyNotSureWhen(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const stripped = value
    .replace(/\s+not[_\s-]?sure\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return stripped || null;
}

export function flattenOgText(value: string | null | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

export function truncateOgText(
  value: string | null | undefined,
  max: number,
): string {
  const text = flattenOgText(value);
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function brandMarkImageUrl(origin: string): string {
  return origin ? `${origin}/tebnu-mark.png` : "";
}

const CATEGORY_ICON_IDS = new Set([
  "cleaning",
  "cooking",
  "pickup_delivery",
  "nanny",
  "home_maintenance",
  "other_help",
  "beauty_personal_care",
  "heavy_lifting_moving",
  "coaching_lessons",
  "shopping_errands",
  "pet_help",
  "elderly_help",
  "paperwork_bureaucracy",
  "event_help",
  "technical_help",
  "digital_creative",
  "religious_community",
]);

function metaString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Category used on a post or request that has no photo of its own. */
export function shareCategoryId(input: {
  postTypeId?: string | null;
  postMetadata?: Record<string, unknown> | null;
  serviceType?: string | null;
  customCategory?: string | null;
  serviceDetails?: Record<string, unknown> | null;
}): string | null {
  const meta = input.postMetadata;
  const details = input.serviceDetails;
  const primary =
    input.postTypeId === "offer_service"
      ? metaString(meta?.service) ?? metaString(meta?.category) ?? metaString(input.serviceType)
      : metaString(meta?.category) ?? metaString(meta?.service) ?? metaString(input.serviceType);
  const custom =
    metaString(meta?.custom_category) ??
    metaString(meta?.other_type) ??
    metaString(input.customCategory) ??
    metaString(details?.other_type);
  if (primary === "other_help" && custom && CATEGORY_ICON_IDS.has(custom)) return custom;
  if (primary && CATEGORY_ICON_IDS.has(primary)) return primary;
  if (custom && CATEGORY_ICON_IDS.has(custom)) return custom;
  return null;
}

export function categoryIconImageUrl(
  origin: string,
  categoryId: string | null | undefined,
): string | null {
  if (!origin || !categoryId || !CATEGORY_ICON_IDS.has(categoryId)) return null;
  return `${origin}/images/share-category/${categoryId}.jpg`;
}

export function publicProfileMediaObjectUrl(storagePath: string): string {
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  const encodedPath = encodeStoragePath(storagePath);
  return `${supabaseUrl}/storage/v1/object/public/${PUBLIC_PROFILE_MEDIA_BUCKET}/${encodedPath}`;
}

export function jobImagesObjectUrl(storagePath: string): string {
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  const clean = storagePath.replace(/^\/+/, "").replace(/^job-images\//, "");
  return `${supabaseUrl}/storage/v1/object/public/${JOB_IMAGES_BUCKET}/${encodeStoragePath(clean)}`;
}

/** Resolve a request/post media path or URL to an absolute public image URL. */
export function absoluteJobShareImageUrl(candidate: string | null | undefined): string | null {
  const trimmed = String(candidate || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  const clean = trimmed.replace(/^\/+/, "");
  if (clean.startsWith(`${PUBLIC_PROFILE_MEDIA_BUCKET}/`)) {
    return publicProfileMediaObjectUrl(clean.slice(PUBLIC_PROFILE_MEDIA_BUCKET.length + 1));
  }
  return jobImagesObjectUrl(clean);
}

export function publicProfileMediaRenderUrl(storagePath: string): string {
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  const encodedPath = encodeStoragePath(storagePath);
  return `${supabaseUrl}/storage/v1/render/image/public/${PUBLIC_PROFILE_MEDIA_BUCKET}/${encodedPath}?width=1200&quality=85`;
}

export function serviceCategoryLabel(categoryId: string | null | undefined): string | null {
  if (!categoryId) return null;
  return SERVICE_CATEGORY_LABELS[categoryId] ?? categoryId.replace(/_/g, " ");
}

type GeneratedCopyLike = {
  title?: string | null;
  short_text?: string | null;
  shortText?: string | null;
  feed_preview?: string | null;
  feedPreview?: string | null;
};

export function parseGeneratedCopy(raw: unknown): GeneratedCopyLike | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return {
    title: typeof o.title === "string" ? stripLegacyNotSureWhen(o.title) : null,
    short_text: stripLegacyNotSureWhen(
      typeof o.short_text === "string"
        ? o.short_text
        : typeof o.shortText === "string"
          ? o.shortText
          : null,
    ),
    feed_preview: stripLegacyNotSureWhen(
      typeof o.feed_preview === "string"
        ? o.feed_preview
        : typeof o.feedPreview === "string"
          ? o.feedPreview
          : null,
    ),
  };
}

function firstFreeTextLine(caption?: string | null): string {
  const text = flattenOgText(caption);
  if (!text) return "";
  return text.split("\n")[0]?.trim() || text;
}

export function resolveShareTitle(input: {
  generatedCopy: GeneratedCopyLike | null;
  postTypeId?: string | null;
  postMetadata?: Record<string, unknown> | null;
  serviceType?: string | null;
  caption?: string | null;
}): string {
  const freeTextTitle = firstFreeTextLine(input.caption);
  if (freeTextTitle) return freeTextTitle;

  if (input.postTypeId === "event") {
    const name = input.postMetadata?.event_name;
    if (typeof name === "string" && name.trim()) return name.trim();
  }

  const aiTitle = stripLegacyNotSureWhen(input.generatedCopy?.title);
  if (aiTitle) return aiTitle;

  const categoryId =
    (input.postMetadata?.category as string | undefined) ??
    (input.postMetadata?.service as string | undefined) ??
    input.serviceType ??
    null;
  const categoryLabel = serviceCategoryLabel(categoryId);
  if (
    (input.postTypeId === "request_help" || input.serviceType) &&
    categoryLabel
  ) {
    return `Help with ${categoryLabel}`;
  }

  const shortText = input.generatedCopy?.short_text?.trim();
  if (shortText) return shortText;

  return "Post on tebnu";
}

export function resolveShareDescription(input: {
  generatedCopy: GeneratedCopyLike | null;
  caption?: string | null;
  title: string;
}): string {
  const caption = flattenOgText(input.caption);
  const title = flattenOgText(input.title);
  if (caption) {
    if (title && caption.toLowerCase().startsWith(title.toLowerCase())) {
      const rest = caption.slice(title.length).trim();
      if (rest) return rest;
    }
    if (title && caption.toLowerCase() !== title.toLowerCase()) return caption;
    return "";
  }

  const text =
    stripLegacyNotSureWhen(input.generatedCopy?.short_text) ||
    stripLegacyNotSureWhen(input.generatedCopy?.feed_preview) ||
    "";
  if (!text) return "";
  if (title && text.toLowerCase() === title.toLowerCase()) return "";
  return text;
}

export type ShareOgMeta = {
  id: string;
  title: string;
  description: string;
  authorName: string;
  imageUrl: string;
  canonicalUrl: string;
  imageWidth?: number;
  imageHeight?: number;
  imageType?: string;
};

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v)(\?|$)/i;

function mediaUrlFromUnknown(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  for (const key of ["url", "src", "public_url", "image", "path", "storage_path"]) {
    const next = rec[key];
    if (typeof next === "string" && next.trim()) return next.trim();
  }
  return null;
}

/** First attached photo on a help request (`service_details.images`, etc.). */
export function firstRequestImageUrl(
  details: Record<string, unknown> | null | undefined,
): string | null {
  if (!details) return null;
  const buckets = [
    details.images,
    details.photos,
    details.media,
    details.attachments,
    details.media_items,
  ];
  const urls: string[] = [];
  for (const bucket of buckets) {
    if (!bucket) continue;
    const list = Array.isArray(bucket) ? bucket : [bucket];
    for (const item of list) {
      const url = mediaUrlFromUnknown(item);
      if (url) urls.push(url);
    }
  }
  const photo = urls.find((url) => !VIDEO_EXT_RE.test(url));
  if (photo) return absoluteJobShareImageUrl(photo);
  const video = urls.find((url) => VIDEO_EXT_RE.test(url));
  if (video) return absoluteJobShareImageUrl(`${video.split("?")[0]}.jpg`);
  return urls[0] ? absoluteJobShareImageUrl(urls[0]) : null;
}

export function buildShareOgHtml(meta: ShareOgMeta): string {
  const rawTitle = stripLegacyNotSureWhen(meta.title) || meta.title;
  const rawDescription = stripLegacyNotSureWhen(meta.description) || meta.description;
  const title = escapeHtml(truncateOgText(rawTitle, 90));
  const descriptionBody = escapeHtml(truncateOgText(rawDescription, 180));
  const fullBodyHtml = escapeHtml(rawDescription || rawTitle);
  const ogDescription = descriptionBody || title;
  const imageUrl = escapeHtml(meta.imageUrl);
  const canonicalUrl = escapeHtml(meta.canonicalUrl);
  const imageType = escapeHtml(meta.imageType || "image/jpeg");
  const imageWidth = meta.imageWidth || 1200;
  const imageHeight = meta.imageHeight || 630;
  const isHebrew = /[\u0590-\u05FF]/.test(`${rawTitle} ${rawDescription}`);
  const htmlLang = isHebrew ? "he" : /[\u0400-\u04FF]/.test(`${rawTitle} ${rawDescription}`) ? "ru" : "en";
  const htmlDir = isHebrew ? "rtl" : "ltr";
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Service",
    name: rawTitle,
    description: rawDescription || rawTitle,
    url: meta.canonicalUrl,
    areaServed: { "@type": "Country", name: "Israel" },
    provider: { "@type": "Organization", name: "Tebnu", url: "https://www.tebnu.com" },
  });

  return `<!DOCTYPE html>
<html lang="${htmlLang}" dir="${htmlDir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${ogDescription}" />
  <meta name="robots" content="index, follow" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="tebnu" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${ogDescription}" />
  <meta property="og:image" content="${imageUrl}" />
  <meta property="og:image:secure_url" content="${imageUrl}" />
  <meta property="og:image:type" content="${imageType}" />
  <meta property="og:image:width" content="${imageWidth}" />
  <meta property="og:image:height" content="${imageHeight}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${ogDescription}" />
  <meta name="twitter:image" content="${imageUrl}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <main>
    <article>
      <h1>${title}</h1>
      <p>${fullBodyHtml}</p>
      <p><a href="${canonicalUrl}">View on tebnu</a></p>
    </article>
    <nav>
      <a href="https://www.tebnu.com/">Tebnu Home</a> ·
      <a href="https://www.tebnu.com/community/feed">Community Feed</a> ·
      <a href="https://www.tebnu.com/searchpage">Browse Offers</a> ·
      <a href="https://www.tebnu.com/browse-requests">Browse Requests</a>
    </nav>
  </main>
</body>
</html>`;
}
