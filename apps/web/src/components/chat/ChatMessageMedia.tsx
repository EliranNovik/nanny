import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImageIcon, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  loadChatImage,
  peekChatImage,
  peekChatImageDims,
} from "@/lib/chatMediaCache";

type ChatMessageMediaProps = {
  src: string;
  alt?: string;
  type: "image" | "video";
  isOwn: boolean;
  onImageClick?: () => void;
  /** Square the bottom edge so a caption bubble can sit flush against the media. */
  flushBottom?: boolean;
  /** Optional footer overlay (WhatsApp-style time + ticks). */
  footer?: ReactNode;
};

type MediaDimensions = { width: number; height: number };

function MediaFailedNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onRetry();
      }}
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-zinc-900/75 px-4 text-center text-white"
    >
      <ImageIcon className="h-6 w-6" aria-hidden />
      <span className="text-sm font-semibold">Couldn’t load this file</span>
      <span className="text-xs font-medium text-white/80">Tap to try again</span>
    </button>
  );
}

function MediaLoadingOverlay() {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/20">
      <Loader2
        className="h-7 w-7 animate-spin text-white drop-shadow-md"
        aria-hidden
      />
      <span className="sr-only">Loading media</span>
    </div>
  );
}

function mediaShellClass(isLandscape: boolean | null, flushBottom: boolean) {
  return cn(
    "relative max-w-full min-w-[11rem] overflow-hidden rounded-2xl",
    flushBottom && "rounded-b-none",
    "border border-slate-200/80 bg-zinc-100/90 shadow-md",
    flushBottom && "border-b-0 shadow-none",
    "dark:border-white/10 dark:bg-zinc-900/80",
    !flushBottom && "transition duration-300 hover:scale-[1.01] active:scale-[0.99]",
    isLandscape === null && "aspect-[4/3] w-72 min-h-[16rem]",
    isLandscape === false && "max-h-[min(72vh,640px)]",
    isLandscape === true && "max-h-[min(58vh,520px)]",
  );
}

/** Definite pixel width. A percentage here collapses to 0 inside the shrink-to-fit chat row. */
function mediaFrameWidth(dims: MediaDimensions, isLandscape: boolean) {
  const ratio = dims.width / Math.max(1, dims.height);
  const heightCap = isLandscape ? 520 : 640;
  const widthCap = isLandscape ? 840 : 560;
  return Math.max(180, Math.min(widthCap, Math.round(heightCap * ratio)));
}

function mediaObjectClass() {
  return cn(
    "h-full w-full object-contain object-center transition-opacity duration-300",
  );
}

export function ChatMessageMedia({
  src,
  alt,
  type,
  isOwn: _isOwn,
  onImageClick,
  flushBottom = false,
  footer,
}: ChatMessageMediaProps) {
  const known = type === "image" ? peekChatImage(src) : null;
  const knownDims = type === "image" ? peekChatImageDims(src) : null;
  const [loaded, setLoaded] = useState(Boolean(known));
  const [failed, setFailed] = useState(false);
  const [dims, setDims] = useState<MediaDimensions | null>(
    known ? { width: known.width, height: known.height } : knownDims,
  );
  const [shownSrc, setShownSrc] = useState(known?.url ?? "");
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  const retry = () => {
    setFailed(false);
    setLoaded(false);
    setShownSrc("");
    setAttempt((value) => value + 1);
  };

  const isLandscape = dims ? dims.width > dims.height : null;

  const shellStyle = {
    ...(dims && isLandscape !== null
      ? {
          aspectRatio: `${dims.width} / ${dims.height}`,
          width: `${mediaFrameWidth(dims, isLandscape)}px`,
          maxWidth: "100%",
        }
      : {}),
    ...(flushBottom
      ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
      : {}),
  };

  useEffect(() => {
    if (type !== "image") {
      setLoaded(false);
      setFailed(false);
      setDims(null);
      return;
    }
    const cached = attempt === 0 ? peekChatImage(src) : null;
    if (cached) {
      setShownSrc(cached.url);
      setDims({ width: cached.width, height: cached.height });
      setLoaded(true);
      setFailed(false);
      return;
    }
    const storedDims = peekChatImageDims(src);
    setDims(storedDims);
    setLoaded(false);
    setFailed(false);
    let cancelled = false;
    void loadChatImage(src, { fresh: attempt > 0 })
      .then((entry) => {
        if (cancelled) return;
        setShownSrc(entry.url);
        setDims({ width: entry.width, height: entry.height });
        setLoaded(true);
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        // The optimized copy failed. Keep showing the original file.
        setShownSrc((current) => current || src);
      });
    return () => {
      cancelled = true;
    };
  }, [src, type, attempt]);

  const shell = mediaShellClass(isLandscape, flushBottom);
  const objectClass = mediaObjectClass();

  if (type === "video") {
    return (
      <div className={shell} style={shellStyle}>
        <div
          className="absolute inset-0 bg-muted/70 dark:bg-zinc-800/90"
          aria-hidden
        />
        {!loaded && !failed ? <MediaLoadingOverlay /> : null}
        <video
          key={attempt}
          ref={videoRef}
          src={src}
          controls
          playsInline
          preload="metadata"
          className={cn(
            "absolute inset-0 border-none",
            objectClass,
            loaded ? "opacity-100" : "opacity-0",
          )}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              setDims({ width: v.videoWidth, height: v.videoHeight });
            }
            setLoaded(true);
          }}
          onCanPlay={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
        {failed ? <MediaFailedNotice onRetry={retry} /> : null}
        {footer ? (
          <div className="pointer-events-none absolute bottom-2 right-2 z-20 rounded-full bg-black/65 px-2 py-1 shadow-sm backdrop-blur-sm">
            {footer}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role={onImageClick ? "button" : undefined}
      tabIndex={onImageClick ? 0 : undefined}
      onKeyDown={
        onImageClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onImageClick();
              }
            }
          : undefined
      }
      className={cn(shell, onImageClick && "cursor-pointer group/image")}
      style={shellStyle}
      onClick={onImageClick}
    >
      <div
        className="absolute inset-0 bg-muted/70 dark:bg-zinc-800/90"
        aria-hidden
      />

      {!loaded && !failed ? <MediaLoadingOverlay /> : null}

      <img
        src={shownSrc || src}
        alt={alt || "Attachment"}
        decoding="async"
        className={cn(
          "absolute inset-0",
          objectClass,
          failed ? "opacity-0" : "opacity-100",
        )}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setDims({ width: img.naturalWidth, height: img.naturalHeight });
          }
          setLoaded(true);
          setFailed(false);
        }}
        onError={() => {
          if (shownSrc && shownSrc !== src) {
            setShownSrc(src);
            setLoaded(false);
            return;
          }
          setFailed(true);
        }}
      />

      {failed ? <MediaFailedNotice onRetry={retry} /> : null}

      {loaded && onImageClick ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/10 opacity-0 transition-opacity group-hover/image:opacity-100">
          <ImageIcon className="h-8 w-8 text-white drop-shadow-md" aria-hidden />
        </div>
      ) : null}

      {footer ? (
        <div className="pointer-events-none absolute bottom-2 right-2 z-20 rounded-full bg-black/65 px-2 py-1 shadow-sm backdrop-blur-sm">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
