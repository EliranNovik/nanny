import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import {
  fileVideoLegacyPosterUrl,
  youtubeIdFromUrl,
} from "@/lib/watchPlaylist";
import { storyPath, type StoryVideo } from "@/lib/stories";
import { Loader2, Play, Volume2, VolumeX, X } from "lucide-react";

export function StoryMediaCard({
  story,
  featured = false,
  autoPlay = false,
  showChrome = true,
  linkToStory = false,
  /** Poster-only card (e.g. “More from Tebnu” rail) — click handled by parent */
  staticPreview = false,
  canRemove,
  removing,
  onRemove,
}: {
  story: StoryVideo;
  featured?: boolean;
  autoPlay?: boolean;
  /** Brand footer on idle (library cards). Hidden while playing / featured landing. */
  showChrome?: boolean;
  linkToStory?: boolean;
  staticPreview?: boolean;
  canRemove?: boolean;
  removing?: boolean;
  onRemove?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [posterSrc, setPosterSrc] = useState(story.poster || "");
  const yt = youtubeIdFromUrl(story.url);
  const frameRatio =
    story.aspectRatio ??
    (yt ? (/\/shorts\//i.test(story.url) ? 9 / 16 : 16 / 9) : 9 / 16);
  const immersive = playing || Boolean(yt && (autoPlay || playing));
  const showBrand = showChrome && !immersive;

  useEffect(() => {
    setPosterSrc(story.poster || "");
    setReady(false);
    setPlaying(false);
    setMuted(false);
  }, [story.url, story.poster, autoPlay]);

  useEffect(() => {
    if (staticPreview || !autoPlay || yt) return;
    const el = videoRef.current;
    if (!el) return;

    let cancelled = false;

    async function startPlayback() {
      if (!el || cancelled || !el.paused) return;
      // Prefer sound on; only mute if the browser blocks unmuted autoplay.
      el.muted = false;
      setMuted(false);
      try {
        await el.play();
        if (!cancelled) setPlaying(true);
      } catch {
        if (cancelled) return;
        try {
          el.muted = true;
          setMuted(true);
          await el.play();
          if (!cancelled) setPlaying(true);
        } catch {
          if (!cancelled) setPlaying(false);
        }
      }
    }

    void startPlayback();
    const onReady = () => {
      if (el.paused) void startPlayback();
    };
    el.addEventListener("loadeddata", onReady);
    el.addEventListener("canplay", onReady);
    return () => {
      cancelled = true;
      el.removeEventListener("loadeddata", onReady);
      el.removeEventListener("canplay", onReady);
    };
  }, [autoPlay, yt, story.url, staticPreview]);

  function togglePlay() {
    if (staticPreview || yt) return;
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.muted = muted;
      void el
        .play()
        .then(() => setPlaying(true))
        .catch(() => undefined);
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  function toggleMute(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    const next = !el.muted;
    el.muted = next;
    setMuted(next);
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => undefined);
    }
  }

  const media = (
    <div
      className="relative w-full overflow-hidden bg-[#0B1220]"
      style={{ aspectRatio: String(frameRatio) }}
    >
      {yt ? (
        !staticPreview && playing ? (
          <iframe
            title={story.label}
            src={`https://www.youtube.com/embed/${yt}?autoplay=1&mute=0&rel=0&modestbranding=1`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : posterSrc ? (
          <img
            src={posterSrc}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onLoad={() => setReady(true)}
          />
        ) : null
      ) : staticPreview ? (
        posterSrc ? (
          <img
            src={posterSrc}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onLoad={() => setReady(true)}
            onError={() => {
              if (posterSrc.endsWith(".frame.jpg")) {
                const legacy = fileVideoLegacyPosterUrl(story.url);
                if (legacy && legacy !== posterSrc) {
                  setPosterSrc(legacy);
                  return;
                }
              }
              setPosterSrc("");
            }}
          />
        ) : (
          <video
            src={story.url}
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 h-full w-full object-contain"
          />
        )
      ) : (
        <>
          {posterSrc && !ready ? (
            <img
              src={posterSrc}
              alt=""
              className="absolute inset-0 h-full w-full object-contain opacity-40"
              onError={() => {
                if (posterSrc.endsWith(".frame.jpg")) {
                  const legacy = fileVideoLegacyPosterUrl(story.url);
                  if (legacy && legacy !== posterSrc) {
                    setPosterSrc(legacy);
                    return;
                  }
                }
                setPosterSrc("");
              }}
            />
          ) : null}
          <video
            ref={videoRef}
            src={story.url}
            playsInline
            muted={muted}
            autoPlay={autoPlay}
            preload={featured || autoPlay ? "auto" : "metadata"}
            className={`absolute inset-0 h-full w-full object-contain transition-opacity ${
              ready || playing ? "opacity-100" : "opacity-0"
            }`}
            onLoadedData={() => setReady(true)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePlay();
            }}
          />
        </>
      )}

      {!playing && !staticPreview ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (yt) {
              setPlaying(true);
              return;
            }
            togglePlay();
          }}
          className="absolute left-1/2 top-[46%] z-10 flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-zinc-900/55 text-white backdrop-blur-md transition hover:scale-105"
          aria-label={`Play ${story.label}`}
        >
          <Play className="ml-1 h-7 w-7 fill-white" />
        </button>
      ) : null}

      {staticPreview ? (
        <div className="pointer-events-none absolute left-1/2 top-[46%] z-10 flex h-[64px] w-[64px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-zinc-900/55 text-white backdrop-blur-md">
          <Play className="ml-1 h-6 w-6 fill-white" />
        </div>
      ) : null}

      {autoPlay && playing && !yt && !staticPreview ? (
        <button
          type="button"
          onClick={toggleMute}
          className="absolute bottom-3 right-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/80"
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              Tap for sound
            </>
          ) : (
            <Volume2 className="h-3.5 w-3.5" />
          )}
        </button>
      ) : null}

      {showBrand ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 pb-4 pt-14">
          <div className="flex items-center gap-2.5">
            <img
              src={BRAND_LOGO_SRC}
              alt=""
              className="h-8 w-8 rounded-[10px] object-cover"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold tracking-wide text-orange-400">
                Tebnu
              </div>
              <div className="truncate text-[13px] font-bold leading-snug text-white">
                {story.label}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <article
      className={`relative w-full overflow-hidden rounded-[22px] bg-[#0B1220] shadow-md transition ${
        featured ? "ring-1 ring-orange-400/40" : "ring-0"
      }`}
    >
      {canRemove ? (
        <button
          type="button"
          title="Remove from Stories"
          aria-label="Remove from Stories"
          disabled={removing}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRemove?.();
          }}
          className="absolute right-2 top-2 z-30 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-600 disabled:opacity-50"
        >
          {removing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <X className="h-4 w-4" />
          )}
        </button>
      ) : null}

      {linkToStory ? (
        <Link to={storyPath(story.slug)} className="block">
          {media}
        </Link>
      ) : (
        media
      )}
    </article>
  );
}
