import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { decodeWatchPlaylist } from "@/lib/watchPlaylist";
import {
  deterministicStorySlug,
  ensureStorySlug,
  fetchStoriesLibrary,
  readStoriesCache,
  storyPath,
} from "@/lib/stories";

/**
 * Compat for old email links: /watch and /watch?p=…
 * Resolves the featured video and sends visitors to /stories/:slug.
 */
export default function WatchRedirectPage() {
  const [params] = useSearchParams();
  const encoded = params.get("p")?.trim() || "";
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function resolve() {
      const playlist = encoded ? decodeWatchPlaylist(encoded) : null;
      const start = playlist?.videos[playlist.startIndex];

      if (!start) {
        if (!cancelled) setTarget("/stories");
        return;
      }

      try {
        const cached = readStoriesCache();
        const library = cached?.length ? cached : await fetchStoriesLibrary();
        const match = library.find((s) => s.url === start.url);
        const slug =
          match?.slug ||
          ensureStorySlug({
            url: start.url,
            label: start.label,
            slug: deterministicStorySlug(start.label, start.url),
          });
        if (!cancelled) setTarget(storyPath(slug));
      } catch {
        const slug = deterministicStorySlug(start.label, start.url);
        if (!cancelled) setTarget(storyPath(slug));
      }
    }

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [encoded]);

  if (!target) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-muted-foreground dark:bg-zinc-950">
        Opening story…
      </div>
    );
  }

  return <Navigate to={target} replace />;
}
