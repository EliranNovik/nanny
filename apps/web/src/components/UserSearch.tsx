import { useState, useEffect, useRef, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  ChevronRight,
  HeartHandshake,
  Loader2,
  PenSquare,
  Search,
  SearchX,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { writeDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import { useSmartSearch, type SmartResult } from "@/hooks/useSmartSearch";
import { SearchDropdownCategoryProfiles, matchSearchCategory } from "@/components/discover/SearchDropdownCategoryProfiles";
import { SearchLanguageSwitchPrompt } from "@/components/header/SearchLanguageSwitchPrompt";
import { categoryIllustrationThumbSrc } from "@/lib/discoverCategoryTileIcons";
import { SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { SearchResultItem } from "./SearchResultItem";

interface UserSearchProps {
  className?: string;
  /** Minimal underline-style field (e.g. mobile header next to icon) — no filled rounded box */
  variant?: "default" | "inline";
  autoFocus?: boolean;
  /** When focusing on mount, leave the results panel closed. */
  openOnAutoFocus?: boolean;
  onResultSelect?: () => void;
  inputClassName?: string;
  size?: "default" | "lg";
  placeholder?: string;
  /** Open the results beside the field, lined up with it, instead of underneath. */
  resultsBeside?: boolean;
  /** Sits inside the field, on the right. */
  endSlot?: ReactNode;
  /** Marks this field for the first-run page guide. */
  guideId?: string;
  /** Clicking or focusing the field opens this path instead of the results panel. */
  activatePath?: string;
  /** Fired as the typed query changes. */
  onQueryChange?: (query: string) => void;
  /** Keep the field, and do not open the results panel. */
  hideResults?: boolean;
  /** Under the usual results, show helper cards for a category named in the query. */
  categoryProfiles?: boolean;
  /** Match the results dropdown width to the search input width. */
  matchInputWidth?: boolean;
}

export function UserSearch({
  className,
  inputClassName,
  variant = "default",
  autoFocus = false,
  openOnAutoFocus = true,
  onResultSelect,
  size = "default",
  placeholder = "Search anything...",
  resultsBeside = false,
  endSlot,
  guideId,
  activatePath,
  onQueryChange,
  hideResults = false,
  categoryProfiles = false,
  matchInputWidth = false,
}: UserSearchProps) {
  const isLarge = size === "lg";
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const suppressOpenOnFocus = useRef(false);
  const resultsPanelRef = useRef<HTMLDivElement>(null);

  const { results, loading, addRecent } = useSmartSearch(query);
  const showPanel = isOpen;
  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const hasCategoryMatch = Boolean(
    categoryProfiles && hasQuery && matchSearchCategory(trimmedQuery, i18n),
  );

  useEffect(() => {
    for (const cat of SERVICE_CATEGORIES) {
      if (cat.id === "other_help") continue;
      const thumb = categoryIllustrationThumbSrc(cat.id);
      if (thumb) {
        const img = new Image();
        img.src = thumb;
      }
    }
  }, []);

  useEffect(() => {
    const panel = resultsPanelRef.current;
    if (!panel) return;
    const stopPageScroll = (event: WheelEvent) => {
      const scroller = panel.querySelector<HTMLElement>("[data-search-results-scroll]");
      const target = event.target;
      const list =
        scroller && target instanceof Node && scroller.contains(target) ? scroller : null;
      if (!list) {
        event.preventDefault();
        return;
      }
      const atTop = list.scrollTop <= 0;
      const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
      if ((event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom)) {
        event.preventDefault();
      }
    };
    panel.addEventListener("wheel", stopPageScroll, { passive: false });
    return () => panel.removeEventListener("wheel", stopPageScroll);
  }, [showPanel, hideResults, activatePath, hasQuery, results.length]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => {
      if (!openOnAutoFocus) suppressOpenOnFocus.current = true;
      inputRef.current?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [autoFocus, openOnAutoFocus]);

  const isInline = variant === "inline";

  const handleSelect = (result: SmartResult) => {
    addRecent({
      id: result.id,
      kind: result.kind as any,
      title: result.title,
      subtitle: result.subtitle,
      to: result.to
    });
    navigate(result.to);
    setIsOpen(false);
    setQuery("");
    onResultSelect?.();
  };

  const handleAction = (action: string, result: SmartResult) => {
    if (action === "message") {
      navigate(`/chat/${result.id}`);
      setIsOpen(false);
      setQuery("");
      onResultSelect?.();
    }
  };


  const goShortcut = (to: string, intent?: "hire" | "work") => {
    if (intent) writeDiscoverHomeIntent(intent);
    navigate(to);
    setIsOpen(false);
    setQuery("");
    onResultSelect?.();
  };

  const homePath =
    profile?.role === "freelancer" ? "/freelancer/home" : "/client/home";
  const emptyActions = [
    {
      key: "helpers",
      icon: Users,
      label: t("discoverHome.search.findHelpers"),
      hint: t("discoverHome.search.findHelpersHint"),
      onClick: () => goShortcut("/client/helpers"),
    },
    {
      key: "request",
      icon: PenSquare,
      label: t("discoverHome.search.postRequest"),
      hint: t("discoverHome.search.postRequestHint"),
      onClick: () => goShortcut("/client/create?postType=request_help"),
    },
    {
      key: "offers",
      icon: HeartHandshake,
      label: t("discoverHome.search.browseOffers"),
      hint: t("discoverHome.search.browseOffersHint"),
      onClick: () => goShortcut(`${homePath}?home=hire`, "hire"),
    },
  ];

  const groupLabel = (name: string) => {
    const map: Record<string, string> = {
      Offers: t("discoverHome.search.groupOffers"),
      Events: t("discoverHome.search.groupEvents"),
      Posts: t("discoverHome.search.groupPosts"),
      People: t("discoverHome.search.groupPeople"),
      Pages: t("discoverHome.search.groupPages"),
      Recent: t("discoverHome.search.groupRecent"),
    };
    return map[name] ?? name;
  };

  return (
    <div
      ref={searchRef}
      data-guide={guideId}
      data-guide-rank={guideId ? "primary" : undefined}
      className={cn(
        "group relative w-full",
        isLarge ? "mx-auto max-w-xl" : "max-w-[220px] sm:max-w-xs md:max-w-xs lg:max-w-sm",
        className,
        showPanel && !hideResults && !activatePath && !resultsBeside && "z-[60]",
      )}
    >
      {showPanel && !hideResults && !activatePath && !resultsBeside ? (
        <div
          aria-hidden
          onMouseDown={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-zinc-950/35 backdrop-blur-[6px] transition-opacity duration-200 animate-in fade-in dark:bg-black/55"
        />
      ) : null}
      <div className={cn("relative", showPanel && !hideResults && !activatePath && !resultsBeside && "z-50")}>
        <Search
          className={cn(
            "absolute top-1/2 -translate-y-1/2 transition-colors",
            isLarge ? "left-5 h-6 w-6" : "left-3 h-[18px] w-[18px]",
            isInline
              ? "left-0 text-slate-400 group-focus-within:text-orange-500 dark:group-focus-within:text-orange-400"
              : "text-orange-500 dark:text-orange-400",
          )}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            onQueryChange?.(next);
            if (!hideResults && !activatePath) setIsOpen(true);
          }}
          onClick={() => {
            if (activatePath) navigate(activatePath);
          }}
          onFocus={() => {
            if (activatePath) {
              navigate(activatePath);
              return;
            }
            if (suppressOpenOnFocus.current) {
              suppressOpenOnFocus.current = false;
              return;
            }
            if (!hideResults) setIsOpen(true);
          }}
          readOnly={Boolean(activatePath)}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(
            "w-full text-[14px] transition-all placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-0",
            isLarge
              ? "h-16 rounded-full border-0 bg-zinc-100 pl-14 text-[17px] text-zinc-900 shadow-none placeholder:text-zinc-400 focus:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              : isInline
              ? "h-9 border-0 border-b-2 border-slate-400/45 bg-transparent py-1 pl-8 text-slate-900 focus:border-orange-500 dark:border-white/35 dark:text-white dark:focus:border-orange-400"
              : "h-11 rounded-2xl border-0 bg-zinc-100 pl-10 shadow-none text-zinc-900 placeholder:text-zinc-500 focus:bg-zinc-50 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-700",
            endSlot ? (isLarge ? "pr-[5.75rem]" : "pr-14") : isLarge ? "pr-12" : "pr-10",
            activatePath && "cursor-pointer",
            inputClassName,
          )}
        />
        {query || endSlot ? (
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="rounded-full p-1 transition-colors hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5 text-slate-400" />
              </button>
            ) : null}
            {endSlot ? (
              <div
                className="flex items-center"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setIsOpen(false)}
              >
                {endSlot}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {showPanel && !hideResults && !activatePath && (
        <div
          ref={resultsPanelRef}
          className={cn(
            resultsBeside
              ? "absolute start-full top-0 z-[100] ms-3 w-[min(36rem,calc(100vw-22rem))] rounded-2xl shadow-lg animate-in fade-in slide-in-from-left-2 duration-200"
              : isLarge || matchInputWidth
                ? cn(
                    "absolute inset-x-0 top-full z-[100] mt-2 rounded-3xl",
                    matchInputWidth ? "shadow-[0_20px_60px_rgba(0,0,0,0.18)]" : "shadow-lg",
                  )
                : "absolute end-0 top-full z-[100] mt-2 w-[min(36rem,calc(100vw-8rem))] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.18)]",
            "flex flex-col overflow-hidden overscroll-contain border border-zinc-200 bg-white dark:border-white/10 dark:bg-zinc-950",
            categoryProfiles ? "max-h-[min(80vh,40rem)]" : "max-h-[min(70vh,28rem)]"
          )}
        >
          <div
            data-search-results-scroll
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {!hasQuery ? (
              <div className="space-y-4 p-1.5 sm:p-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {emptyActions.map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.key}
                        type="button"
                        onClick={action.onClick}
                        className="group flex items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-left transition-all hover:border-orange-200 hover:bg-orange-50/80 hover:shadow-sm dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-orange-500/30 dark:hover:bg-orange-500/10 sm:flex-col sm:items-start sm:gap-2 sm:p-3"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-zinc-200/70 transition-transform group-hover:scale-105 dark:bg-zinc-900 dark:ring-white/10">
                          <Icon
                            className="h-4 w-4 text-orange-500 dark:text-orange-400"
                            strokeWidth={2.2}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                            {action.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {action.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <h3 className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    {t("discoverHome.categoriesTitle", { defaultValue: "Categories" })}
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {SERVICE_CATEGORIES.filter((c) => c.id !== "other_help").map((cat) => {
                      const thumb = categoryIllustrationThumbSrc(cat.id);
                      const label = t(`feed.categories.${cat.id}`, { defaultValue: cat.label });
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => goShortcut(`/browse/${cat.id}?mode=hire`, "hire")}
                          className="group flex items-center gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:bg-white hover:shadow-sm dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/20 dark:hover:bg-zinc-900"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt=""
                              loading="eager"
                              decoding="async"
                              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-xs ring-1 ring-black/[0.06] transition-transform duration-200 group-hover:scale-105 dark:ring-white/10"
                            />
                          ) : null}
                          <span className="min-w-0 line-clamp-2 text-[13px] font-bold leading-tight text-zinc-950 dark:text-zinc-50">
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    {t("discoverHome.search.popularTitle", { defaultValue: "Try searching" })}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      t("discoverHome.search.chipCleaner", { defaultValue: "Cleaner" }),
                      t("discoverHome.search.chipBabysitter", { defaultValue: "Babysitter" }),
                      t("discoverHome.search.chipNails", { defaultValue: "Nails" }),
                      t("discoverHome.search.chipHandyman", { defaultValue: "Handyman" }),
                      t("discoverHome.search.chipCooking", { defaultValue: "Cooking" }),
                      t("discoverHome.search.chipNearMe", { defaultValue: "Near me" }),
                    ].map(
                      (term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setQuery(term);
                            onQueryChange?.(term);
                            inputRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-orange-500/40 dark:hover:bg-orange-500/10 dark:hover:text-orange-300"
                        >
                          <Search className="h-3 w-3 text-zinc-400" />
                          <span>{term}</span>
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {results.some((r) => r.kind === "recent") ? (
                  <div className="border-t border-zinc-100 pt-2.5 dark:border-white/10">
                    <h3 className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {groupLabel("Recent")}
                    </h3>
                    <div className="space-y-0.5">
                      {results
                        .filter((r) => r.kind === "recent")
                        .slice(0, 3)
                        .map((item) => (
                          <SearchResultItem
                            key={item.id}
                            result={item}
                            query={query}
                            onSelect={handleSelect}
                            onAction={handleAction}
                          />
                        ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <SearchLanguageSwitchPrompt query={query} />
                {categoryProfiles ? (
                  <SearchDropdownCategoryProfiles
                    query={query}
                    onOpen={() => {
                      setIsOpen(false);
                      setQuery("");
                      onQueryChange?.("");
                    }}
                  />
                ) : null}
                {loading && results.length === 0 && !hasCategoryMatch ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                <p className="animate-pulse text-xs font-medium text-slate-400">
                  {t("discoverHome.search.searching")}
                </p>
              </div>
            ) : results.length > 0 ? (
              <div className="space-y-4">
                {(() => {
                  const groups: Record<string, SmartResult[]> = {};
                  const groupOrder = ["Offers", "Events", "Posts", "People", "Pages", "Recent"];
                  results.forEach((r) => {
                    const groupName =
                      r.kind === "recent" ? "Recent" :
                      r.kind === "person" ? "People" :
                      r.kind === "offer" ? "Offers" :
                      r.kind === "event" ? "Events" :
                      r.kind === "post" ? "Posts" :
                      "Pages";
                    if (!groups[groupName]) groups[groupName] = [];
                    groups[groupName].push(r);
                  });

                  return groupOrder.filter((name) => groups[name]?.length).map((groupName) => {
                    const groupItems = groups[groupName];
                    return (
                    <div key={groupName} className="space-y-1">
                      <h3 className="px-2 pb-0.5 pt-1.5 text-xs font-semibold tracking-wide text-zinc-500 md:px-3 md:pb-1 md:pt-2 md:text-sm">
                        {groupLabel(groupName)}
                      </h3>
                      {groupItems.map((item) => (
                        <SearchResultItem
                          key={item.id}
                          result={item}
                          query={query}
                          onSelect={handleSelect}
                          onAction={handleAction}
                        />
                      ))}
                    </div>
                  );
                  });
                })()}
              </div>
            ) : !hasCategoryMatch ? (
              <div className="px-2.5 pb-3 pt-5 sm:px-3">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[1.15rem] bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 shadow-[inset_0_0_0_1px_rgba(251,146,60,0.18)] dark:from-orange-500/15 dark:via-amber-500/10 dark:to-rose-500/10 dark:shadow-[inset_0_0_0_1px_rgba(251,146,60,0.22)]">
                  <SearchX className="h-6 w-6 text-orange-500 dark:text-orange-400" strokeWidth={2} />
                </div>
                <p className="px-2 text-center text-[15px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {hasQuery
                    ? t("discoverHome.search.noResults", { query: query.trim() })
                    : t("discoverHome.search.idleTitle")}
                </p>
                <p className="mx-auto mt-1 max-w-[16.5rem] px-2 text-center text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {hasQuery
                    ? t("discoverHome.search.noResultsHint")
                    : t("discoverHome.search.idleHint")}
                </p>
                <div className="mt-4 space-y-1.5">
                  {emptyActions.map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.key}
                        type="button"
                        onClick={action.onClick}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/90 px-2.5 py-2.5 text-left transition-all hover:border-orange-200/80 hover:bg-orange-50/90 hover:shadow-sm dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-orange-500/30 dark:hover:bg-orange-500/10"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-zinc-100 dark:bg-zinc-900 dark:ring-white/10">
                          <Icon
                            className="h-5 w-5 text-orange-500 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 dark:text-orange-400"
                            strokeWidth={2.1}
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-semibold leading-tight text-zinc-900 dark:text-zinc-50">
                            {action.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                            {action.hint}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-400 rtl-flip-icon dark:text-zinc-600" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
