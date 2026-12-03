import { createHash } from "crypto";

/** URL-safe slug from a story title. */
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

/** Deterministic slug for library videos that are not curated rows. */
export function deterministicStorySlug(label: string, url: string): string {
  const base = slugifyStoryLabel(label);
  const hash = createHash("sha1")
    .update(url.trim())
    .digest("hex")
    .slice(0, 6);
  return `${base}-${hash}`;
}
