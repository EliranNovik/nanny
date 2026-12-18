import { useLayoutEffect, useRef, useState, type SyntheticEvent } from "react";
import { cn } from "@/lib/utils";

function isCached(el: HTMLImageElement | null) {
  return Boolean(el && el.complete && el.naturalWidth > 0);
}

export function FeedPostImage({
  src,
  placeholderSrc,
  alt = "",
  className,
  eager = false,
  onLoad,
}: {
  src: string;
  placeholderSrc?: string | null;
  alt?: string;
  className?: string;
  eager?: boolean;
  onLoad?: (event: SyntheticEvent<HTMLImageElement>) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const showPlaceholder = Boolean(placeholderSrc && placeholderSrc !== src);

  useLayoutEffect(() => {
    setLoaded(isCached(imgRef.current));
  }, [src]);

  return (
    <span className="absolute inset-0 block">
      {!loaded ? (
        <span
          className="absolute inset-0 z-0 animate-pulse bg-zinc-200 dark:bg-zinc-800"
          aria-hidden
        />
      ) : null}
      {showPlaceholder && !loaded ? (
        <img
          src={placeholderSrc!}
          alt=""
          aria-hidden
          className="absolute inset-0 z-[1] h-full w-full scale-105 object-cover blur-md"
        />
      ) : null}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className={cn(
          className,
          "relative z-[2] transition-opacity",
          eager ? "duration-150" : "duration-300",
          loaded ? "opacity-100" : "opacity-0",
        )}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding={eager ? "sync" : "async"}
        onLoad={(event) => {
          setLoaded(true);
          onLoad?.(event);
        }}
      />
    </span>
  );
}
