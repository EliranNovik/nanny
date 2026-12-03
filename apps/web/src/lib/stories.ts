import { COMMUNITY_FEED_HELP_TYPE_IDS, globalCommunityFeedPath } from "@/lib/communityFeedNav";
import {
  posterForWatchVideo,
  type WatchVideo,
} from "@/lib/watchPlaylist";

export type StoryVideo = WatchVideo & {
  poster?: string | null;
  source?: string;
  sourceName?: string;
  slug: string;
  description?: string | null;
  eyebrow?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  category?: string | null;
  aspectRatio?: number;
};

export type StoryCta = { label: string; href: string };

const LIBRARY_CACHE_KEY = "tebnu-stories-library-v1";
const LIBRARY_CACHE_MS = 60_000;

export function slugifyStoryLabel(label: string): string {
  const base = (label || "story")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  return base || "story";
}

/** Deterministic slug matching the API helper (label + short url hash). */
export function deterministicStorySlug(label: string, url: string): string {
  const base = slugifyStoryLabel(label);
  let hash = 0;
  const input = url.trim();
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  // Prefer Web Crypto when available for closer parity; fallback to djb2-ish
  const short = hash.toString(16).padStart(6, "0").slice(0, 6);
  return `${base}-${short}`;
}

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (import.meta.env.DEV) {
    if (
      !configured ||
      configured.includes("localhost:4000") ||
      configured.includes("127.0.0.1:4000")
    ) {
      return "";
    }
    return configured;
  }
  return configured || "";
}

export const STORIES_API_BASE = resolveApiBase();

export function ensureStorySlug(video: {
  url: string;
  label: string;
  slug?: string | null;
}): string {
  if (video.slug?.trim()) return video.slug.trim();
  return deterministicStorySlug(video.label || "story", video.url);
}

export function normalizeStory(raw: Partial<StoryVideo> & WatchVideo): StoryVideo {
  const label = (raw.label || "Watch video").trim() || "Watch video";
  const url = raw.url.trim();
  return {
    url,
    label,
    poster: raw.poster ?? posterForWatchVideo({ url, label }),
    source: raw.source,
    sourceName: raw.sourceName,
    slug: ensureStorySlug({ url, label, slug: raw.slug }),
    description: raw.description ?? null,
    eyebrow: raw.eyebrow ?? null,
    ctaLabel: raw.ctaLabel ?? null,
    ctaHref: raw.ctaHref ?? null,
    category: raw.category ?? null,
    aspectRatio: raw.aspectRatio,
  };
}

type StoryTopic =
  | "nanny"
  | "cleaning"
  | "maintenance"
  | "cooking"
  | "discover"
  | "helper"
  | "general";

function storyTopic(label: string): StoryTopic {
  const t = (label || "").toLowerCase();
  if (/nanny|babysit|date\s*night|childcare|kids?/.test(t)) return "nanny";
  if (/clean|mess|apartment|tidy/.test(t)) return "cleaning";
  if (/handyman|maintenance|repair|fix/.test(t)) return "maintenance";
  if (/cook|meal|kitchen/.test(t)) return "cooking";
  if (/what is tebnu|discover tebnu|about tebnu/.test(t)) return "discover";
  if (/helper|earn|income|side hustle|become/.test(t)) return "helper";
  return "general";
}

/** Short line under story cards in grids / “More from Tebnu”. */
export function defaultStoryBlurb(
  story: Pick<StoryVideo, "label" | "description" | "category">,
): string {
  if (story.description?.trim()) {
    const one = story.description.trim().split(/\n+/)[0] || "";
    return one.length > 110 ? `${one.slice(0, 107).trimEnd()}…` : one;
  }
  switch (storyTopic(story.label)) {
    case "nanny":
      return "Make time for yourselves — trusted local babysitting nearby.";
    case "cleaning":
      return "A fresher home starts with a little help around the house.";
    case "maintenance":
      return "Small fixes, big relief — find a local handyman fast.";
    case "cooking":
      return "Good food, less stress — connect with cooks near you.";
    case "discover":
      return "How Tebnu helps neighbors get everyday tasks done.";
    case "helper":
      return "Turn your skills into flexible local income.";
    default:
      return story.category?.trim()
        ? `${story.category.trim()} · Everyday help from Tebnu`
        : "Everyday inspiration and a little help from Tebnu.";
  }
}

