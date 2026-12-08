import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bookmark, Flag, Loader2, Pencil, Share2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  onEdit?: () => void;
  onDelete?: () => void;
  onShare?: () => void;
  onSave?: () => void;
  saved?: boolean;
  saving?: boolean;
  onReport?: () => void;
  deleting?: boolean;
  className?: string;
  /** Compact icon for dense headers / list rows. */
  size?: "sm" | "md";
  /** Light icon on dark media overlays. */
  overlay?: boolean;
};

/** Two stacked lines — longer on top, shorter below. Modern overflow trigger. */
export function PostOverflowMenuIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={className}
      aria-hidden
    >
      <path
        d="M2.5 7h15"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M2.5 13h8.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Overflow menu on the post header: Edit / Delete for owners, Report for others. */
export function PostOverflowMenu({
  onEdit,
  onDelete,
  onShare,
  onSave,
  saved = false,
  saving = false,
  onReport,
  deleting = false,
  className,
  size = "md",
  overlay = false,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const hasActions = Boolean(onEdit || onShare || onSave || onDelete || onReport);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      const el = rootRef.current;
      if (!el) return;
      if (event.target instanceof Node && !el.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!hasActions) return null;

  const btnSize = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const iconSize = size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]";

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)} data-feed-interactive>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          "flex items-center justify-center rounded-full transition-colors active:scale-[0.97]",
          overlay
            ? "text-white/90 hover:bg-white/15"
            : "text-foreground/80 hover:bg-muted/70 dark:text-zinc-200 dark:hover:bg-white/10",
          btnSize,
        )}
        aria-label="Post options"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <PostOverflowMenuIcon className={cn(iconSize, "rtl:-scale-x-100")} />
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            "absolute end-0 top-[calc(100%+0.4rem)] z-[60] min-w-[11.5rem] overflow-hidden rounded-2xl border border-border/80 bg-white py-1.5 shadow-2xl",
            "dark:border-white/10 dark:bg-zinc-950",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {onEdit ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold text-foreground transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <Pencil className="h-4 w-4 text-orange-500" aria-hidden />
              {t("feed.report.edit", { defaultValue: "Edit post" })}
            </button>
          ) : null}
          {onShare ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold text-foreground transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
              onClick={() => {
                setOpen(false);
                onShare();
              }}
            >
              <Share2 className="h-4 w-4 text-orange-500" aria-hidden />
              {t("feed.global.share", { defaultValue: "Share" })}
            </button>
          ) : null}
          {onSave ? (
            <button
              type="button"
              role="menuitem"
              disabled={saving}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold text-foreground transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:hover:bg-zinc-900"
              onClick={() => {
                setOpen(false);
                onSave();
              }}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin text-orange-500" aria-hidden />
              ) : (
                <Bookmark
                  className={cn(
                    "h-4 w-4 text-orange-500",
                    saved && "fill-amber-500 text-amber-600",
                  )}
                  aria-hidden
                />
              )}
              {saved
                ? t("common.saved", { defaultValue: "Saved" })
                : t("feed.global.savePost", { defaultValue: "Save post" })}
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              role="menuitem"
              disabled={deleting}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden />
              )}
              {t("feed.report.delete", { defaultValue: "Delete" })}
            </button>
          ) : null}
          {onReport ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold text-foreground transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
              onClick={() => {
                setOpen(false);
                onReport();
              }}
            >
              <Flag className="h-4 w-4 text-orange-500" aria-hidden />
              {t("feed.report.menu", { defaultValue: "Report post" })}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** @deprecated Use PostOverflowMenu */
export function PostOwnerActionsMenu(props: Props) {
  return <PostOverflowMenu {...props} />;
}
