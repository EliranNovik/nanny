import {
  canonicalJobServiceType,
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
  serviceCategoryLabel,
  type ServiceCategoryId,
} from "@/lib/serviceCategories";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import { helpCategoryIdFromServiceDetails } from "@/lib/discoverCategoryTileIcons";

export type DiscoverHomeCategoryFilter = ServiceCategoryId | "all";

export type DiscoverOpenHelpRequestSort = "newest" | "oldest" | "today" | "now";

export type DiscoverHomeListingSort =
  | "newest"
  | "oldest"
  | "when"
  | "reviews"
  | "category"
  | "nearest";

export const DISCOVER_HOME_LISTING_SORTS: {
  id: DiscoverHomeListingSort;
  label: string;
}[] = [
  { id: "newest", label: "Date posted" },
  { id: "oldest", label: "Oldest" },
  { id: "when", label: "When" },
  { id: "reviews", label: "Reviews" },
  { id: "category", label: "Category" },
  { id: "nearest", label: "Location" },
];

export type DiscoverHomeWhenFilter = "" | "now" | "not_sure";

export type DiscoverHomeListingFilters = {
  dateFrom: string;
  dateTo: string;
  when: DiscoverHomeWhenFilter;
  categories: string[];
  reviewMin: string;
  reviewMax: string;
  distanceMaxKm: string;
};

export const EMPTY_LISTING_FILTERS: DiscoverHomeListingFilters = {
  dateFrom: "",
  dateTo: "",
  when: "",
  categories: [],
  reviewMin: "",
  reviewMax: "",
  distanceMaxKm: "",
};

export type DiscoverHomeCategoryGroup<T> = {
  id: string;
  label: string;
  browseCategoryId: string;
  browseSub: string | null;
  items: T[];
};

/**
 * Home rows: main categories always first, even with no posts.
 * Other-help subcategories follow, busiest first.
 * Posts that are Other help but not a known subcategory stay in one Other help row at the end.
 */
export function discoverHomeCategoryGroups<T>(
  items: T[],
  matches: (item: T, categoryId: string) => boolean,
): DiscoverHomeCategoryGroup<T>[] {
  const mainRows = SERVICE_CATEGORIES.filter((category) => category.id !== "other_help").map(
    (category) => ({
      id: category.id,
      label: serviceCategoryLabel(category.id),
      browseCategoryId: category.id,
      browseSub: null as string | null,
      items: items.filter((item) => matches(item, category.id)),
    }),
  );

  const subRows = OTHER_HELP_SUBCATEGORIES.map((sub) => ({
    id: sub.id,
    label: sub.label,
    browseCategoryId: "other_help",
    browseSub: sub.id,
    items: items.filter((item) => matches(item, sub.id)),
  }))
    .filter((row) => row.items.length > 0)
    .sort((a, b) => b.items.length - a.items.length);

  const groupedIds = new Set(subRows.flatMap((row) => row.items));

  const leftover = items.filter(
    (item) => matches(item, "other_help") && !groupedIds.has(item),
  );
  const otherRow =
    leftover.length > 0
      ? [
          {
            id: "other_help",
            label: serviceCategoryLabel("other_help"),
            browseCategoryId: "other_help",
            browseSub: null,
            items: leftover,
          },
        ]
      : [];

  return [...mainRows, ...subRows, ...otherRow];
}

export function discoverCategoryBrowsePath(
  categoryId: string,
  mode: "hire" | "work",
  sub?: string | null,
): string {
  const params = new URLSearchParams({ mode });
  if (sub) params.set("sub", sub);
  return `/browse/${encodeURIComponent(categoryId)}?${params.toString()}`;
}

export function listingFiltersAreActive(filters: DiscoverHomeListingFilters): boolean {
  return Boolean(
    filters.dateFrom ||
      filters.dateTo ||
      filters.when ||
      filters.categories.length ||
      filters.reviewMin ||
      filters.reviewMax ||
      filters.distanceMaxKm,
  );
}

export type ListingFilterFields = {
  createdAt: string | null;
  when: string | null;
  categoryId: string | null;
  customCategory?: string | null;
  rating: number | null;
  distanceKm: number | null;
};