/** Longer body copy for the featured story landing. */
export function defaultStoryDescription(
  story: Pick<StoryVideo, "label" | "description">,
): string {
  if (story.description?.trim()) return story.description.trim();
  switch (storyTopic(story.label)) {
    case "nanny":
      return "Between work, family and everyday responsibilities, finding a moment for yourselves isn’t always easy. Discover how Tebnu helps you find trusted local babysitters so date night — or a quiet evening — can actually happen.";
    case "cleaning":
      return "A tidy space can change how the whole day feels. Tebnu connects you with nearby helpers for cleaning and home care, so you can reclaim time for what matters more.";
    case "maintenance":
      return "That one repair shouldn’t take over your week. Find reliable local handymen through Tebnu and get everyday fixes handled without the hassle.";
    case "cooking":
      return "Home-cooked comfort without the scramble. Tebnu helps you find local cooking help so meals feel easier — and evenings feel lighter.";
    case "discover":
      return "Tebnu is a local help app for everyday life. Browse real neighbors offering cleaning, childcare, cooking, errands and more — or post what you need and get matched nearby.";
    case "helper":
      return "Your skills can help someone down the street — and earn you flexible income. Join Tebnu as a helper and offer the services you’re already great at.";
    default:
      return "A little help can change your entire day. Between work, family and everyday responsibilities, finding a moment for yourself isn’t always easy. Discover how Tebnu makes finding local help simpler.";
  }
}

export function defaultStoryCta(story: Pick<StoryVideo, "label" | "ctaLabel" | "ctaHref">): StoryCta {
  if (story.ctaLabel?.trim() && story.ctaHref?.trim()) {
    return { label: story.ctaLabel.trim(), href: story.ctaHref.trim() };
  }

  const feed = (category: "nanny" | "cleaning" | "home_maintenance" | "cooking") =>
    globalCommunityFeedPath({
      category,
      types: COMMUNITY_FEED_HELP_TYPE_IDS,
    });

  switch (storyTopic(story.label)) {
    case "nanny":
      return { label: "Find a babysitter", href: feed("nanny") };
    case "cleaning":
      return { label: "Find cleaning help", href: feed("cleaning") };
    case "maintenance":
      return { label: "Find a local handyman", href: feed("home_maintenance") };
    case "cooking":
      return { label: "Find cooking help", href: feed("cooking") };
    case "discover":
      return { label: "Discover Tebnu", href: "/onboarding?role=client" };
    case "helper":
      return { label: "Become a helper", href: "/onboarding?role=freelancer" };
    default:
      if (story.ctaLabel?.trim()) {
        return {
          label: story.ctaLabel.trim(),
          href: story.ctaHref?.trim() || "/onboarding?role=client",
        };
      }
      return { label: "Find help near you", href: "/onboarding?role=client" };
  }
}

export function storyPath(slug: string): string {
  return `/stories/${encodeURIComponent(slug)}`;
}

export function storyShareUrl(slug: string): string {
  if (typeof window === "undefined") return `https://www.tebnu.com${storyPath(slug)}`;
  return `${window.location.origin}${storyPath(slug)}`;
}

export async function shareStory(story: Pick<StoryVideo, "slug" | "label" | "description">) {
  const url = storyShareUrl(story.slug);
  const title = story.label || "Tebnu Stories";
  const text = story.description?.trim() || "A story from Tebnu";
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return "shared" as const;
    }
  } catch {
    // fall through to clipboard
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied" as const;
  } catch {
    return "failed" as const;
  }
}

export function readStoriesCache(): StoryVideo[] | null {
  try {
    const raw = sessionStorage.getItem(LIBRARY_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as { at: number; videos: StoryVideo[] };
    if (
      cached?.videos?.length &&
      Date.now() - cached.at < LIBRARY_CACHE_MS
    ) {
      return cached.videos.map((v) => normalizeStory(v));
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeStoriesCache(videos: StoryVideo[]) {
  try {
    sessionStorage.setItem(
      LIBRARY_CACHE_KEY,
      JSON.stringify({ at: Date.now(), videos }),
    );
  } catch {
    // ignore quota
  }
}

export function clearStoriesCache() {
  try {
    sessionStorage.removeItem(LIBRARY_CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchStoriesLibrary(): Promise<StoryVideo[]> {
  const res = await fetch(`${STORIES_API_BASE}/api/engagement/watch/videos`);
  const data = (await res.json().catch(() => ({}))) as {
    videos?: Array<Partial<StoryVideo> & WatchVideo>;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Could not load stories");
  const videos = (data.videos || []).map((v) => normalizeStory(v));
  writeStoriesCache(videos);
  return videos;
}

export function findStoryBySlug(
  stories: StoryVideo[],
  slug: string,
): StoryVideo | undefined {
  const key = decodeURIComponent(slug).trim().toLowerCase();
  return stories.find((s) => s.slug.toLowerCase() === key);
}
