import {
  catalogKeyFromHint,
  catalogKeyFromSuggestionSlugs,
} from "@/lib/requestHelpSuggestionCatalog";

/** Canonical job / request service types — align with job_requests.service_type and the create flow. */

export const SERVICE_CATEGORY_IDS = [
  "cleaning",
  "cooking",
  "pickup_delivery",
  "nanny",
  "home_maintenance",
  "other_help",
] as const;

export type ServiceCategoryId = (typeof SERVICE_CATEGORY_IDS)[number];

export const SERVICE_CATEGORIES: {
  id: ServiceCategoryId;
  label: string;
  description: string;
  imageSrc: string;
}[] = [
  {
    id: "cleaning",
    label: "Cleaning",
    description: "Professional home care",
    imageSrc: "/category-icons/cleaning.png?v=20261102b",
  },
  {
    id: "cooking",
    label: "Cooking",
    description: "Meals at home",
    imageSrc: "/category-icons/cooking.png?v=20261102b",
  },
  {
    id: "pickup_delivery",
    label: "Pick up & delivery",
    description: "Errands & courier",
    imageSrc: "/category-icons/pickup_delivery.png?v=20261102b",
  },
  {
    id: "nanny",
    label: "Nanny",
    description: "Trusted childcare",
    imageSrc: "/category-icons/nanny.png?v=20261102b",
  },
  {
    id: "home_maintenance",
    label: "Home Maintenance",
    description: "Repairs & upkeep",
    imageSrc: "/category-icons/home_maintenance.png?v=20261102b",
  },
  {
    id: "other_help",
    label: "Other help",
    description: "Anything else",
    imageSrc: "/category-icons/other_help.png?v=20261102b",
  },
];

/** Not a DB category — Discover-only tile that loads all posts (RPC with no filter). */
export const ALL_HELP_CATEGORY_ID = "all_help" as const;

export type DiscoverHomeCategoryId =
  | ServiceCategoryId
  | typeof ALL_HELP_CATEGORY_ID;

/** Discover home category grid: service types plus “All help”. */
export const DISCOVER_HOME_CATEGORIES: {
  id: DiscoverHomeCategoryId;
  label: string;
  description: string;
  imageSrc: string;
}[] = [
  ...SERVICE_CATEGORIES,
  {
    id: ALL_HELP_CATEGORY_ID,
    label: "All help",
    description: "Browse every category",
    imageSrc: "/pexels-rdne-6646861.jpg",
  },
];

export function isAllHelpCategory(value: string | null | undefined): boolean {
  return value === ALL_HELP_CATEGORY_ID;
}

export function isServiceCategoryId(
  value: string | null | undefined,
): value is ServiceCategoryId {
  return !!value && (SERVICE_CATEGORY_IDS as readonly string[]).includes(value);
}

/** If Postgres rejected a newer category id, we persist other_help and keep the UI id here. */
export function originalServiceTypeFromDetails(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const value = (details as { original_service_type?: unknown }).original_service_type;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const NESTED_MAIN_HIRE_KEYS = [
  "other_type",
  "custom_category",
  "subcategory",
  "service",
  "category",
] as const;

function nestedMainHireCategory(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const rec = details as Record<string, unknown>;
  for (const key of NESTED_MAIN_HIRE_KEYS) {
    const value = rec[key];
    if (typeof value !== "string") continue;
    const id = value.trim().toLowerCase();
    if (isServiceCategoryId(id) && id !== "other_help") return id;
    const fromHint = catalogKeyFromHint(id);
    if (fromHint && isServiceCategoryId(fromHint) && fromHint !== "other_help") {
      return fromHint;
    }
  }
  return null;
}

export function canonicalJobServiceType(
  serviceType: string | null | undefined,
  details?: unknown,
): string {
  const original = originalServiceTypeFromDetails(details);
  if (original && isServiceCategoryId(original) && original !== "other_help") {
    return original;
  }
  const nested = nestedMainHireCategory(details);
  if (nested) return nested;
  const current = (serviceType || "").trim();
  if (current && isServiceCategoryId(current) && current !== "other_help") {
    return current;
  }
  const fromCurrent = catalogKeyFromHint(current);
  if (fromCurrent && isServiceCategoryId(fromCurrent) && fromCurrent !== "other_help") {
    return fromCurrent;
  }
  const fromSlugs = catalogKeyFromSuggestionSlugs(details);
  if (fromSlugs && isServiceCategoryId(fromSlugs) && fromSlugs !== "other_help") {
    return fromSlugs;
  }
  if (original && isServiceCategoryId(original)) return original;
  return current || "other_help";
}

export function getServiceCategoryImage(id?: string | null): string {
  if (!id) return "/pexels-rdne-6646861.jpg";
  return (
    SERVICE_CATEGORIES.find((c) => c.id === id)?.imageSrc ??
    "/pexels-rdne-6646861.jpg"
  );
}

export function serviceCategoryLabel(id?: string | null): string {
  if (!id) return "Help request";
  return (
    SERVICE_CATEGORIES.find((c) => c.id === id)?.label ??
    OTHER_HELP_SUBCATEGORIES.find((s) => s.id === id)?.label ??
    id.replace(/_/g, " ")
  );
}

/**
 * Subcategories shown when the user picks the `other_help` category.
 * These are a fixed list — when "Other" is chosen the user selects one of these
 * rather than typing a free-form category.
 */
export const OTHER_HELP_SUBCATEGORIES: { id: string; label: string }[] = [
  { id: "beauty_personal_care", label: "Beauty & Personal Care" },
  { id: "heavy_lifting_moving", label: "Heavy Lifting & Moving Help" },
  { id: "coaching_lessons", label: "Coaching & Lessons" },
  { id: "shopping_errands", label: "Shopping & Errands" },
  { id: "pet_help", label: "Pet Help" },
  { id: "elderly_help", label: "Elderly Help" },
  { id: "paperwork_bureaucracy", label: "Paperwork & Bureaucracy Help" },
  { id: "event_help", label: "Event Help" },
  { id: "technical_help", label: "Technical Help" },
  { id: "digital_creative", label: "Digital & Creative Help" },
  { id: "religious_community", label: "Religious / Community Help" },
];

/** Resolve an `other_help` subcategory id to its display label (null if unknown). */
export function otherHelpSubcategoryLabel(
  id?: string | null,
): string | null {
  if (!id) return null;
  return OTHER_HELP_SUBCATEGORIES.find((s) => s.id === id)?.label ?? null;
}

/**
 * When category is `other_help`, show the chosen subcategory label.
 * Accepts both new subcategory ids and legacy free-text values (shown as-is).
 */
export function postServiceCategoryLabel(
  categoryId?: string | null,
  customCategory?: string | null,
): string {
  const customHint = catalogKeyFromHint(customCategory);
  if (customHint && customHint !== "other_help") {
    const subLabel = otherHelpSubcategoryLabel(customHint);
    if (subLabel) return subLabel;
    if (isServiceCategoryId(customHint)) return serviceCategoryLabel(customHint);
  }
  if (categoryId === "other_help" && customCategory?.trim()) {
    const trimmed = customCategory.trim();
    return otherHelpSubcategoryLabel(trimmed) ?? trimmed;
  }
  return serviceCategoryLabel(categoryId);
}

export const CUSTOM_POST_CATEGORY_MAX_LEN = 15;
