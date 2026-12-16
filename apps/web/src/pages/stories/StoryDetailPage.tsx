import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
  defaultStoryCta,
  defaultStoryDescription,
  fetchStoriesLibrary,
  findStoryBySlug,
  readStoriesCache,
  shareStory,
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
import { Button } from "@/components/ui/button";
import { LayoutGrid, Share2 } from "lucide-react";

export default function StoryDetailPage() {
  const { profile } = useAuth();
  const isAdmin = Boolean(profile?.is_admin);
  const navigate = useNavigate();
  const { slug: rawSlug = "" } = useParams();
  const slug = decodeURIComponent(rawSlug).trim();
  const featuredRef = useRef<HTMLElement | null>(null);

  const [library, setLibrary] = useState<StoryVideo[]>(
    () => readStoriesCache() || [],
  );
  const [loading, setLoading] = useState(!library.length);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [copyTick, setCopyTick] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<StoryVideo | null>(null);
  const [removingUrl, setRemovingUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!library.length) setLoading(true);
    void fetchStoriesLibrary()
      .then((videos) => {
        if (!cancelled) setLibrary(videos);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load story");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const story = useMemo(
    () => (slug ? findStoryBySlug(library, slug) : undefined),
    [library, slug],
  );

  const more = useMemo(
    () => library.filter((s) => s.slug !== story?.slug).slice(0, 8),
    [library, story?.slug],
  );

  const cta = story ? defaultStoryCta(story) : null;
  const description = story ? defaultStoryDescription(story) : "";
  const blurb = story ? defaultStoryBlurb(story) : "";
  const eyebrow =
    story?.eyebrow?.trim() ||
    (story?.category
      ? `${story.category.toUpperCase()} · FEATURED STORY`
      : "EVERYDAY LIFE · FEATURED STORY");

  usePageSeo({
    title: story ? `${story.label} · Tebnu Stories` : "Tebnu Stories",
    description,
    path: story ? storyPath(story.slug) : "/stories",
    image: story?.poster || undefined,
  });

  // Jump to the featured block whenever the story changes
  useEffect(() => {
    if (!slug) return;
    setCopyTick((n) => n + 1);
    setShareNote(null);
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      featuredRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [slug]);

  function openStory(next: StoryVideo) {
    if (next.slug === story?.slug) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      featuredRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    navigate(storyPath(next.slug));
  }

  async function onShare() {
    if (!story) return;
    const result = await shareStory(story);
    setShareNote(
      result === "copied"
        ? "Link copied"
        : result === "shared"
          ? "Thanks for sharing"
          : "Could not share",
    );
    window.setTimeout(() => setShareNote(null), 2200);
  }

  async function hideStory(videoUrl: string, goLibrary = false) {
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
      if (goLibrary || story?.url === videoUrl) {
        navigate("/stories");
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not remove story");
    } finally {
      setRemovingUrl(null);
    }
  }

  function applySavedStory(next: StoryVideo) {
    setLibrary((prev) => {
      const without = prev.filter((v) => v.url !== next.url);
      return [next, ...without];
    });
    clearStoriesCache();
    if (story && next.url === story.url && next.slug !== story.slug) {
      navigate(storyPath(next.slug), { replace: true });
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
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        {isAdmin ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200/80 bg-orange-50/70 px-4 py-3 dark:border-orange-500/25 dark:bg-orange-500/10">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              Admin · manage Tebnu Stories library, copy, and uploads
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="gap-1.5 rounded-full">
                <Link to="/stories">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  All Stories
                </Link>
              </Button>
              {story ? (
                <Button asChild size="sm" className="gap-1.5 rounded-full">
                  <Link to={storyPath(story.slug)}>This story page</Link>
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {loading && !story ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
            <Skeleton className="aspect-[9/16] w-full max-w-md rounded-[22px]" />
            <div className="space-y-4 pt-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-10 w-full max-w-lg" />
              <Skeleton className="h-20 w-full max-w-md" />
              <Skeleton className="h-11 w-48 rounded-full" />
            </div>
          </div>
        ) : error && !story ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 dark:border-rose-500/30 dark:bg-rose-500/10">
            <p className="font-semibold text-rose-800 dark:text-white">{error}</p>
            <Link
              to="/stories"
              className="mt-4 inline-flex text-sm font-semibold text-orange-600"
            >
              Browse all stories
            </Link>
          </div>
        ) : !story ? (
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-6 py-10 dark:border-white/10 dark:bg-white/5">
            <p className="text-lg font-bold">Story not found</p>
            <p className="mt-2 text-sm text-muted-foreground">
              This story may have been removed or the link is out of date.
            </p>
            <Link
              to="/stories"
              className="mt-6 inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-400"
            >
              Browse Tebnu Stories
            </Link>
          </div>
        ) : (
          <>
            <section
              ref={featuredRef}
              className="scroll-mt-24 grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center"
            >
              <div
                key={`player-${story.slug}`}
                className="mx-auto w-full max-w-[380px] animate-in fade-in zoom-in-95 duration-300 lg:mx-0"
              >
                <StoryMediaCard
                  story={story}
                  featured
                  showChrome={false}
                />
              </div>
              <div
                key={`copy-${story.slug}-${copyTick}`}
                className="flex flex-col gap-5 animate-in fade-in slide-in-from-right-2 duration-300"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange-500">
                  {eyebrow}
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
                  {story.label}
                </h1>
                {blurb && blurb !== description ? (
                  <p className="max-w-xl text-base font-medium leading-snug text-zinc-800 dark:text-zinc-200 sm:text-lg">
                    {blurb}
                  </p>
                ) : null}
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  {description}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {cta ? (
                    cta.href.startsWith("http://") ||
                    cta.href.startsWith("https://") ? (
                      <a
                        href={cta.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-400"
                      >
                        {cta.label}
                      </a>
                    ) : (
                      <Link
                        to={cta.href}
                        className="inline-flex rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-400"
                      >
                        {cta.label}
                      </Link>
                    )
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void onShare()}
                    className="inline-flex items-center gap-2 rounded-full border border-orange-500/35 px-5 py-2.5 text-sm font-semibold text-orange-600 hover:bg-orange-50 dark:border-orange-400/40 dark:text-orange-400 dark:hover:bg-orange-500/10"
                  >
                    <Share2 className="h-4 w-4" />
                    Share story
                  </button>
                  {shareNote ? (
                    <span className="text-xs font-medium text-muted-foreground">
                      {shareNote}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/stories"
                    className="text-sm font-semibold text-zinc-600 hover:text-orange-600 dark:text-zinc-300"
                  >
                    More stories
                  </Link>
                  {isAdmin ? (
                    <>
                      <StoryAdminCardActions
                        story={story}
                        onEdit={() => setEditing(story)}
                        onDelete={() => void hideStory(story.url, true)}
                        deleting={removingUrl === story.url}
                      />
                      <StoryAdminToolbar onAdd={() => setAddOpen(true)} />
                    </>
                  ) : null}
                </div>
              </div>
            </section>

            {more.length || isAdmin ? (
              <section className="mt-14">
                <div className="mb-5 flex items-end justify-between gap-3">
                  <h2 className="text-xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                    More from Tebnu
                  </h2>
                  <div className="flex items-center gap-3">
                    {isAdmin ? (
                      <StoryAdminToolbar onAdd={() => setAddOpen(true)} />
                    ) : null}
                    <Link
                      to="/stories"
                      className="text-sm font-semibold text-orange-600 hover:text-orange-500"
                    >
                      View all
                    </Link>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {more.map((item) => (
                    <div
                      key={item.slug}
                      className="group flex flex-col gap-2 rounded-[22px] text-left"
                    >
                      <div
                        role="link"
                        tabIndex={0}
                        onClick={() => openStory(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openStory(item);
                          }
                        }}
                        className="cursor-pointer transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/60"
                      >
                        <StoryMediaCard story={item} showChrome staticPreview />
                        <span className="mt-2 block px-0.5 text-sm font-bold text-zinc-900 group-hover:text-orange-600 dark:text-white">
                          {item.label}
                        </span>
                        <span className="mt-1 block px-0.5 text-xs leading-snug text-muted-foreground">
                          {defaultStoryBlurb(item)}
                        </span>
                      </div>
                      {isAdmin ? (
                        <StoryAdminCardActions
                          story={item}
                          onEdit={() => setEditing(item)}
                          onDelete={() => void hideStory(item.url)}
                          deleting={removingUrl === item.url}
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </main>
      <Footer />

      {isAdmin ? (
        <>
          <StoryAdminAddDialog
            open={addOpen}
            onOpenChange={setAddOpen}
            onAdded={(next) => {
              applySavedStory(next);
              navigate(storyPath(next.slug));
            }}
          />
          <StoryAdminEditDialog
            story={editing}
            open={Boolean(editing)}
            onOpenChange={(open) => {
              if (!open) setEditing(null);
            }}
            onSaved={(next) => {
              applySavedStory(next);
              setEditing(null);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
