import { createElement, forwardRef, useEffect, useState, type VideoHTMLAttributes } from "react";

const resolved = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

function posterCandidates(videoUrl: string): string[] {
  const splitAt = videoUrl.search(/[?#]/);
  const bare = splitAt === -1 ? videoUrl : videoUrl.slice(0, splitAt);
  const tail = splitAt === -1 ? "" : videoUrl.slice(splitAt);
  return [`${bare}.jpg${tail}`, `${bare}.frame.jpg${tail}`];
}

function imageLoads(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

/** Paint one frame from a video the page may already have cached. */
function captureVideoFrame(videoUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    video.onerror = () => finish(null);
    video.onloadeddata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        video.currentTime = duration > 0.4 ? 0.2 : 0;
      } catch {
        finish(null);
      }
    };
    video.onseeked = () => {
      try {
        const width = video.videoWidth || 0;
        const height = video.videoHeight || 0;
        if (!width || !height) {
          finish(null);
          return;
        }
        const scale = Math.min(1, 640 / width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.74));
      } catch {
        finish(null);
      }
    };
    video.src = videoUrl;
  });
}

export function resolveVideoPoster(videoUrl: string): Promise<string | null> {
  if (resolved.has(videoUrl)) return Promise.resolve(resolved.get(videoUrl) ?? null);
  const existing = pending.get(videoUrl);
  if (existing) return existing;
  const job = (async () => {
    for (const candidate of posterCandidates(videoUrl)) {
      if (await imageLoads(candidate)) {
        resolved.set(videoUrl, candidate);
        return candidate;
      }
    }
    const captured = await captureVideoFrame(videoUrl);
    resolved.set(videoUrl, captured);
    return captured;
  })().finally(() => {
    pending.delete(videoUrl);
  });
  pending.set(videoUrl, job);
  return job;
}

export function useVideoPoster(videoUrl: string | null | undefined): string | null {
  const [poster, setPoster] = useState<string | null>(() =>
    videoUrl && resolved.has(videoUrl) ? resolved.get(videoUrl) ?? null : null,
  );

  useEffect(() => {
    if (!videoUrl) {
      setPoster(null);
      return;
    }
    if (resolved.has(videoUrl)) {
      setPoster(resolved.get(videoUrl) ?? null);
      return;
    }
    let cancelled = false;
    void resolveVideoPoster(videoUrl).then((url) => {
      if (!cancelled) setPoster(url);
    });
    return () => {
      cancelled = true;
    };
  }, [videoUrl]);

  return poster;
}

/** Video element that shows a still frame instead of a black box while the file opens. */
export const PosterVideo = forwardRef<HTMLVideoElement, VideoHTMLAttributes<HTMLVideoElement>>(
  function PosterVideo(props, ref) {
    const src = typeof props.src === "string" ? props.src : null;
    const poster = useVideoPoster(src);
    return createElement("video", { ...props, ref, poster: poster ?? props.poster });
  },
);
