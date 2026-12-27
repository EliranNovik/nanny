import i18n from "@/i18n";
import {
  REQUEST_HELP_FOLLOW_UP_LABELS,
  REQUEST_HELP_OPTION_LABELS,
  REQUEST_HELP_TASK_LABELS,
} from "@/lib/requestHelpSuggestionLabels";

const DESCRIBE_TASK_SLUG = "describe_my_task";
const SOMETHING_ELSE_SLUG = "something_else";

/** Internal / media / nested blobs — never show as raw chips. */
export const REQUEST_HELP_HIDDEN_DETAIL_KEYS = new Set([
  "suggestion_slugs",
  "follow_up",
  "task_summary",
  "source",
  "profile_post_id",
  "community_post_id",
  "images",
  "photos",
  "media",
  "videos",
  "media_items",
  "from_lat",
  "from_lng",
  "to_lat",
  "to_lng",
  "fromlat",
  "fromlng",
  "tolat",
  "tolng",
  "pickup_lat",
  "pickup_lng",
  "dropoff_lat",
  "dropoff_lng",
  "renewed_at",
  "renewedat",
  "volunteering",
  "other_type",
  "original_service_type",
  "custom_category",
  "subcategory",
  "children_ages",
  "availability",
  "rate",
  "rate_type",
  "hourly_rate",
  "service",
]);

export type RequestHelpSuggestionChip = {
  key: string;
  label: string;
};

function humanize(value: string): string {
  return value
    .trim()
    .replace(/(\d)_+(\d)/g, "$1-$2")
    .replace(/_/g, " ")
    .replace(/\bplus\b/gi, "+");
}

function labelForSlug(slug: string): string {
  const key = slug.trim();
  if (!key) return "";
  if (REQUEST_HELP_TASK_LABELS[key]) {
    return i18n.t(`requestHelpSuggestions.tasks.${key}`, {
      defaultValue: REQUEST_HELP_TASK_LABELS[key],
    });
  }
  if (REQUEST_HELP_OPTION_LABELS[key]) {
    return i18n.t(`requestHelpSuggestions.options.${key}`, {
      defaultValue: REQUEST_HELP_OPTION_LABELS[key],
    });
  }
  if (REQUEST_HELP_FOLLOW_UP_LABELS[key]) {
    return i18n.t(`requestHelpSuggestions.followUp.${key}`, {
      defaultValue: REQUEST_HELP_FOLLOW_UP_LABELS[key],
    });
  }
  return humanize(key);
}

function optionLabel(slug: string): string {
  const key = slug.trim();
  if (!key) return "";
  if (key === SOMETHING_ELSE_SLUG) {
    return i18n.t("requestHelpSuggestions.options.something_else", {
      defaultValue: REQUEST_HELP_OPTION_LABELS.something_else || "Something else",
    });
  }
  if (REQUEST_HELP_OPTION_LABELS[key]) {
    return i18n.t(`requestHelpSuggestions.options.${key}`, {
      defaultValue: REQUEST_HELP_OPTION_LABELS[key],
    });
  }
  return humanize(key);
}

export function readSuggestionSlugs(
  serviceDetails: Record<string, unknown> | null | undefined,
): string[] {
  const raw = serviceDetails?.suggestion_slugs;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (slug): slug is string =>
      typeof slug === "string" &&
      slug.trim().length > 0 &&
      slug !== DESCRIBE_TASK_SLUG,
  );
}

