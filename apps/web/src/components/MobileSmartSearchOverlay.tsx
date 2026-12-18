import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  Bell,
  Clock,
  HeartHandshake,
  Loader2,
  PenSquare,
  Search,
  SearchX,
  Users,
  X,
} from "lucide-react";
import { HeaderBackChevron } from "@/components/HeaderBackChevron";
import { useAuth } from "@/context/AuthContext";
import { useSmartSearch, type SmartResult } from "@/hooks/useSmartSearch";
import { useDbSearchHistory } from "@/hooks/useDbSearchHistory";
import { Button } from "@/components/ui/button";
import { SearchResultItem } from "./SearchResultItem";
import {
  SearchDropdownCategoryProfiles,
  matchSearchCategory,
} from "@/components/discover/SearchDropdownCategoryProfiles";
import { SearchLanguageSwitchPrompt } from "@/components/header/SearchLanguageSwitchPrompt";
import { writeDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import { categoryIllustrationThumbSrc } from "@/lib/discoverCategoryTileIcons";
import { feedCategoryLabel } from "@/lib/globalFeedPostUi";

type Props = {
  open: boolean;
  onClose: () => void;
  onOpenNotifications?: () => void;
};

export function MobileSmartSearchOverlay({
  open,
  onClose,
  onOpenNotifications,
}: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const sessionRecordedRef = useRef<string | null>(null);
  const latestPendingSearchRef = useRef<{
    query: string;
    offersCount: number;
    profilesCount: number;
  } | null>(null);

  const { results, loading, addRecent } = useSmartSearch(query);
  const {
    items: dbSearchHistory,
    refresh: refreshSearchHistory,
    recordSearch,
    removeSearch,
  } = useDbSearchHistory(user?.id, i18n.resolvedLanguage || i18n.language);
  const [categoryProfilesCount, setCategoryProfilesCount] = useState(0);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const categoryMatch = hasQuery ? matchSearchCategory(trimmedQuery, i18n) : null;
  const hasCategoryMatch = Boolean(categoryMatch);
  const offersCount = results.filter((r) => r.kind === "offer").length;
  const profilesCount =
    results.filter((r) => r.kind === "person").length +
    (hasQuery ? categoryProfilesCount : 0);

  const commitRecordedSearch = useCallback(
    (raw: string, counts: { offersCount: number; profilesCount: number }) => {
      const trimmed = raw.trim();
      if (trimmed.length < 2 || (counts.offersCount <= 0 && counts.profilesCount <= 0)) {
        return;
      }
      const normalized = trimmed.toLowerCase().replace(/\s+/g, " ");
      const prev = sessionRecordedRef.current;
      if (prev && prev !== normalized && normalized.startsWith(prev)) {
        const prevItem = dbSearchHistory.find(
          (item) => item.query.trim().toLowerCase().replace(/\s+/g, " ") === prev,
        );
        if (prevItem) {
          void removeSearch(prevItem.id);
        }
      }
      sessionRecordedRef.current = normalized;
      latestPendingSearchRef.current = null;
      void recordSearch(trimmed, counts);
    },
    [dbSearchHistory, recordSearch, removeSearch],
  );

  const flushPendingSearch = useCallback(() => {
    const pending = latestPendingSearchRef.current;
    if (!pending) return;
    commitRecordedSearch(pending.query, {
      offersCount: pending.offersCount,
      profilesCount: pending.profilesCount,
    });
  }, [commitRecordedSearch]);

  const flushPendingSearchRef = useRef(flushPendingSearch);
  flushPendingSearchRef.current = flushPendingSearch;

  useEffect(() => {
    if (!hasQuery) {
      setCategoryProfilesCount(0);
      latestPendingSearchRef.current = null;
      sessionRecordedRef.current = null;
    }
  }, [hasQuery]);

  useEffect(() => {
    if (!open) {
      flushPendingSearchRef.current();
      sessionRecordedRef.current = null;
      setQuery("");
      return;
    }
    void refreshSearchHistory();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(timer);
    };
  }, [open, refreshSearchHistory]);

  useEffect(() => {
    if (!open || trimmedQuery.length < 2) return;
    if (offersCount <= 0 && profilesCount <= 0) {
      if (!loading) latestPendingSearchRef.current = null;
      return;
    }
    latestPendingSearchRef.current = {
      query: trimmedQuery,
      offersCount,
      profilesCount,
    };
    const timer = window.setTimeout(() => {
      commitRecordedSearch(trimmedQuery, { offersCount, profilesCount });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [open, loading, trimmedQuery, offersCount, profilesCount, commitRecordedSearch]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelect = (result: SmartResult) => {
    if (trimmedQuery.length >= 2 && (offersCount > 0 || profilesCount > 0)) {
      commitRecordedSearch(trimmedQuery, { offersCount, profilesCount });
    }
    addRecent({
      id: result.id,
      kind: result.kind as any,
      title: result.title,
      subtitle: result.subtitle,
      to: result.to,
    });
    navigate(result.to);
    onClose();
  };

  const handleAction = (action: string, result: SmartResult) => {
    if (action === "message") {
      navigate(`/chat/${result.id}`);
      onClose();
    }
  };

  const goShortcut = (to: string, intent?: "hire" | "work") => {
    flushPendingSearch();
    if (intent) writeDiscoverHomeIntent(intent);
    navigate(to);
    onClose();
  };

  const homePath = !user
    ? "/searchpage"
    : profile?.role === "freelancer"
      ? "/freelancer/home"
      : "/client/home";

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
      onClick: () => goShortcut("/client/create", "hire"),
    },
    {
      key: "browse",
      icon: HeartHandshake,
      label: t("discoverHome.search.browseOffers"),
      hint: t("discoverHome.search.browseOffersHint"),
      onClick: () => goShortcut(homePath, "hire"),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-white dark:bg-zinc-950 md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Search"
    >
      <header
        className="shrink-0 border-b border-zinc-200/80 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] dark:border-white/10"
        style={{
          paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
          paddingRight: "max(0.75rem, env(safe-area-inset-right))",
        }}
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-full"
            onClick={() => {
              flushPendingSearch();
              onClose();
            }}
            aria-label="Close search"
          >
            <HeaderBackChevron />
          </Button>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-orange-500" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("discoverHome.searchPlaceholder", {
                defaultValue: "Search offers, events, or people...",
              })}
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-full border border-orange-300/90 bg-zinc-50 pe-10 ps-10 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus-visible:border-orange-400 focus-visible:outline-none dark:border-orange-400/50 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {query ? (
              <button
                type="button"
                className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-black/5 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          {onOpenNotifications ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              aria-label="Notifications"
              onClick={() => {
                onOpenNotifications();
                onClose();
              }}
            >
              <Bell className="h-6 w-6" strokeWidth={2} />
            </Button>
          ) : null}
        </div>
      </header>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        style={{
          paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
          paddingRight: "max(0.75rem, env(safe-area-inset-right))",
        }}
      >
        {!hasQuery ? (
          <div className="space-y-3.5">
            {dbSearchHistory.length > 0 ? (
              <div className="flex flex-col">
                {dbSearchHistory.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors active:bg-zinc-100/85 dark:active:bg-white/[0.06]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(item.query);
                        inputRef.current?.focus();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-start"
                    >
                      <Clock
                        className="h-5 w-5 shrink-0 text-orange-500 dark:text-orange-400"
                        strokeWidth={2}
                      />
                      <span className="truncate text-[15px] font-medium text-zinc-800 dark:text-zinc-100">
                        {item.query}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.query}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void removeSearch(item.id);
                      }}
                      className="shrink-0 rounded-full p-1 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2">
              {emptyActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.key}
                    type="button"
                    onClick={action.onClick}
                    className="group relative flex items-center gap-3 rounded-xl bg-zinc-100/75 px-3 py-2.5 text-left transition-colors duration-150 active:bg-orange-50/70 dark:bg-white/[0.04] dark:active:bg-orange-500/10"
                  >
                    <Icon
                      className="h-6 w-6 shrink-0 text-orange-500 dark:text-orange-400"
                      strokeWidth={1.9}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                        {action.label}
                      </span>
                      <span className="block truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                        {action.hint}
                      </span>
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-zinc-300 rtl:-scale-x-100 dark:text-zinc-600"
                      aria-hidden
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <SearchLanguageSwitchPrompt query={query} />
            <SearchDropdownCategoryProfiles
              query={query}
              onProfilesCountChange={setCategoryProfilesCount}
              onOpen={() => {
                flushPendingSearch();
                onClose();
              }}
            />
            {loading && results.length === 0 && !hasCategoryMatch ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                <p className="animate-pulse text-xs font-medium text-zinc-400">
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
                      r.kind === "recent"
                        ? "Recent"
                        : r.kind === "person"
                          ? "People"
                          : r.kind === "offer"
                            ? "Offers"
                            : r.kind === "event"
                              ? "Events"
                              : r.kind === "post"
                                ? "Posts"
                                : "Pages";
                    if (!groups[groupName]) groups[groupName] = [];
                    groups[groupName].push(r);
                  });

                  return groupOrder
                    .filter((g) => groups[g]?.length > 0)
                    .map((groupName) => (
                      <section key={groupName} className="space-y-1">
                        <h3 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                          {groupName}
                        </h3>
                        <div className="flex flex-col gap-0.5">
                          {groups[groupName].map((item) => (
                            <SearchResultItem
                              key={item.id}
                              result={item}
                              query={query}
                              onSelect={handleSelect}
                              onAction={handleAction}
                            />
                          ))}
                        </div>
                      </section>
                    ));
                })()}
              </div>
            ) : !hasCategoryMatch ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <SearchX className="h-8 w-8 text-zinc-400" />
                <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
                  {t("discoverHome.search.noResults", { query })}
                </p>
              </div>
            ) : null}

            {categoryMatch ? (
              <div className="mt-3 border-t border-zinc-100 pt-2.5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() =>
                    goShortcut(
                      discoverCategoryBrowsePath(
                        categoryMatch.categoryId,
                        "hire",
                        categoryMatch.otherSub,
                      ),
                      "hire",
                    )
                  }
                  className="group flex w-full items-center gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-2.5 text-left transition-all active:border-orange-200 active:bg-orange-50/80 dark:border-white/10 dark:bg-white/[0.04]"
                >
                  <img
                    src={categoryIllustrationThumbSrc(
                      categoryMatch.categoryId,
                      categoryMatch.otherSub,
                    )}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-black/[0.05] dark:ring-white/10"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold text-zinc-900 dark:text-zinc-50">
                      {t("discoverHome.search.browseCategoryTitle", {
                        title: feedCategoryLabel(
                          t,
                          categoryMatch.categoryId,
                          categoryMatch.otherSub,
                        ),
                        defaultValue: "Browse all {{title}}",
                      })}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      {t("discoverHome.search.browseCategoryHint", {
                        defaultValue: "Explore helpers & offers in this category",
                      })}
                    </span>
                  </span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
