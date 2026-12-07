const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function mediaPublicUrl(supabaseUrl, storagePath) {
  if (!storagePath || typeof storagePath !== "string") return null;
  const trimmed = storagePath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/public-profile-media/${trimmed.replace(/^\/+/, "")}`;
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
  for (const key of ["images", "photos", "media", "attachments"]) {
    const arr = obj[key];
    if (!Array.isArray(arr)) continue;
    for (const entry of arr) {
      if (typeof entry === "string") {
        const u = mediaPublicUrl(supabaseUrl, entry);
        if (u) return u;
      } else if (entry && typeof entry === "object") {
        const raw =
          entry.url ||
          entry.uri ||
          entry.public_url ||
          entry.src ||
          entry.image ||
          entry.path ||
          entry.storage_path;
        const u = mediaPublicUrl(supabaseUrl, raw);
        if (u) return u;
      }
    }
  }
  return null;
}

export default async function handler(req, res) {
  const id = String(req.query.id || "").trim();
  const kind = String(req.query.kind || "post").trim();
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key || !id) return res.status(404).send("Not found");

  const host = req.headers["x-forwarded-host"] || req.headers.host || "www.tebnu.com";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const origin = `${proto}://${host}`;
  const isNanny = String(host).toLowerCase().includes("nanny");
  const siteName = isNanny ? "Nanny" : "Tebnu";

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  let title = siteName;
  let description = "";
  let image = `${origin}/brand-mark.png`;
  let videoUrl = null;
  let canonicalPath = kind === "request" ? `/requests/${encodeURIComponent(id)}` : `/posts/${encodeURIComponent(id)}`;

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

    const authorName = author?.full_name?.trim() || "Member";
    const serviceLabel = String(row.service_type || "Help request").replace(/_/g, " ");
    title = `${serviceLabel.charAt(0).toUpperCase() + serviceLabel.slice(1)} request by ${authorName}`;
    description = String(row.notes || "").trim() || row.location_address || row.city || `${siteName} community request`;
    image =
      firstImageFromDetails(supabaseUrl, row.service_details) ||
      author?.photo_url ||
      `${origin}/brand-mark.png`;
  } else {
    const postUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profile_posts?id=eq.${encodeURIComponent(id)}&select=id,caption,storage_path,media_type,post_metadata,author_id,post_type_id,custom_category&limit=1`;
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
    const caption = String(post.caption || meta.event_title || meta.title || "")
      .replace(/\s+/g, " ")
      .trim();
    title = caption ? `${authorName}: ${caption.slice(0, 70)}` : `${authorName} on ${siteName}`;
    description = caption || `${siteName} community post`;

    const mediaItems = Array.isArray(meta.media_items) ? meta.media_items : [];
    const firstImageItem = mediaItems.find(
      (m) => m && m.storage_path && (m.media_type === "image" || !m.media_type),
    );
    const firstMediaPath =
      (post.storage_path && (post.media_type === "image" || !post.media_type) ? post.storage_path : null) ||
      firstImageItem?.storage_path ||
      null;
    const resolvedImage = mediaPublicUrl(supabaseUrl, firstMediaPath);

    const firstVideoItem = mediaItems.find((m) => m && m.media_type === "video" && m.storage_path);
    const firstVideoPath =
      (post.media_type === "video" && post.storage_path) || firstVideoItem?.storage_path || null;
    if (firstVideoPath) {
      videoUrl = mediaPublicUrl(supabaseUrl, firstVideoPath);
    }

    const apiBase = (process.env.API_BASE_URL || process.env.OG_API_BASE_URL || process.env.VITE_API_BASE_URL || "")
      .split(",")[0]
      .trim()
      .replace(/\/$/, "");
    image =
      (firstMediaPath && apiBase
        ? `${apiBase}/api/og/profile-post/${encodeURIComponent(id)}/image`
        : resolvedImage) ||
      author?.photo_url ||
      `${origin}/brand-mark.png`;
  }

  const canonical = `${origin}${canonicalPath}`;
  const flatTitle = String(title).replace(/\s+/g, " ").trim();
  const flatDescription = String(description).replace(/\s+/g, " ").trim();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
  res.send(`<!doctype html><html><head>
<title>${escapeHtml(flatTitle)}</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="${escapeHtml(siteName)}">
<meta property="og:title" content="${escapeHtml(flatTitle)}">
<meta property="og:description" content="${escapeHtml(flatDescription)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:secure_url" content="${escapeHtml(image)}">
<meta property="og:image:type" content="image/jpeg">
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
