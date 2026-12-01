import { useState } from "react";
import { ImageLightboxModal } from "@/components/ImageLightboxModal";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import { cn } from "@/lib/utils";

/** Same source as JobDetailsModal / discover cards: `job.service_details.images`. */
export function jobAttachmentImageUrls(
  job:
    | { service_details?: Record<string, unknown> | { images?: unknown } | null }
    | null
    | undefined,
): string[] {
  const details = job?.service_details;
  if (!details || typeof details !== "object") return [];
  return jobRequestImageUrls(details as Record<string, unknown>);
}

interface JobAttachedPhotosStripProps {
  images: string[];
  className?: string;
}

/** Horizontal scroll of job photos; opens lightbox on click. */
export function JobAttachedPhotosStrip({
  images,
  className,
}: JobAttachedPhotosStripProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  if (images.length === 0) return null;

  return (
    <>
      <div
        className={cn(
          // Mobile: no borders / no grey bar; Desktop: keep the old strip styling.
          "w-full shrink-0 border-b border-transparent bg-transparent dark:border-transparent dark:bg-transparent md:border-slate-200/80 md:bg-slate-50/90 dark:md:border-border/40 dark:md:bg-card/90",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex gap-2 overflow-x-auto px-3 py-2.5 [-ms-overflow-style:none] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300/80 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-600"
          role="list"
        >
          {images.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              className={cn(
                "relative shrink-0 snap-start overflow-hidden rounded-xl border border-slate-200/90 bg-card transition hover:ring-2 hover:ring-orange-400/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-border/40 dark:bg-muted",
                // Mobile sizes
                "h-[4.25rem] w-[6.25rem] md:h-[4.5rem] md:w-[6.5rem]",
              )}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex(idx);
              }}
            >
              <img
                src={src}
                alt={`Job photo ${idx + 1}`}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      </div>
      {lightboxIndex !== null && (
        <ImageLightboxModal
          images={images}
          initialIndex={lightboxIndex}
          isOpen
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}
