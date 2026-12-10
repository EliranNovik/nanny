import { useEffect, useLayoutEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Link2 } from "lucide-react";
import {
  chatLinkPreviewDefaultAspect,
  chatLinkPreviewHasRealTitle,
  chatLinkPreviewImageUrl,
  fetchChatLinkPreview,
  getCachedChatLinkPreview,
  instantChatLinkStub,
  isRichChatLinkPreview,
  isSettledChatLinkPreview,
  keepRicherChatLinkPreview,
  type ChatLinkPreviewApiPayload,
} from "@/lib/chatLinkPreviewApi";

const measuredImageAspects = new Map<string, number>();

function seedPreview(url: string): ChatLinkPreviewApiPayload {
  const cached = getCachedChatLinkPreview(url);
  if (cached && isRichChatLinkPreview(cached)) return cached;
  return instantChatLinkStub(url);
}

type Props = {
  urls: string[];
  variant: "sent" | "received";
  /**
   * Inset styling for tiles inside the gradient/slate bubble.
   * (Standalone chrome is only used if this is ever set false.)
   */
  embedded?: boolean;
};

/** Host, plus the first path segment when it still fits. */
function shortLinkBadge(href: string): string {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, "");
    const segment = u.pathname.split("/").filter(Boolean)[0];
    if (!segment) return host;
    const withSegment = `${host}/${segment}`;
    return withSegment.length <= 24 ? withSegment : host;
  } catch {
    return href.length > 24 ? `${href.slice(0, 20)}…` : href;
  }
}

export function ChatLinkPreviewCards({
  urls,
  variant,
  embedded = true,
}: Props) {
  if (urls.length === 0) return null;

  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full flex-col gap-2",
        embedded ? "w-full items-stretch" : "w-full",
        !embedded && (variant === "sent" ? "items-end" : "items-start"),
      )}
    >
      {urls.map((url) => (
        <ChatLinkPreviewTile
          key={url}
          url={url}
          variant={variant}
          embedded={embedded}
        />
      ))}
    </div>
  );
}