function dayBound(value: string, end: boolean): number | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function matchesWhen(createdAt: string | null, when: string | null, selected: DiscoverHomeWhenFilter): boolean {
  if (!selected) return true;
  const token = (when || "").trim().toLowerCase();
  if (selected === "not_sure") {
    return token === "not_sure" || token === "flexible" || token === "i_am_flexible";
  }
  if (selected === "now") {
    if (token) return token === "now";
    const created = new Date(createdAt ?? 0);
    if (Number.isNaN(created.getTime())) return false;
    return Date.now() - created.getTime() <= 24 * 60 * 60 * 1000;
  }
  if (token) return token === selected;
  return true;
}

export function matchesListingFilters(
  item: ListingFilterFields,
  filters: DiscoverHomeListingFilters,
): boolean {
  const created = new Date(item.createdAt ?? 0).getTime();
  const from = dayBound(filters.dateFrom, false);
  const to = dayBound(filters.dateTo, true);
  if (from != null && (!Number.isFinite(created) || created < from)) return false;
  if (to != null && (!Number.isFinite(created) || created > to)) return false;
  if (!matchesWhen(item.createdAt, item.when, filters.when)) return false;
  if (filters.categories.length > 0) {
    const itemKeys = new Set<string>();
    for (const raw of [item.categoryId, item.customCategory]) {
      const value = (raw ?? "").trim().toLowerCase();
      if (!value) continue;
      itemKeys.add(value);
      const hint = catalogKeyFromHint(value);
      if (hint) itemKeys.add(hint);
    }
    const selected = filters.categories.map((category) => category.toLowerCase());
    const matches = selected.some((id) => {
      const hint = catalogKeyFromHint(id);
      return itemKeys.has(id) || (hint ? itemKeys.has(hint) : false);
    });
    if (!matches) return false;
  }
  const minRating = filters.reviewMin.trim() === "" ? null : Number(filters.reviewMin);
  const maxRating = filters.reviewMax.trim() === "" ? null : Number(filters.reviewMax);
  if (minRating != null && Number.isFinite(minRating)) {
    if (item.rating == null || item.rating < minRating) return false;
  }
  if (maxRating != null && Number.isFinite(maxRating)) {
    if (item.rating == null || item.rating > maxRating) return false;
  }
  const maxKm = filters.distanceMaxKm.trim() === "" ? null : Number(filters.distanceMaxKm);
  if (maxKm != null && Number.isFinite(maxKm)) {
    if (item.distanceKm == null || item.distanceKm > maxKm) return false;
  }
  return true;
}

const OTHER_SUBCATEGORY_IDS = new Set(
  OTHER_HELP_SUBCATEGORIES.map((s) => s.id),
);

export function isOtherHelpSubcategoryId(
  value: string | null | undefined,
): boolean {
  return !!value && OTHER_SUBCATEGORY_IDS.has(value);
}

export function filterOpenHelpRequestsByCategory<
  T extends {
    service_type: string | null;
    service_details?: Record<string, unknown> | null;
  },
>(
  rows: T[],
  categoryFilter: DiscoverHomeCategoryFilter,
  otherSubFilter: string | null = null,
): T[] {
  if (categoryFilter === "all") return rows;
  if (categoryFilter === "other_help") {
    return rows.filter((row) => {
      if (canonicalJobServiceType(row.service_type, row.service_details) !== "other_help") {
        return false;
      }
      if (!otherSubFilter) return true;
      const sub = helpCategoryIdFromServiceDetails(row.service_details);
      return sub === otherSubFilter;
    });
  }
  return rows.filter(
    (row) =>
      canonicalJobServiceType(row.service_type, row.service_details).toLowerCase() ===
      categoryFilter,
  );
}

export function applyOpenHelpRequestDiscoverSort<
  T extends { created_at: string | null; when_timeframe?: string | null },
>(rows: T[], sort: DiscoverOpenHelpRequestSort): T[] {
  let result = [...rows];

  if (sort === "today") {
    result = result.filter((row) => row.when_timeframe === "today");
  } else if (sort === "now") {
    result = result.filter((row) => row.when_timeframe === "now");
  }

  result.sort((a, b) => {
    const aTime = new Date(a.created_at ?? 0).getTime();
    const bTime = new Date(b.created_at ?? 0).getTime();
    return sort === "oldest" ? aTime - bTime : bTime - aTime;
  });

  return result;
}
