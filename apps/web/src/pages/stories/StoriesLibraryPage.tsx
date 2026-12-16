import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  guestSiteHeaderChromeProps,
  LandingSiteHeader,
} from "@/components/LandingSiteHeader";
import { Footer } from "@/components/Footer";
import { usePageSeo } from "@/lib/seo";
import { useAuth } from "@/context/AuthContext";
import { apiPost } from "@/lib/api";
import {
  clearStoriesCache,
  defaultStoryBlurb,
  fetchStoriesLibrary,
  readStoriesCache,
  storyPath,
  type StoryVideo,
} from "@/lib/stories";
import { StoryMediaCard } from "@/pages/stories/StoryMediaCard";
import {
  StoryAdminAddDialog,
  StoryAdminCardActions,
  StoryAdminEditDialog,
  StoryAdminToolbar,
} from "@/pages/stories/StoryAdminControls";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[22px] bg-zinc-200 dark:bg-zinc-800">
      <Skeleton className="aspect-[2/3] w-full rounded-none" />
    </div>
  );
}

export default function StoriesLibraryPage() {
  const { profile, user } = useAuth();
  const isAdmin = Boolean(profile?.is_admin);
  const isSignedOut = !user;

  const [library, setLibrary] = useState<StoryVideo[]>(
    () => readStoriesCache() || [],
  );
  const [loading, setLoading] = useState(!library.length);
  const [error, setError] = useState<string | null>(null);
  const [removingUrl, setRemovingUrl] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<StoryVideo | null>(null);

  usePageSeo({
    title: "Tebnu Stories",
    description:
      "Small moments. Big differences. Stories, everyday inspiration and a little help from Tebnu.",
    path: "/stories",
  });

  useEffect(() => {
    let cancelled = false;
    if (!library.length) setLoading(true);
    void fetchStoriesLibrary()
      .then((videos) => {
        if (!cancelled) setLibrary(videos);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load stories");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function hideStory(videoUrl: string) {
    if (!isAdmin || removingUrl) return;
    const ok = window.confirm(
      "Remove this story from Tebnu Stories? The file stays in storage.",
    );
    if (!ok) return;
    setRemovingUrl(videoUrl);
    try {
      await apiPost("/api/admin/engagement/watch/hide", { videoUrl });
      setLibrary((prev) => prev.filter((v) => v.url !== videoUrl));
      clearStoriesCache();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not remove story");
    } finally {
      setRemovingUrl(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <LandingSiteHeader
        {...guestSiteHeaderChromeProps}
        hideContactAndLegal
        hideThemeToggle
        className="!bg-white dark:!bg-background"
      />
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange-500">
              Tebnu Stories
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
              Small moments. Big differences.
            </h1>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              Stories, everyday inspiration and a little help from Tebnu.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/onboarding?role=client"
                className="inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-400"
              >
                Get the app
              </Link>
              {isSignedOut ? (
                <Link
                  to="/onboarding"
                  className="inline-flex rounded-full border border-orange-500/35 px-5 py-2.5 text-sm font-semibold text-orange-600 hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-500/10"
                >
                  Create your account
                </Link>
              ) : (
                <Link
                  to="/"
                  className="inline-flex rounded-full border border-orange-500/35 px-5 py-2.5 text-sm font-semibold text-orange-600 hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-500/10"
                >
                  Explore Tebnu
                </Link>
              )}
            </div>
          </div>
          {isAdmin ? <StoryAdminToolbar onAdd={() => setAddOpen(true)} /> : null}
        </div>

        {loading && !library.length ? (
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : error && !library.length ? (
          <div className="max-w-md rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 dark:border-rose-500/30 dark:bg-rose-500/10">
            <p className="font-semibold text-rose-800 dark:text-white">{error}</p>
          </div>
        ) : !library.length && !isAdmin ? (
          <div className="max-w-md rounded-2xl border border-zinc-200 bg-zinc-50 px-6 py-10 dark:border-white/10 dark:bg-white/5">
            <p className="text-base font-semibold">No stories yet</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check back soon for fresh Tebnu stories.
            </p>
          </div>
        ) : (
          <div className="grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {library.map((story) => (
              <div key={story.slug} className="flex flex-col gap-2">
                <StoryMediaCard
                  story={story}
                  linkToStory
                  showChrome
                  canRemove={isAdmin}
                  removing={removingUrl === story.url}
                  onRemove={() => void hideStory(story.url)}
                />
                <Link
                  to={storyPath(story.slug)}
                  className="px-0.5 text-sm font-bold text-zinc-900 hover:text-orange-600 dark:text-white"
                >
                  {story.label}
                </Link>
                <p className="px-0.5 text-xs leading-snug text-muted-foreground">
                  {defaultStoryBlurb(story)}
                </p>
                {isAdmin ? (
                  <StoryAdminCardActions
                    story={story}
                    onEdit={() => setEditing(story)}
                    onDelete={() => void hideStory(story.url)}
                    deleting={removingUrl === story.url}
                  />
                ) : null}
              </div>
            ))}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="relative flex aspect-[2/3] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-[22px] border-2 border-dashed border-orange-400/50 bg-orange-50/60 text-orange-600 transition hover:border-orange-500 hover:bg-orange-50 dark:border-orange-400/40 dark:bg-orange-500/10 dark:text-orange-300"
                aria-label="Add story"
              >
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-orange-500 text-white shadow-md">
                  <Plus className="h-8 w-8" strokeWidth={2.5} />
                </span>
                <span className="text-sm font-bold">Add video</span>
              </button>
            ) : null}
          </div>
        )}
      </main>
      <Footer />

      {isAdmin ? (
        <>
          <StoryAdminAddDialog
            open={addOpen}
            onOpenChange={setAddOpen}
            onAdded={(story) => {
              setLibrary((prev) => [
                story,
                ...prev.filter((v) => v.url !== story.url),
              ]);
            }}
          />
          <StoryAdminEditDialog
            story={editing}
            open={Boolean(editing)}
            onOpenChange={(open) => {
              if (!open) setEditing(null);
            }}
            onSaved={(story) => {
              setLibrary((prev) =>
                prev.map((v) => (v.url === story.url ? story : v)),
              );
              setEditing(null);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
