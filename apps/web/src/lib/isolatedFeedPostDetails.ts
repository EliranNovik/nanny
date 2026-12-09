import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import type { FeedPickupRoute } from "@/lib/globalFeedPostUi";
import {
  formatOpenHelpRequestBudget,
  formatOpenHelpRequestWhen,
  prettyDurationLabel,
} from "@/lib/openHelpRequestDisplay";
import {
  REQUEST_HELP_HIDDEN_DETAIL_KEYS,
  requestHelpSuggestionChips,
} from "@/lib/requestHelpSuggestionDisplay";
import {
  formatOfferAvailability,
  parseOfferAvailability,
} from "@/lib/offerAvailability";
import { listingUserNotes } from "@/lib/localizedListingCopy";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";

export type IsolatedFeedDetailKind =
  | "location"
  | "from"
  | "to"
  | "when"
  | "schedule"
  | "duration"
  | "shift"
  | "careType"
  | "frequency"
  | "budget"
  | "rate"
  | "availability"
  | "people"
  | "kids"
  | "task"
  | "notes";

export type IsolatedFeedDetailRow = {
  key: string;
  kind: IsolatedFeedDetailKind;
  value: string;
  token?: string | null;
  dateIso?: string | null;
};

function humanize(value: string): string {
  return value.trim().replace(/(\d)_+(\d)/g, "$1-$2").replace(/_/g, " ");
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

const SKIP_DETAIL_KEYS = new Set([
  ...REQUEST_HELP_HIDDEN_DETAIL_KEYS,
  "from_address",
  "to_address",
  "fromaddress",
  "toaddress",
  "cleaning_type",
  "kids_count",
  "people_count",
  "original_service_type",
  "availability",
]);

const NOTE_KEYS = new Set([
  "custom",
  "note",
  "notes",
  "details",
  "description",
  "message",
  "extra_info",
  "special_requests",
]);

function kindForServiceKey(key: string): IsolatedFeedDetailKind {
  const k = key.toLowerCase();
  if (k.includes("kid") || k.includes("child")) return "kids";
  if (k.includes("people") || k.includes("guest")) return "people";
  if (k.includes("clean") || k.includes("cook") || k.includes("task")) return "task";
  return "task";
}

function serviceDetailRows(
  details: Record<string, unknown> | null | undefined,
  serviceType?: string | null,
): IsolatedFeedDetailRow[] {
  if (!details) return [];
  const rows: IsolatedFeedDetailRow[] = [];

  // Prefer curated suggestion / follow-up chips from the mobile request flow.
  const suggestionChips = requestHelpSuggestionChips(serviceType, details);
  if (suggestionChips.length > 0) {
    const grouped = new Map<IsolatedFeedDetailKind, string[]>();
    for (const chip of suggestionChips) {
      const kind = kindForServiceKey(chip.key);
      const list = grouped.get(kind) ?? [];
      list.push(chip.label);
      grouped.set(kind, list);
    }
    for (const [kind, labels] of grouped) {
      rows.push({
        key: `sd-${kind}`,
        kind,
        value: labels.join(", "),
      });
    }
    return rows;
  }

  for (const [rawKey, rawValue] of Object.entries(details)) {
    const key = rawKey.trim();
    if (!key || SKIP_DETAIL_KEYS.has(key.toLowerCase())) continue;
    if (NOTE_KEYS.has(key.toLowerCase())) continue;
    if (rawValue == null || rawValue === "") continue;
    if (Array.isArray(rawValue)) continue;
    if (typeof rawValue === "object") continue;
    if (typeof rawValue === "boolean") {
      rows.push({
        key: `sd-${key}`,
        kind: kindForServiceKey(key),
        value: `${humanize(key)}: ${rawValue ? "Yes" : "No"}`,
      });
      continue;
    }
    const stringVal = asTrimmedString(rawValue);
    if (!stringVal) continue;
    // Skip fake community-hire leftovers.
    if (stringVal === "n/a" || stringVal.toLowerCase() === "occasional") continue;
    const label = humanize(key).replace(/\bcount\b/gi, "").trim();
    rows.push({
      key: `sd-${key}`,
      kind: kindForServiceKey(key),
      value: label ? `${label}: ${humanize(stringVal)}` : humanize(stringVal),
    });
  }
  return rows;
}

export function isolatedFeedDetailRows(input: {
  source: "post" | "job_request" | "availability";
  postTypeId: string | null;
  metadata?: Record<string, unknown> | null;
  caption?: string | null;
  row?: DiscoverOpenHelpRequestRow;
  locationLine: string | null;
  whenLabel: string | null;
  pickupRoute: FeedPickupRoute | null;
  rateTypeLabel: string | null;
}): IsolatedFeedDetailRow[] {
  const {
    source,
    postTypeId,
    metadata,
    caption,
    row,
    locationLine,
    whenLabel,
    pickupRoute,
    rateTypeLabel,
  } = input;
  const rows: IsolatedFeedDetailRow[] = [];
  const seen = new Set<string>();

  const push = (rowItem: IsolatedFeedDetailRow) => {
    const normalized = rowItem.value.trim().toLowerCase();
    if (!normalized || seen.has(`${rowItem.kind}:${normalized}`)) return;
    seen.add(`${rowItem.kind}:${normalized}`);
    rows.push(rowItem);
  };

  if (locationLine) {
    push({ key: "location", kind: "location", value: locationLine });
  }
  if (pickupRoute?.from_address?.trim()) {
    push({
      key: "from",
      kind: "from",
      value: pickupRoute.from_address.trim(),
    });
  }
  if (pickupRoute?.to_address?.trim()) {
    push({
      key: "to",
      kind: "to",
      value: pickupRoute.to_address.trim(),
    });
  }
  const whenFromRow = row ? formatOpenHelpRequestWhen(row) : null;
  if (whenFromRow) {
    push({
      key: "when",
      kind: "when",
      value: whenFromRow,
      token: row?.when_timeframe ?? null,
      dateIso:
        row?.when_timeframe === "custom" && row.custom_when_at
          ? row.custom_when_at
          : null,
    });
  } else if (whenLabel) {
    const metaWhen =
      typeof metadata?.when_timeframe === "string" ? metadata.when_timeframe : null;
    const metaCustom =
      typeof metadata?.custom_when_at === "string" ? metadata.custom_when_at : null;
    push({
      key: "when",
      kind: "when",
      value: whenLabel,
      token: metaWhen,
      dateIso: metaWhen === "custom" && metaCustom ? metaCustom : null,
    });
  }

  const isHelpRequest =
    source === "job_request" || postTypeId === "request_help";
  if (row?.start_at && !isHelpRequest) {
    const start = new Date(row.start_at);
    if (!Number.isNaN(start.getTime())) {
      push({
        key: "schedule",
        kind: "schedule",
        value: start.toLocaleString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        dateIso: row.start_at,
      });
    }
  }

  const detailsForChips =
    row?.service_details ??
    (metadata?.service_details && typeof metadata.service_details === "object"
      ? (metadata.service_details as Record<string, unknown>)
      : metadata &&
          (Array.isArray(metadata.suggestion_slugs) || metadata.follow_up || metadata.task_summary)
        ? (metadata as Record<string, unknown>)
        : null);
  const hasSuggestionFlow = Array.isArray(detailsForChips?.suggestion_slugs);

  const durationToken =
    asTrimmedString(row?.time_duration) ||
    asTrimmedString(metadata?.time_duration);
  const duration = prettyDurationLabel(durationToken, {
    hideDefaultMobileDuration: hasSuggestionFlow,
  });
  if (duration) {
    push({
      key: "duration",
      kind: "duration",
      value: duration,
      token: durationToken,
    });
  }

  const shiftToken = asTrimmedString(row?.shift_hours);
  const shift = prettyDurationLabel(shiftToken);
  if (shift) {
    push({ key: "shift", kind: "shift", value: shift, token: shiftToken });
  }

  const careType = asTrimmedString(row?.care_type);
  // Hide community-hire placeholder "occasional" / "n/a".
  if (careType && careType.toLowerCase() !== "occasional" && careType.toLowerCase() !== "n/a") {
    push({
      key: "careType",
      kind: "careType",
      value: humanize(careType),
      token: careType,
    });
  }

  const frequency = asTrimmedString(row?.care_frequency);
  // Mobile request-help always sends one_time — only show when it adds meaning.
  if (frequency && !(hasSuggestionFlow && frequency === "one_time")) {
    push({
      key: "frequency",
      kind: "frequency",
      value: humanize(frequency),
      token: frequency,
    });
  }

  const serviceType =
    (typeof row?.service_details?.original_service_type === "string"
      ? row.service_details.original_service_type
      : null) ||
    row?.service_type ||
    (typeof metadata?.category === "string" ? metadata.category : null) ||
    (typeof metadata?.service_type === "string" ? metadata.service_type : null);

  for (const extra of serviceDetailRows(detailsForChips, serviceType)) {
    push(extra);
  }

  if (source === "job_request" && row) {
    const budget = formatOpenHelpRequestBudget(row);
    if (budget) {
      push({
        key: "budget",
        kind: "budget",
        value: rateTypeLabel ? `${budget} ${rateTypeLabel}` : budget,
      });
    }
  } else if (postTypeId === "request_help" && metadata?.budget != null && metadata.budget !== "") {
    push({
      key: "budget",
      kind: "budget",
      value: rateTypeLabel
        ? `₪${metadata.budget} ${rateTypeLabel}`
        : `₪${metadata.budget}`,
    });
  } else if (postTypeId === "offer_service") {
    const availabilityLabel = formatOfferAvailability(
      parseOfferAvailability(metadata?.availability),
    );
    if (availabilityLabel) {
      push({
        key: "availability",
        kind: "availability",
        value: availabilityLabel,
      });
    }
    const rateRaw = metadata?.rate ?? metadata?.hourly_rate ?? metadata?.budget;
    const rateNumber =
      typeof rateRaw === "number"
        ? rateRaw
        : typeof rateRaw === "string" && rateRaw.trim()
          ? Number(rateRaw)
          : NaN;
    if (Number.isFinite(rateNumber) && rateNumber > 0) {
      push({
        key: "rate",
        kind: "rate",
        value: rateTypeLabel
          ? `₪${rateNumber} ${rateTypeLabel}`
          : `₪${rateNumber}`,
      });
    }
  }

  const generated = parseGeneratedPostCopy(row?.ai_generated_copy);
  const notes = listingUserNotes(
    caption,
    generated?.short_text,
    generated?.title,
    row?.notes,
  );
  const captionText = caption?.trim() ?? "";
  if (notes && notes !== captionText) {
    push({ key: "notes", kind: "notes", value: notes });
  }

  return rows;
}
