export type OfferAvailabilityWhen = "now" | "flexible";

export type OfferAvailability = {
  when: OfferAvailabilityWhen | null;
};

export const EMPTY_OFFER_AVAILABILITY: OfferAvailability = {
  when: null,
};

export function parseOfferAvailability(raw: unknown): OfferAvailability {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...EMPTY_OFFER_AVAILABILITY };
  }
  const value = raw as Record<string, unknown>;
  const whenRaw = typeof value.when === "string" ? value.when.trim() : "";
  if (whenRaw === "now") return { when: "now" };
  if (
    whenRaw === "flexible" ||
    whenRaw === "not_sure" ||
    value.flexible === true
  ) {
    return { when: "flexible" };
  }
  const days = Array.isArray(value.days) ? value.days : [];
  const windows = Array.isArray(value.windows) ? value.windows : [];
  if (days.length > 0 || windows.length > 0) return { when: "flexible" };
  return { ...EMPTY_OFFER_AVAILABILITY };
}

export function offerAvailabilityHasValue(
  value: OfferAvailability | null | undefined,
): boolean {
  return value?.when === "now" || value?.when === "flexible";
}

export function formatOfferAvailability(
  value: OfferAvailability | null | undefined,
): string | null {
  if (value?.when === "now") return "Now";
  if (value?.when === "flexible") return "I’m flexible";
  return null;
}

export function serializeOfferAvailability(
  value: OfferAvailability,
): { when: OfferAvailabilityWhen; flexible: boolean } | undefined {
  if (!offerAvailabilityHasValue(value) || !value.when) return undefined;
  return {
    when: value.when,
    flexible: value.when === "flexible",
  };
}

export type OfferRateType = "per_hour" | "per_treatment" | "fixed";

export function defaultOfferRateType(
  categoryId: string | null | undefined,
  otherType?: string | null,
): OfferRateType {
  const key = (otherType?.trim() || categoryId || "").toLowerCase();
  if (key === "beauty_personal_care") return "per_treatment";
  return "per_hour";
}

export function parseOfferRateType(raw: unknown): OfferRateType {
  if (raw === "per_treatment" || raw === "fixed" || raw === "per_hour") return raw;
  return "per_hour";
}

export function offerRatePlaceholder(categoryId: string | null | undefined): string {
  switch (categoryId) {
    case "nanny":
      return "45";
    case "cleaning":
      return "80";
    case "cooking":
      return "70";
    case "pet_help":
      return "40";
    case "pickup_delivery":
      return "50";
    case "home_maintenance":
      return "120";
    case "beauty_personal_care":
      return "80";
    default:
      return "50";
  }
}