export function readFollowUpAnswers(
  serviceDetails: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const raw = serviceDetails?.follow_up;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

export function readTaskSummary(
  serviceDetails: Record<string, unknown> | null | undefined,
): string | null {
  const value = serviceDetails?.task_summary;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatFollowUpValue(key: string, value: unknown, answers: Record<string, unknown>): string | null {
  if (value == null || value === "") return null;

  if (typeof value === "boolean") return value ? "Yes" : null;

  if (typeof value === "string" || typeof value === "number") {
    const text = String(value).trim();
    if (!text) return null;
    if (text === SOMETHING_ELSE_SLUG) {
      const note = answers[`${key}_else`];
      if (typeof note === "string" && note.trim()) return note.trim();
      return optionLabel(SOMETHING_ELSE_SLUG);
    }
    // Known option slug, or free text / describe answer.
    if (REQUEST_HELP_OPTION_LABELS[text] || REQUEST_HELP_TASK_LABELS[text]) {
      return optionLabel(text);
    }
    return humanize(text);
  }

  if (Array.isArray(value)) {
    const elseNote = answers[`${key}_else`];
    const parts = value
      .map((item) => {
        if (typeof item !== "string" || !item.trim()) return null;
        if (item === SOMETHING_ELSE_SLUG && typeof elseNote === "string" && elseNote.trim()) {
          return elseNote.trim();
        }
        if (key === "children_ages" || key.includes("age")) {
          return (
            REQUEST_HELP_OPTION_LABELS[`age_${item}`] ||
            REQUEST_HELP_OPTION_LABELS[item] ||
            humanize(item)
          );
        }
        return optionLabel(item);
      })
      .filter((part): part is string => Boolean(part));
    return parts.length ? parts.join(", ") : null;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    // children_ages: { count, bands }
    if (typeof obj.count === "number" && Array.isArray(obj.bands)) {
      const bands = obj.bands
        .filter((band): band is string => typeof band === "string" && band.trim().length > 0)
        .map(
          (band) =>
            REQUEST_HELP_OPTION_LABELS[`age_${band}`] ||
            REQUEST_HELP_OPTION_LABELS[band] ||
            humanize(band),
        );
      if (obj.count < 1) return null;
      return bands.length
        ? `${obj.count} · ${bands.join(", ")}`
        : `${obj.count}`;
    }
    // pickup areas: { from, to }
    const from = typeof obj.from === "string" ? obj.from.trim() : "";
    const to = typeof obj.to === "string" ? obj.to.trim() : "";
    if (from || to) {
      if (from && to) return `${from} → ${to}`;
      return from || to;
    }
  }

  return null;
}

/**
 * Task chips + follow-up answers for request cards / modals.
 * Prefers structured mobile suggestion fields; never dumps raw objects.
 */
export function requestHelpSuggestionChips(
  serviceType: string | null | undefined,
  serviceDetails: Record<string, unknown> | null | undefined,
): RequestHelpSuggestionChip[] {
  void serviceType;
  if (!serviceDetails || typeof serviceDetails !== "object") return [];

  const slugs = readSuggestionSlugs(serviceDetails);
  const answers = readFollowUpAnswers(serviceDetails);
  const chips: RequestHelpSuggestionChip[] = [];
  const seen = new Set<string>();

  const push = (key: string, label: string | null | undefined) => {
    const text = label?.trim();
    if (!text) return;
    const norm = text.toLowerCase();
    if (seen.has(key) || seen.has(`label:${norm}`)) return;
    seen.add(key);
    seen.add(`label:${norm}`);
    chips.push({ key, label: text });
  };

  for (const slug of slugs) {
    push(slug, labelForSlug(slug));
  }

  for (const [key, value] of Object.entries(answers)) {
    if (key.endsWith("_else")) continue;
    if (key === DESCRIBE_TASK_SLUG) {
      // Describe text belongs in notes/description, not as a chip duplicate of task_summary.
      continue;
    }
    push(key, formatFollowUpValue(key, value, answers));
  }

  // Legacy flat fields still used by web compose / older posts.
  if (typeof serviceDetails.cleaning_type === "string") {
    push("cleaning_type", humanize(serviceDetails.cleaning_type));
  }
  if (typeof serviceDetails.kids_count === "string") {
    push("kids_count", `${humanize(serviceDetails.kids_count)} kids`);
  }
  if (typeof serviceDetails.people_count === "string") {
    push("people_count", `${humanize(serviceDetails.people_count)} people`);
  }
  if (typeof serviceDetails.from_address === "string" && serviceDetails.from_address.trim()) {
    push("from_address", `From: ${serviceDetails.from_address.trim()}`);
  }
  if (typeof serviceDetails.to_address === "string" && serviceDetails.to_address.trim()) {
    push("to_address", `To: ${serviceDetails.to_address.trim()}`);
  }

  return chips;
}

/** One-line secondary detail under the category (first suggestion chip or task summary). */
export function requestHelpSuggestionDetailLine(
  serviceType: string | null | undefined,
  serviceDetails: Record<string, unknown> | null | undefined,
): string | null {
  const chips = requestHelpSuggestionChips(serviceType, serviceDetails);
  if (chips[0]?.label) return chips[0].label;
  return readTaskSummary(serviceDetails);
}

/** Prefer structured task summary / suggestion title for headlines. */
export function requestHelpSuggestionTitle(
  serviceType: string | null | undefined,
  serviceDetails: Record<string, unknown> | null | undefined,
): string | null {
  const answers = readFollowUpAnswers(serviceDetails);
  const specific = answers.moreSpecifically;
  if (Array.isArray(specific)) {
    const labels = specific
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .map((item) => optionLabel(item))
      .filter(Boolean);
    if (labels.length > 0) return labels.join(" · ");
  } else if (typeof specific === "string" && specific.trim()) {
    const label = optionLabel(specific);
    if (label) return label;
  }
  const slugs = readSuggestionSlugs(serviceDetails);
  const chips = requestHelpSuggestionChips(serviceType, serviceDetails);
  const taskChips = chips.filter((chip) => slugs.includes(chip.key));
  // Card headline = picked task suggestions (e.g. "After an event · Kitchen").
  if (taskChips.length > 0) {
    return taskChips.map((chip) => chip.label).join(" · ");
  }
  const summary = readTaskSummary(serviceDetails);
  if (summary) return summary;
  // Fall back to the first follow-up chip when tasks weren't stored as slugs.
  if (chips[0]?.label) return chips[0].label;
  return null;
}

export function isRequestHelpVolunteering(
  serviceDetails: Record<string, unknown> | null | undefined,
  budgetRateType?: string | null,
): boolean {
  if (budgetRateType === "volunteer") return true;
  return serviceDetails?.volunteering === true;
}
