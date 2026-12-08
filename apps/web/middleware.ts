/**
 * Serve Open Graph HTML to link-preview crawlers for shared posts and requests.
 */
const OG_CRAWLER_UA =
  /facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|applebot|Pinterest|Googlebot|bingbot|Embedly|Iframely|redditbot|Google-InspectionTool|Google-PageRenderer/i;

function isOgCrawler(ua: string): boolean {
  if (OG_CRAWLER_UA.test(ua)) return true;
  return /^WhatsApp\//i.test(ua.trim());
}

const PROFILE_POST_UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

function parseShareId(raw: string | null): string | null {
  if (!raw) return null;
  const match = raw.trim().match(PROFILE_POST_UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

function apiBaseUrl(): string | null {
  const apiBase =
    process.env.API_BASE_URL ||
    process.env.OG_API_BASE_URL ||
    process.env.VITE_API_BASE_URL;
  return apiBase ? apiBase.replace(/\/$/, "") : null;
}

async function fetchOgHtml(apiPath: string): Promise<string | null> {
  const apiBase = apiBaseUrl();
  if (!apiBase) return null;

  try {
    const ogRes = await fetch(`${apiBase}${apiPath}`, {
      headers: {
        Accept: "text/html",
        "X-Share-Origin": new URL(request.url).origin,
      },
    });
    if (!ogRes.ok) return null;
    return ogRes.text();
  } catch {
    return null;
  }
}

function ogResponse(html: string): Response {
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const ua = request.headers.get("user-agent") ?? "";
  if (!isOgCrawler(ua)) return undefined;

  let apiPath: string | null = null;

  if (url.pathname.startsWith("/posts/") || url.pathname.startsWith("/offers/")) {
    const prefix = url.pathname.startsWith("/offers/") ? "/offers/" : "/posts/";
    const postId = parseShareId(url.pathname.slice(prefix.length));
    if (postId) {
      apiPath = `/api/og/profile-post/${encodeURIComponent(postId)}`;
    }
  } else if (
    url.pathname.startsWith("/requests/") ||
    url.pathname.startsWith("/open-requests/")
  ) {
    const prefix = url.pathname.startsWith("/open-requests/")
      ? "/open-requests/"
      : "/requests/";
    const requestId = parseShareId(url.pathname.slice(prefix.length));
    if (requestId) {
      apiPath = `/api/og/job-request/${encodeURIComponent(requestId)}`;
    }
  } else if (url.pathname === "/community/feed") {
    const postId = parseShareId(url.searchParams.get("post"));
    const requestId = parseShareId(url.searchParams.get("request"));
    if (postId) {
      apiPath = `/api/og/profile-post/${encodeURIComponent(postId)}`;
    } else if (requestId) {
      apiPath = `/api/og/job-request/${encodeURIComponent(requestId)}`;
    }
  }

  if (!apiPath) return undefined;

  const html = await fetchOgHtml(apiPath);
  if (!html) return undefined;
  return ogResponse(html);
}

export const config = {
  matcher: [
    "/community/feed",
    "/posts/:path*",
    "/offers/:path*",
    "/requests/:path*",
    "/open-requests/:path*",
  ],
};
