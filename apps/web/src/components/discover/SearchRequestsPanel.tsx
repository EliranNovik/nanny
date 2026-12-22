import { useMemo, useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Check, Loader2, MapPin, SlidersHorizontal, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useDiscoverOpenHelpRequests } from "@/hooks/data/useDiscoverOpenHelpRequests";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { isOpenHelpRequestWhenExpired } from "@/lib/openHelpRequestDisplay";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { storageImageUrl } from "@/lib/imageTransform";
import { isolatedOpenRequestPath } from "@/lib/jobRequestShare";
import {
  canonicalJobServiceType,
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const REQUEST_FILTER_CATEGORIES = [
  ...SERVICE_CATEGORIES.filter((category) => category.id !== "other_help").map(
    (category) => category.id,
  ),
  ...OTHER_HELP_SUBCATEGORIES.map((category) => category.id),
];

const requestRowClass =
  "group relative flex w-full items-center gap-3.5 rounded-2xl px-2 py-2 text-start transition hover:bg-zinc-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:hover:bg-white/[0.05]";

function requestCategoryId(serviceType: string | null | undefined, serviceDetails: unknown): string {
  const details =
    serviceDetails && typeof serviceDetails === "object"
      ? (serviceDetails as Record<string, unknown>)
      : null;
  const sub =
    typeof details?.other_help_subcategory === "string"
      ? details.other_help_subcategory
      : typeof details?.subcategory === "string"
        ? details.subcategory
        : null;
  const canonical = canonicalJobServiceType(serviceType, serviceDetails);
  if (canonical === "other_help" && sub) return sub;
  return canonical;
}

function requestThumbnail(
  imageUrls: string[] | null | undefined,
  categoryId: string,
): string {
  const first = Array.isArray(imageUrls) ? imageUrls.find((u) => typeof u === "string" && u.trim()) : null;
  if (first) {
    return storageImageUrl(first, { width: 160, height: 160 }) || first;
  }
  return categoryIllustrationSrc(categoryId);
}

export function SearchRequestsPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setFilterOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [filterOpen]);

  const { data: openRequests = [], isLoading } = useDiscoverOpenHelpRequests(
    true,
    isAdmin ? null : user?.id,
    isAdmin ? 200 : undefined,
  );

  const activeRequests = useMemo(
    () =>
      openRequests.filter(
        (row) => !isOpenHelpRequestWhenExpired(row.when_timeframe, row.created_at),
      ),
    [openRequests],
  );

  const filteredRequests = useMemo(() => {
    if (!categoryFilter) return activeRequests.slice(0, 30);
    return activeRequests
      .filter((row) => {
        const cat = requestCategoryId(row.service_type, row.service_details);
        const canonical = canonicalJobServiceType(row.service_type, row.service_details);
        return cat === categoryFilter || canonical === categoryFilter;
      })
      .slice(0, 30);
  }, [activeRequests, categoryFilter]);

  const requestIdsKey = useMemo(
    () => filteredRequests.map((r) => r.id).sort().join(","),
    [filteredRequests],
  );

  const { data: interestedCountByJobId = new Map<string, number>() } = useQuery({
    queryKey: ["search-requests-panel-interested", requestIdsKey],
    enabled: Boolean(requestIdsKey),
    staleTime: 30_000,
    queryFn: async () => {
      const ids = requestIdsKey.split(",").filter(Boolean);
      const counts = new Map<string, number>();
      if (ids.length === 0) return counts;
      const { data, error } = await supabase
        .from("job_confirmations")
        .select("job_id")
        .eq("status", "available")
        .in("job_id", ids);
      if (error || !data) return counts;
      for (const row of data) {
        const jobId = row.job_id as string | null;
        if (!jobId) continue;
        counts.set(jobId, (counts.get(jobId) ?? 0) + 1);
      }
      return counts;
    },
  });

  const categoryLabel = (id: string) => feedCategoryLabel(t, id);

  return (
    <aside
      className="hidden min-h-0 w-[22rem] shrink-0 flex-col self-start overflow-hidden border-s border-zinc-200/80 bg-transparent dark:border-white/10 lg:sticky lg:top-[5.5rem] lg:flex lg:max-h-[calc(100dvh-5.5rem)] xl:w-[24rem]"
      aria-label={t("discoverHome.search.browseRequests", { defaultValue: "Requests" })}
    >
      <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 pb-2 pt-5">
        <h2 className="text-[18px] font-black tracking-tight text-zinc-900 dark:text-white">
          {t("discoverHome.search.requestsHeading", { defaultValue: "Requests" })}
        </h2>
        <div className="relative" ref={filterRef}>
          <button
            type="button"
            aria-expanded={filterOpen}
            aria-haspopup="menu"
            aria-label={t("findHelpersPage.filter")}
            onClick={() => setFilterOpen((open) => !open)}
            className={cn(
              "inline-flex h-8 max-w-[10.5rem] items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition-colors",
              categoryFilter
                ? "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200 dark:bg-orange-500/15 dark:text-orange-200 dark:ring-orange-400/30"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
            <span className="truncate">
              {categoryFilter ? categoryLabel(categoryFilter) : t("findHelpersPage.filter")}
            </span>
          </button>
          {filterOpen ? (
            <div
              role="menu"
              aria-label={t("findHelpersPage.filterCategories")}
              className="absolute end-0 top-full z-30 mt-1.5 max-h-80 w-56 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl shadow-zinc-900/10 [scrollbar-width:thin] dark:border-white/10 dark:bg-zinc-900 dark:shadow-black/40"
            >
              <button
                type="button"
                role="menuitemradio"
                aria-checked={categoryFilter == null}
                onClick={() => {
                  setCategoryFilter(null);
                  setFilterOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold",
                  categoryFilter == null
                    ? "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-200"
                    : "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10",
                )}
              >
                <Check
                  className={cn("h-3.5 w-3.5 shrink-0", categoryFilter == null ? "opacity-100" : "opacity-0")}
                  aria-hidden
                />
                {t("findHelpersPage.pills.all")}
              </button>
              {REQUEST_FILTER_CATEGORIES.map((id) => {
                const selected = categoryFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setCategoryFilter(selected ? null : id);
                      setFilterOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold",
                      selected
                        ? "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-200"
                        : "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10",
                    )}
                  >
                    <Check
                      className={cn("h-3.5 w-3.5 shrink-0", selected ? "opacity-100" : "opacity-0")}
                      aria-hidden
                    />
                    <span className="truncate">{categoryLabel(id)}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3.5 pb-6 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoading && filteredRequests.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : filteredRequests.length === 0 ? (
          <p className="py-10 text-center text-sm font-medium text-zinc-500 dark:text-zinc-400">
            {t("discoverHome.search.noRequests", { defaultValue: "No open requests in this category." })}
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredRequests.map((req) => {
              const catId = requestCategoryId(req.service_type, req.service_details);
              const catLabel = categoryLabel(catId);
              const title =
                req.notes?.trim() ||
                t("discoverHome.search.requestFallbackTitle", {
                  category: catLabel,
                  defaultValue: `${catLabel} request`,
                });
              const city = feedLocationDisplayLabel(t, req.location_city);
              const interestedCount = interestedCountByJobId.get(req.id) ?? 0;
              const rawImages = (req.service_details as { images?: string[] } | null)?.images;

              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => navigate(isolatedOpenRequestPath(req.id))}
                  className={requestRowClass}
                >
                  <img
                    src={requestThumbnail(rawImages, catId)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-20 w-20 shrink-0 rounded-2xl bg-zinc-200 object-cover ring-1 ring-black/[0.05] dark:bg-zinc-800 dark:ring-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[13.5px] font-bold leading-snug text-zinc-900 group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
                      {title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                      <span>{catLabel}</span>
                      {city ? (
                        <span className="inline-flex items-center gap-0.5 truncate">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="truncate">{city}</span>
                        </span>
                      ) : null}
                      {interestedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <Users className="h-3 w-3 shrink-0" aria-hidden />
                          <span>
                            {interestedCount}{" "}
                            {t("discoverHome.search.interested", { defaultValue: "interested" })}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