function ChatLinkPreviewTile({
  url,
  variant,
  embedded,
}: {
  url: string;
  variant: Props["variant"];
  embedded: boolean;
}) {
  const [hideImage, setHideImage] = useState(false);
  const [skipProxy, setSkipProxy] = useState(false);
  const [data, setData] = useState<ChatLinkPreviewApiPayload>(() => seedPreview(url));
  const [imageAspect, setImageAspect] = useState(() => {
    const seeded = seedPreview(url);
    const src = seeded.imageToken
      ? chatLinkPreviewImageUrl(seeded.imageToken)
      : seeded.image;
    return (src && measuredImageAspects.get(src)) || chatLinkPreviewDefaultAspect(url);
  });

  useEffect(() => {
    setHideImage(false);
    setSkipProxy(false);
    const seeded = seedPreview(url);
    setData(seeded);
    const src = seeded.imageToken
      ? chatLinkPreviewImageUrl(seeded.imageToken)
      : seeded.image;
    setImageAspect(
      (src && measuredImageAspects.get(src)) || chatLinkPreviewDefaultAspect(url),
    );
  }, [url]);

  useEffect(() => {
    const cached = getCachedChatLinkPreview(url);
    if (cached && isSettledChatLinkPreview(cached)) {
      setData(cached);
      return undefined;
    }
    let cancelled = false;
    void fetchChatLinkPreview(url).then((next) => {
      if (cancelled || !next) return;
      setData((prev) => keepRicherChatLinkPreview(prev, next) ?? prev);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const realTitle = chatLinkPreviewHasRealTitle(data);
  const title = realTitle
    ? data.title || ""
    : (() => {
        try {
          return new URL(url).hostname.replace(/^www\./, "");
        } catch {
          return url;
        }
      })();
  const site =
    data?.siteName ||
    (() => {
      try {
        return new URL(url).hostname.replace(/^www\./, "");
      } catch {
        return "Link";
      }
    })();
  const description = data?.description;
  const href = data?.url ?? url;
  const titleIsRtl = /[\u0590-\u08ff]/.test(title);
  const isTebnuPreview = (() => {
    try {
      const host = new URL(href).hostname.replace(/^www\./, "");
      return host === "tebnu.com" || host.endsWith(".tebnu.com");
    } catch {
      return false;
    }
  })();

  const proxiedImg =
    data?.imageToken && data.imageToken.length > 0 && !skipProxy
      ? chatLinkPreviewImageUrl(data.imageToken)
      : null;
  const imageSrc =
    proxiedImg && !hideImage
      ? proxiedImg
      : data?.image && !hideImage
        ? data.image
        : null;
  const hostname = (() => {
    try {
      return new URL(href).hostname.replace(/^www\./, "");
    } catch {
      return site;
    }
  })();
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
  const faviconOnly =
    !imageSrc || imageSrc.includes("google.com/s2/favicons");
  const displayedImage = faviconOnly ? faviconUrl : imageSrc;

  useLayoutEffect(() => {
    if (!displayedImage || faviconOnly) return;
    const next = measuredImageAspects.get(displayedImage);
    if (next == null) return;
    setImageAspect((prev) => (Math.abs(prev - next) < 0.02 ? prev : next));
  }, [displayedImage, faviconOnly]);

  const tileShell = embedded
    ? "border-0 bg-transparent shadow-none"
    : "shadow-md ring-1 ring-black/10 dark:ring-white/10";

  const footerText = embedded
    ? variant === "sent"
      ? "text-white"
      : "text-slate-900 dark:text-white"
    : "text-zinc-900 dark:text-white";

  const mutedFooter = embedded
    ? variant === "sent"
      ? "text-white/75"
      : "text-muted-foreground"
    : "text-muted-foreground";

  const openButtonClass =
    embedded && variant === "sent"
      ? "h-7 shrink-0 rounded-full border-0 bg-white px-3 text-[11px] font-bold text-orange-700 shadow-md hover:bg-white/95"
      : embedded && variant === "received"
        ? "h-7 shrink-0 rounded-full border-0 bg-orange-500 px-3 text-[11px] font-bold text-white shadow-md hover:bg-orange-600 dark:bg-orange-600"
        : "h-7 shrink-0 rounded-full border-0 bg-orange-500 px-3 text-[11px] font-bold text-white shadow-md hover:bg-orange-600";

  const badgeClass =
    embedded && variant === "sent"
      ? "border border-white/15 bg-black/55 text-[10px] font-medium text-white shadow backdrop-blur-sm"
      : embedded && variant === "received"
        ? "border border-black/15 bg-black/50 text-[10px] font-medium text-white shadow backdrop-blur-sm dark:bg-zinc-950/85 dark:text-white"
        : "border border-black/15 bg-black/55 text-[10px] font-medium text-white backdrop-blur-sm";

  const linkBadge = (
    <span
      className={cn(
        "pointer-events-none absolute left-2 top-2 z-10 inline-flex max-w-[78%] items-center gap-1 truncate rounded-full px-2 py-0.5",
        badgeClass,
      )}
      title={href}
    >
      <Link2 className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{shortLinkBadge(href)}</span>
    </span>
  );

  const openLinkButton = (
    <span className="shrink-0 [&_a]:leading-none">
      <Button size="sm" className={openButtonClass} asChild>
        <a href={href} target="_blank" rel="noopener noreferrer">
          Open link
        </a>
      </Button>
    </span>
  );

  const noImageHeader = (
    <div className="flex items-center gap-2 border-b border-black/10 px-3 py-2.5 dark:border-white/10">
      <span className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
        variant === "sent" ? "bg-white/15 text-white" : "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400",
      )}>
        <Link2 className="h-4 w-4" aria-hidden />
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-xs font-semibold", footerText)}>
        {site}
      </span>
    </div>
  );

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) return;
        window.open(href, "_blank", "noopener,noreferrer");
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          window.open(href, "_blank", "noopener,noreferrer");
        }
      }}
      className={cn(
        "min-w-0 max-w-full cursor-pointer overflow-hidden transition-opacity hover:opacity-[0.88] active:opacity-[0.88]",
        embedded
          ? "w-full rounded-none bg-transparent shadow-none"
          : cn(
              "w-[min(100%,24rem)] rounded-2xl bg-white shadow-sm dark:bg-zinc-950",
              variant === "sent" ? "ml-auto" : "mr-auto",
              tileShell,
            ),
      )}
    >
      {displayedImage ? (
        <div
          className={cn(
            "relative min-w-0 max-w-full overflow-hidden",
            faviconOnly
              ? variant === "sent"
                ? "h-[72px] bg-black/15"
                : "h-[72px] bg-muted"
              : isTebnuPreview
                ? "bg-white p-2"
                : "bg-black/10",
          )}
          style={faviconOnly ? undefined : { aspectRatio: imageAspect }}
        >
          <img
            src={displayedImage}
            alt=""
            referrerPolicy="no-referrer"
            className={cn(
              "h-full w-full min-w-0 max-w-full",
              faviconOnly
                ? "object-contain p-4"
                : isTebnuPreview
                  ? "rounded-lg bg-white object-contain object-center"
                  : "object-cover",
            )}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onLoad={(event) => {
              if (!faviconOnly) {
                const measured =
                  event.currentTarget.naturalWidth /
                  event.currentTarget.naturalHeight;
                const clamped = Math.max(0.8, Math.min(2, measured || 1.6));
                measuredImageAspects.set(displayedImage, clamped);
                setImageAspect((prev) =>
                  Math.abs(prev - clamped) < 0.04 ? prev : clamped,
                );
              }
            }}
            onError={() => {
              if (proxiedImg && data?.image) {
                setSkipProxy(true);
                return;
              }
              setHideImage(true);
            }}
          />
          {!faviconOnly ? (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/50 to-transparent" />
              {linkBadge}
            </>
          ) : null}
        </div>
      ) : (
        noImageHeader
      )}

      <div className="min-w-0 max-w-full space-y-[5px] px-3.5 pb-3.5 pt-3">
        {realTitle ? (
          <p
            dir="auto"
            className={cn(
              "line-clamp-2 text-[15px] font-bold leading-5",
              footerText,
            )}
          >
            {title}
          </p>
        ) : null}
        {realTitle && description ? (
          <p
            dir="auto"
            className={cn(
              "line-clamp-2 text-[13px] font-medium leading-[18px]",
              mutedFooter,
            )}
          >
            {description}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p
            className={cn(
              "min-w-0 flex-1 truncate text-[12px] font-semibold lowercase",
              mutedFooter,
              titleIsRtl && "text-right",
            )}
          >
            {hostname}
          </p>
          {openLinkButton}
        </div>
      </div>
    </div>
  );
}
