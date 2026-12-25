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

function stripNotSureWhen(value) {
  return flatten(value)
    .replace(/\s+not[_\s-]?sure\b/gi, "")
    .replace(/\s{2,}/g, " ")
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

function jobMediaPublicUrl(supabaseUrl, storagePath) {
  if (!storagePath || typeof storagePath !== "string") return null;
  const trimmed = storagePath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  let clean = trimmed.replace(/^\/+/, "");
  if (clean.startsWith("public-profile-media/")) {
    return mediaPublicUrl(supabaseUrl, clean.slice("public-profile-media/".length));
  }
  if (clean.startsWith("job-images/")) clean = clean.slice("job-images/".length);
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/job-images/${encodeStoragePath(clean)}`;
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

function firstImageFromDetails(supabaseUrl, details, resolveUrl = mediaPublicUrl) {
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
    const url = resolveUrl(supabaseUrl, raw);
    if (url) return url;
  }
  for (const raw of urls) {
    if (!looksLikeVideo(raw, null)) continue;
    const poster = `${String(raw).split("?")[0]}.jpg`;
    const url = resolveUrl(supabaseUrl, poster);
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
    title: stripNotSureWhen(typeof raw.title === "string" ? raw.title : ""),
    short: stripNotSureWhen(
      typeof raw.short_text === "string"
        ? raw.short_text
        : typeof raw.shortText === "string"
          ? raw.shortText
          : "",
    ),
    preview: stripNotSureWhen(
      typeof raw.feed_preview === "string"
        ? raw.feed_preview
        : typeof raw.feedPreview === "string"
          ? raw.feedPreview
          : "",
    ),
  };
}

export default async function handler(req, res) {
  const id = parseShareId(req.query.id);
  const kind = String(req.query.kind || "post").trim();
  if (!id) return res.status(404).send("Not found");

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  const host = req.headers["x-forwarded-host"] || req.headers.host || "www.tebnu.com";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const origin = `${String(proto).split(",")[0].trim()}://${String(host).split(",")[0].trim()}`;
  const isNanny = String(host).toLowerCase().includes("nanny");
  const siteName = isNanny ? "Nanny" : "Tebnu";

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  let title = siteName;
  let description = "";
  let fullBodyText = "";
  let categoryLabel = "";
  let cityLabel = "";
  let priceLabel = "";
  let priceNumber = null;
  let authorName = "";
  let authorId = "";
  let datePublished = "";
  let image = `${origin}/tebnu-mark.png`;
  let videoUrl = null;
  let canonicalPath =
    kind === "request" ? `/requests/${encodeURIComponent(id)}` : `/offers/${encodeURIComponent(id)}`;

  if (kind === "request") {
    let row = null;
    if (supabaseUrl && key) {
      try {
        const reqUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/job_requests?id=eq.${encodeURIComponent(id)}&select=id,notes,service_type,service_details,location_city,client_id,ai_generated_copy,created_at,budget_min,budget_max,hourly_rate&limit=1`;
        const r = await fetch(reqUrl, { headers });
        [row] = r.ok ? await r.json() : [];
      } catch {
        row = null;
      }
    }
    const copy = generatedCopy(row?.ai_generated_copy) || { title: "", short: "", preview: "" };
    const serviceLabel = String(row?.service_type || "help").replace(/_/g, " ");
    const prettyService = serviceLabel.charAt(0).toUpperCase() + serviceLabel.slice(1);
    categoryLabel = prettyService;
    const notes = stripNotSureWhen(row?.notes);
    const details =
      row?.service_details && typeof row.service_details === "object"
        ? row.service_details
        : {};
    const taskSummary = stripNotSureWhen(details.task_summary);
    const city = flatten(row?.location_city);
    cityLabel = city;
    authorId = row?.client_id ? String(row.client_id) : "";
    datePublished = row?.created_at ? String(row.created_at) : "";
    const rateVal = row?.hourly_rate ?? details?.hourly_rate ?? details?.rate;
    const budgetMin = row?.budget_min ?? details?.budget_min;
    const budgetMax = row?.budget_max ?? details?.budget_max;
    if (typeof rateVal === "number" && rateVal > 0) {
      priceNumber = rateVal;
      priceLabel = `₪${rateVal}/hr`;
    } else if (typeof budgetMin === "number" && budgetMin > 0) {
      priceNumber = budgetMin;
      priceLabel = budgetMax && budgetMax > budgetMin ? `₪${budgetMin}–₪${budgetMax}` : `₪${budgetMin}`;
    }
    if (authorId && supabaseUrl && key) {
      try {
        const pr = await fetch(
          `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(authorId)}&select=full_name&limit=1`,
          { headers },
        );
        const [clientProf] = pr.ok ? await pr.json() : [];
        if (clientProf?.full_name) authorName = flatten(clientProf.full_name);
      } catch {
        // ignore
      }
    }
    const freeTextTitle = stripNotSureWhen(notes.split("\n")[0] || taskSummary);
    title = truncate(
      freeTextTitle || copy.title || `Help with ${prettyService}`,
      90,
    );
    description = truncate(
      stripNotSureWhen(
        (notes && notes !== title ? notes : "") ||
          copy.short ||
          copy.preview ||
          [prettyService, city].filter(Boolean).join(" in ") ||
          `${siteName} help request`,
      ),
      180,
    );
    fullBodyText = [notes, taskSummary, copy.short, copy.preview]
      .filter((part, idx, arr) => part && arr.indexOf(part) === idx)
      .join("\n\n");

    const attachedImage = firstImageFromDetails(supabaseUrl, row?.service_details, jobMediaPublicUrl);
    const categoryImage = row?.service_type
      ? `${origin}/images/share-category/${encodeURIComponent(String(row.service_type))}.jpg`
      : null;
    image = attachedImage || categoryImage || `${origin}/tebnu-mark.png`;
  } else {
    let post = null;
    if (supabaseUrl && key) {
      try {
        const postUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profile_posts?id=eq.${encodeURIComponent(id)}&select=id,caption,storage_path,media_type,post_metadata,author_id,post_type_id,custom_category,ai_generated_copy,created_at&limit=1`;
        const r = await fetch(postUrl, { headers });
        [post] = r.ok ? await r.json() : [];
      } catch {
        post = null;
      }
    }

    let author = null;
    if (post?.author_id && supabaseUrl && key) {
      authorId = String(post.author_id);
      const pr = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(post.author_id)}&select=full_name,photo_url,city&limit=1`,
        { headers },
      );
      [author] = pr.ok ? await pr.json() : [];
    }

    authorName = author?.full_name?.trim() || "Member";
    const meta = post?.post_metadata && typeof post.post_metadata === "object" ? post.post_metadata : {};
    const copy = generatedCopy(post?.ai_generated_copy);
    const eventName = flatten(meta.event_name);
    const caption = flatten(post?.caption || meta.title || "");
    const rawCat = String(
      meta.category || meta.service_type || post?.custom_category || post?.post_type_id || "",
    )
      .replace(/[_-]+/g, " ")
      .trim();
    categoryLabel = rawCat === "offer service" ? "Local Help Offer" : rawCat ? rawCat.charAt(0).toUpperCase() + rawCat.slice(1) : "";
    cityLabel = flatten(meta.city || meta.location_city || meta.location || author?.city || "");
    datePublished = post?.created_at ? String(post.created_at) : "";
    const metaRate = meta.hourly_rate ?? meta.rate ?? meta.price;
    if (typeof metaRate === "number" && metaRate > 0) {
      priceNumber = metaRate;
      priceLabel = `₪${metaRate}`;
    } else if (typeof metaRate === "string" && metaRate.trim()) {
      priceLabel = metaRate.trim();
    }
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
    fullBodyText = [caption, flatten(meta.description || meta.details || ""), copy?.short, copy?.preview]
      .filter((part, idx, arr) => part && arr.indexOf(part) === idx)
      .join("\n\n");

    const imagePath = firstPostImagePath(post);
    const resolvedImage = mediaPublicUrl(supabaseUrl, imagePath);
    const mediaItems = Array.isArray(meta.media_items) ? meta.media_items : [];
    const firstVideoItem = mediaItems.find(
      (m) => m && looksLikeVideo(m.storage_path, m.media_type) && m.storage_path,
    );
    const firstVideoPath =
      (looksLikeVideo(post?.storage_path, post?.media_type) && post.storage_path) ||
      firstVideoItem?.storage_path ||
      null;
    if (firstVideoPath) {
      videoUrl = mediaPublicUrl(supabaseUrl, firstVideoPath);
    }

    const apiBase = (
      process.env.API_BASE_URL ||
      process.env.OG_API_BASE_URL ||
      process.env.VITE_API_BASE_URL ||
      "https://mamalama-backend.onrender.com"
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
  const viewUrl = canonical;
  const flatTitle = truncate(title, 90);
  const flatDescription = truncate(description, 180) || flatTitle;
  const ua = String(req.headers["user-agent"] || "");
  const isBot =
    /bot|crawler|spider|GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Google-Extended|Applebot-Extended|DuckAssistBot|Bytespider|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|Applebot|Googlebot|bingbot|Embedly|Iframely|redditbot|Google-InspectionTool|Google-PageRenderer|WhatsApp/i.test(
      ua,
    ) && !/iPhone|iPad|iPod|Android/i.test(ua);
  const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
  const inApp = /FBAN|FBAV|Instagram|Line\/|Twitter|WhatsApp|Messenger/i.test(ua);
  const appUrl =
    !isBot && isMobile && inApp
      ? kind === "request"
        ? `tebnu://jobs/${id}/open`
        : `tebnu://offers/${id}`
      : "";
  const refreshTag = isBot
    ? ""
    : appUrl
      ? ""
      : `<meta http-equiv="refresh" content="0;url=${viewUrl}">`;
  const landingScript = isBot
    ? ""
    : appUrl
      ? `<script>(function(){var a=${JSON.stringify(appUrl)},w=${JSON.stringify(viewUrl)};try{location.href=a;}catch(e){}setTimeout(function(){if(document.visibilityState==="visible")location.replace(w);},900);})();</script>`
      : `<script>location.replace(${JSON.stringify(viewUrl)})</script>`;
  const combinedText = `${flatTitle} ${fullBodyText || flatDescription}`;
  const htmlLang = /[\u0590-\u05FF]/.test(combinedText)
    ? "he"
    : /[\u0400-\u04FF]/.test(combinedText)
      ? "ru"
      : "en";
  const htmlDir = htmlLang === "he" ? "rtl" : "ltr";
  const postJsonLd = {
    "@context": "https://schema.org",
    "@type": kind === "request" ? "Demand" : "Service",
    name: flatTitle,
    description: fullBodyText || flatDescription,
    url: canonical,
    ...(categoryLabel ? { serviceType: categoryLabel } : {}),
    ...(datePublished ? { datePublished } : {}),
    areaServed: cityLabel
      ? {
          "@type": "City",
          name: cityLabel,
          containedInPlace: { "@type": "Country", name: "Israel" },
        }
      : { "@type": "Country", name: "Israel" },
    ...(priceNumber
      ? {
          offers: {
            "@type": "Offer",
            price: String(priceNumber),
            priceCurrency: "ILS",
            url: canonical,
          },
        }
      : {}),
    provider: authorName && authorId
      ? { "@type": "Person", name: authorName, url: `${origin}/profile/${encodeURIComponent(authorId)}` }
      : { "@type": "Organization", name: siteName, url: origin },
  };
  const bodyParagraphs = (fullBodyText || flatDescription)
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("\n    ");
  const metaItems = [
    categoryLabel ? `<span>Category: ${escapeHtml(categoryLabel)}</span>` : "",
    cityLabel ? `<span>Location: ${escapeHtml(cityLabel)}, Israel</span>` : "",
    priceLabel ? `<span>Rate: ${escapeHtml(priceLabel)}</span>` : "",
    authorName && authorId
      ? `<span>Posted by: <a href="${origin}/profile/${encodeURIComponent(authorId)}">${escapeHtml(authorName)}</a></span>`
      : authorName
        ? `<span>Posted by: ${escapeHtml(authorName)}</span>`
        : "",
  ].filter(Boolean);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
  res.send(`<!doctype html><html lang="${htmlLang}" dir="${htmlDir}"><head>
<meta charset="utf-8" />
<title>${escapeHtml(flatTitle)}</title>
<meta name="description" content="${escapeHtml(flatDescription)}" />
<meta name="robots" content="index, follow" />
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
<script type="application/ld+json">${JSON.stringify(postJsonLd)}</script>
${refreshTag}
${landingScript}
</head><body>
  <main>
    <article>
      <h1>${escapeHtml(flatTitle)}</h1>
      ${metaItems.length > 0 ? `<p>${metaItems.join(" · ")}</p>` : ""}
      ${bodyParagraphs}
      <p><a href="${viewUrl}">${escapeHtml(flatTitle)}</a></p>
    </article>
    <nav>
      <a href="${origin}/">Tebnu Home</a> ·
      <a href="${origin}/community/feed">Community Feed</a> ·
      <a href="${origin}/searchpage">Browse Offers</a> ·
      <a href="${origin}/browse-requests">Browse Requests</a>
    </nav>
  </main>
</body></html>`);
}
