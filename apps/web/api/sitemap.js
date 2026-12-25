const SITE_ORIGIN = "https://www.tebnu.com";

const MAIN_CATEGORIES = [
  "cleaning",
  "cooking",
  "pickup_delivery",
  "nanny",
  "home_maintenance",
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
  "other_help",
];

const ISRAEL_CITY_SLUGS = [
  "tel-aviv",
  "jerusalem",
  "haifa",
  "rishon-lezion",
  "petah-tikva",
  "netanya",
  "ashdod",
  "beer-sheva",
  "herzliya",
  "raanana",
  "ramat-gan",
  "holon",
];

const STATIC_URLS = [
  { path: "/", changefreq: "daily", priority: "1.0", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/cleaning", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/cooking", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/pickup_delivery", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/nanny", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/home_maintenance", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/beauty_personal_care", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/heavy_lifting_moving", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/coaching_lessons", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/shopping_errands", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/pet_help", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/elderly_help", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/paperwork_bureaucracy", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/event_help", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/technical_help", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/digital_creative", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/religious_community", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse/other_help", changefreq: "daily", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/public/posts", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/searchpage", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/browse-requests", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/client/helpers", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/community/feed", changefreq: "daily", priority: "0.9", lastmod: "2026-12-20", hreflang: true },
  { path: "/stories", changefreq: "weekly", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/register", changefreq: "monthly", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/about", changefreq: "monthly", priority: "0.8", lastmod: "2026-12-20", hreflang: true },
  { path: "/contact", changefreq: "monthly", priority: "0.6", lastmod: "2026-12-20", hreflang: true },
  { path: "/terms", changefreq: "yearly", priority: "0.3", lastmod: "2026-10-27", hreflang: false },
  { path: "/privacy", changefreq: "yearly", priority: "0.3", lastmod: "2026-10-27", hreflang: false },
  { path: "/disclaimer", changefreq: "yearly", priority: "0.3", lastmod: "2026-10-27", hreflang: false },
];

const escapeXml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function formatLastmod(raw) {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

async function fetchRows(supabaseUrl, key, path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function renderUrlEntry({ loc, lastmod, changefreq, priority, hreflang }) {
  const lines = [`  <url>`, `    <loc>${escapeXml(loc)}</loc>`];
  if (hreflang) {
    lines.push(
      `    <xhtml:link rel="alternate" hreflang="en-IL" href="${escapeXml(loc)}" />`,
      `    <xhtml:link rel="alternate" hreflang="he-IL" href="${escapeXml(`${loc}?lang=he`)}" />`,
      `    <xhtml:link rel="alternate" hreflang="ru-IL" href="${escapeXml(`${loc}?lang=ru`)}" />`,
      `    <xhtml:link rel="alternate" hreflang="fr-IL" href="${escapeXml(`${loc}?lang=fr`)}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(loc)}" />`,
    );
  }
  if (lastmod) lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
  if (changefreq) lines.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`);
  if (priority) lines.push(`    <priority>${escapeXml(priority)}</priority>`);
  lines.push(`  </url>`);
  return lines.join("\n");
}

export default async function handler(_req, res) {
  const entries = STATIC_URLS.map((item) => ({
    loc: `${SITE_ORIGIN}${item.path}`,
    lastmod: item.lastmod,
    changefreq: item.changefreq,
    priority: item.priority,
    hreflang: item.hreflang,
  }));

  for (const cat of MAIN_CATEGORIES) {
    for (const city of ISRAEL_CITY_SLUGS) {
      entries.push({
        loc: `${SITE_ORIGIN}/browse/${cat}/${city}`,
        lastmod: "2026-12-20",
        changefreq: "daily",
        priority: "0.8",
        hreflang: true,
      });
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  let latestFeedDate = new Date().toISOString().slice(0, 10);
  let hasDynamicRows = false;
  if (supabaseUrl && key) {
    const [posts, requests, profiles] = await Promise.all([
      fetchRows(
        supabaseUrl,
        key,
        "profile_posts?select=id,updated_at,created_at&order=created_at.desc&limit=2500",
      ),
      fetchRows(
        supabaseUrl,
        key,
        "job_requests?status=eq.open&select=id,updated_at,created_at&order=created_at.desc&limit=2500",
      ),
      fetchRows(
        supabaseUrl,
        key,
        "profiles?full_name=not.is.null&select=id,updated_at,created_at&order=updated_at.desc.nullslast&limit=2500",
      ),
    ]);
    hasDynamicRows = posts.length > 0 || requests.length > 0 || profiles.length > 0;

    const newestTs = formatLastmod(
      posts[0]?.updated_at || posts[0]?.created_at || requests[0]?.updated_at || requests[0]?.created_at,
    );
    if (newestTs) latestFeedDate = newestTs;
    for (const entry of entries) {
      if (
        entry.loc.endsWith("/community/feed") ||
        entry.loc.endsWith("/public/posts") ||
        entry.loc.endsWith("/searchpage") ||
        entry.loc.endsWith("/browse-requests")
      ) {
        entry.lastmod = latestFeedDate;
      }
    }

    for (const post of posts) {
      if (!post?.id) continue;
      entries.push({
        loc: `${SITE_ORIGIN}/offers/${encodeURIComponent(post.id)}`,
        lastmod: formatLastmod(post.updated_at || post.created_at),
        changefreq: "weekly",
        priority: "0.7",
      });
    }

    for (const reqRow of requests) {
      if (!reqRow?.id) continue;
      entries.push({
        loc: `${SITE_ORIGIN}/requests/${encodeURIComponent(reqRow.id)}`,
        lastmod: formatLastmod(reqRow.updated_at || reqRow.created_at),
        changefreq: "daily",
        priority: "0.7",
      });
    }

    for (const profile of profiles) {
      if (!profile?.id) continue;
      entries.push({
        loc: `${SITE_ORIGIN}/profile/${encodeURIComponent(profile.id)}`,
        lastmod: formatLastmod(profile.updated_at || profile.created_at),
        changefreq: "weekly",
        priority: "0.6",
      });
    }
  }

  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
    ...entries.map(renderUrlEntry),
    `</urlset>`,
  ].join("\n");

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    hasDynamicRows
      ? "public, max-age=300, s-maxage=1800, stale-while-revalidate=86400"
      : "public, max-age=30, s-maxage=60",
  );
  res.status(200).send(xml);
}
