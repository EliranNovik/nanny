const PROFILE_POST_UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|avif)(\?|$)/i;
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v)(\?|$)/i;

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function parseShareId(raw) {
  if (!raw) return null;
  const match = String(raw).trim().match(PROFILE_POST_UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

function flatten(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(value, max) {
  const text = flatten(value);
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function encodeStoragePath(storagePath) {
  return storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function mediaPublicUrl(supabaseUrl, storagePath) {
  if (!storagePath || typeof storagePath !== "string") return null;
  const trimmed = storagePath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/public-profile-media/${encodeStoragePath(trimmed.replace(/^\/+/, ""))}`;
}

function looksLikeVideo(path, mediaType) {
  if (mediaType === "video") return true;
  if (mediaType === "image") return false;
  return VIDEO_EXT_RE.test(String(path || ""));
}

function looksLikeImage(path, mediaType) {
  if (mediaType === "image") return true;
  if (mediaType === "video") return false;
  return IMAGE_EXT_RE.test(String(path || "")) || Boolean(path);
}

function firstUrlFromUnknown(value) {
  if (!value) return null;
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstUrlFromUnknown(entry);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === "object") {
    return (
      firstUrlFromUnknown(value.url) ||
      firstUrlFromUnknown(value.uri) ||
      firstUrlFromUnknown(value.public_url) ||
      firstUrlFromUnknown(value.src) ||
      firstUrlFromUnknown(value.image) ||
      firstUrlFromUnknown(value.path) ||
      firstUrlFromUnknown(value.storage_path) ||
      null
    );
  }
  return null;
}

function collectDetailUrls(value, out = []) {
  if (!value) return out;
  if (typeof value === "string") {
    if (value.trim()) out.push(value.trim());
    return out;
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectDetailUrls(entry, out);
    return out;
  }
  if (typeof value === "object") {
    const found = firstUrlFromUnknown(value);
    if (found) out.push(found);
  }
  return out;
}

function firstImageFromDetails(supabaseUrl, details) {
  let obj = details;
  if (typeof obj === "string") {
    try {
      obj = JSON.parse(obj);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object") return null;
  const urls = [];
  for (const key of ["images", "photos", "media", "attachments", "media_items"]) {
    collectDetailUrls(obj[key], urls);
  }
  for (const raw of urls) {
    if (looksLikeVideo(raw, null)) continue;
    const url = mediaPublicUrl(supabaseUrl, raw);
    if (url) return url;
  }
  for (const raw of urls) {
    if (!looksLikeVideo(raw, null)) continue;
    const poster = `${String(raw).split("?")[0]}.jpg`;
    const url = mediaPublicUrl(supabaseUrl, poster);
    if (url) return url;
  }
  return null;
}

function firstPostImagePath(post) {
  const meta = post?.post_metadata && typeof post.post_metadata === "object" ? post.post_metadata : {};
  const items = Array.isArray(meta.media_items) ? meta.media_items : [];

  const candidates = [];
  if (post?.storage_path) {
    candidates.push({ path: post.storage_path, type: post.media_type });
  }
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const path = item.storage_path || item.url || item.src || item.path;
    if (path) candidates.push({ path, type: item.media_type });
  }
  for (const key of ["cover_image", "cover_url", "image_url", "photo_url", "flyer"]) {
    if (typeof meta[key] === "string" && meta[key].trim()) {
      candidates.push({ path: meta[key], type: "image" });
    }
  }

  const image = candidates.find((c) => looksLikeImage(c.path, c.type) && !looksLikeVideo(c.path, c.type));
  if (image) return image.path;
  const any = candidates.find((c) => c.path && !looksLikeVideo(c.path, c.type));
  return any?.path || null;
}

function generatedCopy(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    title: typeof raw.title === "string" ? raw.title : "",
    short:
      typeof raw.short_text === "string"
        ? raw.short_text
        : typeof raw.shortText === "string"
          ? raw.shortText
          : "",
    preview:
      typeof raw.feed_preview === "string"
        ? raw.feed_preview
        : typeof raw.feedPreview === "string"
          ? raw.feedPreview
          : "",
  };
}

export default async function handler(req, res) {
  const id = parseShareId(req.query.id);
  const kind = String(req.query.kind || "post").trim();
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key || !id) return res.status(404).send("Not found");

  const host = req.headers["x-forwarded-host"] || req.headers.host || "www.tebnu.com";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const origin = `${String(proto).split(",")[0].trim()}://${String(host).split(",")[0].trim()}`;
  const isNanny = String(host).toLowerCase().includes("nanny");
  const siteName = isNanny ? "Nanny" : "Tebnu";

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  let title = siteName;
  let description = "";
  let image = `${origin}/tebnu-mark.png`;
  let videoUrl = null;
  let canonicalPath =
    kind === "request" ? `/requests/${encodeURIComponent(id)}` : `/offers/${encodeURIComponent(id)}`;

  if (kind === "request") {
    const reqUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/job_requests?id=eq.${encodeURIComponent(id)}&select=id,notes,service_type,service_details,location_address,city,client_id&limit=1`;
    const r = await fetch(reqUrl, { headers });
    const [row] = r.ok ? await r.json() : [];
    if (!row) return res.status(404).send("Not found");

    let author = null;
    if (row.client_id) {
      const pr = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(row.client_id)}&select=full_name,photo_url&limit=1`,
        { headers },
      );
      [author] = pr.ok ? await pr.json() : [];
    }

    const serviceLabel = String(row.service_type || "Help request").replace(/_/g, " ");
    title = `Help with ${serviceLabel.charAt(0).toUpperCase() + serviceLabel.slice(1)}`;
    description = flatten(row.notes) || row.location_address || row.city || `${siteName} community request`;
    const attachedImage = firstImageFromDetails(supabaseUrl, row.service_details);
    const apiBase = (
      process.env.API_BASE_URL ||
      process.env.OG_API_BASE_URL ||
      process.env.VITE_API_BASE_URL ||
      ""
    )
      .split(",")[0]
      .trim()
      .replace(/\/$/, "");
    image =
      (attachedImage && apiBase
        ? `${apiBase}/api/og/job-request/${encodeURIComponent(id)}/image`
        : attachedImage) ||
      attachedImage ||
      `${origin}/tebnu-mark.png`;
  } else {
    const postUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profile_posts?id=eq.${encodeURIComponent(id)}&select=id,caption,storage_path,media_type,post_metadata,author_id,post_type_id,custom_category,ai_generated_copy&limit=1`;
    const r = await fetch(postUrl, { headers });
    const [post] = r.ok ? await r.json() : [];
    if (!post) return res.status(404).send("Not found");

    let author = null;
    if (post.author_id) {
      const pr = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(post.author_id)}&select=full_name,photo_url&limit=1`,
        { headers },
      );
      [author] = pr.ok ? await pr.json() : [];
    }

    const authorName = author?.full_name?.trim() || "Member";
    const meta = post.post_metadata && typeof post.post_metadata === "object" ? post.post_metadata : {};
    const copy = generatedCopy(post.ai_generated_copy);
    const eventName = flatten(meta.event_name);
    const caption = flatten(post.caption || meta.title || "");
    title = truncate(
      copy?.title ||
        eventName ||
        caption ||
        `${authorName} on ${siteName}`,
      90,
    );
    description = truncate(
      copy?.short || copy?.preview || caption || eventName || `${siteName} community post`,
      180,
    );

    const imagePath = firstPostImagePath(post);
    const resolvedImage = mediaPublicUrl(supabaseUrl, imagePath);
    const mediaItems = Array.isArray(meta.media_items) ? meta.media_items : [];
    const firstVideoItem = mediaItems.find(
      (m) => m && looksLikeVideo(m.storage_path, m.media_type) && m.storage_path,
    );
    const firstVideoPath =
      (looksLikeVideo(post.storage_path, post.media_type) && post.storage_path) ||
      firstVideoItem?.storage_path ||
      null;
    if (firstVideoPath) {
      videoUrl = mediaPublicUrl(supabaseUrl, firstVideoPath);
    }

    const apiBase = (
      process.env.API_BASE_URL ||
      process.env.OG_API_BASE_URL ||
      process.env.VITE_API_BASE_URL ||
      ""
    )
      .split(",")[0]
      .trim()
      .replace(/\/$/, "");

    image =
      (imagePath && apiBase
        ? `${apiBase}/api/og/profile-post/${encodeURIComponent(id)}/image`
        : resolvedImage) ||
      resolvedImage ||
      author?.photo_url ||
      `${origin}/tebnu-mark.png`;
  }

  const canonical = `${origin}${canonicalPath}`;
  const flatTitle = truncate(title, 90);
  const flatDescription = truncate(description, 180);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
  res.send(`<!doctype html><html><head>
<title>${escapeHtml(flatTitle)}</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="${escapeHtml(siteName)}">
<meta property="og:title" content="${escapeHtml(flatTitle)}">
<meta property="og:description" content="${escapeHtml(flatDescription)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:secure_url" content="${escapeHtml(image)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${canonical}">
${videoUrl ? `<meta property="og:video" content="${escapeHtml(videoUrl)}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(flatTitle)}">
<meta name="twitter:description" content="${escapeHtml(flatDescription)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<link rel="canonical" href="${canonical}">
<meta http-equiv="refresh" content="0;url=${canonical}">
</head><body><a href="${canonical}">${escapeHtml(flatTitle)}</a></body></html>`);
}
