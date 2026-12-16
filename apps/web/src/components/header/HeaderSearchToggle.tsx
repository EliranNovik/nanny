import { useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { UserSearch } from "@/components/UserSearch";

export function HeaderSearchToggle({
  open,
  onOpenChange,
  inputClassName,
  className,
  fieldClassName,
  persistOpen = false,
  compactBar = false,
  compactBarPlaceholder = "Search...",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inputClassName?: string;
  className?: string;
  fieldClassName?: string;
  /** Stay expanded. Used for the admin header search. */
  persistOpen?: boolean;
  /** Render a small pill searchbar when collapsed that expands on click. */
  compactBar?: boolean;
  compactBarPlaceholder?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const shown = open || persistOpen;

  useEffect(() => {
    if (!shown || persistOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [shown, persistOpen, onOpenChange]);

  return (
    <div ref={rootRef} className={cn("relative flex shrink-0 items-center", className)}>
      {shown ? (
        <UserSearch
          autoFocus={!persistOpen}
          onResultSelect={() => {
            if (!persistOpen) onOpenChange(false);
          }}
          className={cn(
            compactBar
              ? "w-[min(42rem,calc(100vw-22rem))]"
              : !persistOpen
                ? "w-[min(36rem,calc(100vw-20rem))]"
                : "w-[min(22rem,28vw)]",
            "max-w-none animate-in fade-in slide-in-from-right-2 duration-200 sm:max-w-none md:max-w-none lg:max-w-none",
            fieldClassName,
          )}
          inputClassName={inputClassName}
          resultsBeside={persistOpen}
          matchInputWidth={!persistOpen}
          categoryProfiles={!persistOpen}
        />
      ) : compactBar ? (
        <button
          type="button"
          data-guide="search"
          onClick={() => onOpenChange(true)}
          aria-label="Search"
          className="inline-flex h-9 w-40 items-center gap-2 rounded-full border border-zinc-200/80 bg-white/95 px-3.5 text-left text-xs font-medium text-zinc-500 shadow-[0_2px_10px_-3px_rgba(0,0,0,0.08)] backdrop-blur-md transition-all duration-200 hover:w-48 hover:border-orange-300/80 hover:bg-white hover:text-zinc-800 hover:shadow-[0_4px_14px_-4px_rgba(249,115,22,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/70 dark:border-white/15 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:border-orange-500/40 dark:hover:bg-zinc-900 lg:w-44 lg:hover:w-52"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-orange-500" strokeWidth={2.35} />
          <span className="truncate">{compactBarPlaceholder}</span>
        </button>
      ) : (
        <button
          type="button"
          data-guide="search"
          onClick={() => onOpenChange(true)}
          aria-label="Search"
          className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Search className="h-[22px] w-[22px]" strokeWidth={2.25} />
        </button>
      )}
    </div>
  );
}
