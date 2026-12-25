const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export default async function handler(req, res) {
  const id = String(req.query.id || "");
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key || !id) return res.status(404).send("Not found");

  const url = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=full_name,photo_url,bio,categories,city&limit=1`;
  const response = await fetch(url, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const [profile] = response.ok ? await response.json() : [];
  if (!profile) return res.status(404).send("Not found");

  const name = profile.full_name?.trim() || "Tebnu member";
  const city = profile.city?.trim() || "";
  const categories = Array.isArray(profile.categories)
    ? profile.categories.map((item) => String(item).replace(/_/g, " ")).join(" · ")
    : "";
  const bio = profile.bio?.trim() || "";
  const description = [bio, city, categories].filter(Boolean).join(" — ") || `${name} on Tebnu`;
  const canonical = `https://www.tebnu.com/profile/${encodeURIComponent(id)}`;
  const image = profile.photo_url || "https://www.tebnu.com/tebnu-mark.png";
  const ua = String(req.headers["user-agent"] || "");
  const isBot =
    /bot|crawler|spider|GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Google-Extended|Applebot-Extended|DuckAssistBot|Bytespider|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|Applebot|Googlebot|bingbot|Embedly|Iframely|redditbot|Google-InspectionTool|Google-PageRenderer|WhatsApp/i.test(
      ua,
    ) && !/iPhone|iPad|iPod|Android/i.test(ua);
  const refreshTag = isBot ? "" : `<meta http-equiv="refresh" content="0;url=${canonical}">`;
  const htmlLang = /[\u0590-\u05FF]/.test(`${name} ${description}`) ? "he" : "en";
  const htmlDir = htmlLang === "he" ? "rtl" : "ltr";
  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    description,
    url: canonical,
    image,
    ...(city ? { homeLocation: { "@type": "Place", name: city } } : {}),
  };

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
  res.send(`<!doctype html><html lang="${htmlLang}" dir="${htmlDir}"><head>
<meta charset="utf-8" />
<title>${escapeHtml(name)} on Tebnu</title>
<meta name="description" content="${escapeHtml(description.slice(0, 180))}" />
<meta name="robots" content="index, follow" />
<meta property="og:type" content="profile">
<meta property="og:site_name" content="Tebnu">
<meta property="og:title" content="${escapeHtml(name)} on Tebnu">
<meta property="og:description" content="${escapeHtml(description.slice(0, 180))}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:url" content="${canonical}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(name)} on Tebnu">
<meta name="twitter:description" content="${escapeHtml(description.slice(0, 180))}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<link rel="canonical" href="${canonical}">
<script type="application/ld+json">${JSON.stringify(personJsonLd)}</script>
${refreshTag}
</head><body><main><article><h1>${escapeHtml(name)}</h1>${city ? `<p>${escapeHtml(city)}</p>` : ""}${categories ? `<p>${escapeHtml(categories)}</p>` : ""}${bio ? `<p>${escapeHtml(bio)}</p>` : ""}<p><a href="${canonical}">View ${escapeHtml(name)} on Tebnu</a></p></article></main></body></html>`);
}
