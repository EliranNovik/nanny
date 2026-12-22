import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, Search } from "lucide-react";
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
  rightSlot,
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
  /** Optional control (e.g. Create button) placed on the right side inside the searchbar. */
  rightSlot?: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openCategories, setOpenCategories] = useState(false);
  const shown = open || persistOpen;

  useEffect(() => {
    if (!shown) setOpenCategories(false);
  }, [shown]);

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
            "max-w-none sm:max-w-none md:max-w-none lg:max-w-none",
            fieldClassName,
          )}
          inputClassName={cn(inputClassName, rightSlot && "pe-[6.75rem]")}
          endSlot={rightSlot}
          resultsBeside={persistOpen}
          matchInputWidth={!persistOpen}
          categoryProfiles={!persistOpen}
          initialCategoriesOpen={openCategories}
        />
      ) : compactBar ? (
        <div
          className={cn(
            "inline-flex h-11 w-60 items-center justify-between gap-2 rounded-full border border-zinc-300 bg-white/95 ps-4 text-[13.5px] font-medium text-zinc-700 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] transition-all duration-200 hover:w-[17rem] hover:border-orange-400 hover:bg-white hover:text-zinc-950 dark:border-white/20 dark:bg-transparent dark:text-zinc-300 dark:shadow-none dark:hover:border-orange-400/60 dark:hover:bg-white/[0.04] dark:hover:text-white lg:w-72 lg:hover:w-80",
            rightSlot ? "pe-1.5" : "pe-2",
          )}
        >
          <button
            type="button"
            data-guide="search"
            onClick={() => {
              setOpenCategories(false);
              onOpenChange(true);
            }}
            aria-label="Search"
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
          >
            <Search className="h-4 w-4 shrink-0 text-orange-500" strokeWidth={2.35} />
            <span className="truncate">{compactBarPlaceholder}</span>
          </button>
          {rightSlot ? (
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              {rightSlot}
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenCategories(true);
                onOpenChange(true);
              }}
              aria-label="Categories"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-300/90 bg-zinc-100/90 text-zinc-700 transition-colors hover:border-orange-400 hover:bg-orange-50 hover:text-orange-600 dark:border-white/20 dark:bg-transparent dark:text-zinc-300 dark:hover:border-orange-400/60 dark:hover:text-orange-400"
            >
              <Plus className="h-4 w-4" strokeWidth={2.3} />
            </button>
          )}
        </div>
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
