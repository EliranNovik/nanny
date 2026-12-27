export type PendingGuestPostKind = "request" | "offer";

const PENDING_GUEST_POST_RESUME_KEY = "tebnu_pending_guest_post_resume_v1";
const GUEST_OFFER_COMPOSE_DRAFT_KEY = "tebnu_guest_offer_compose_draft_v1";
const DRAFT_TTL_MS = 12 * 60 * 60 * 1000;

export type PendingGuestPostResume = {
  kind: PendingGuestPostKind;
  returnPath: string;
  savedAt: number;
};

export type GuestOfferComposeDraft = {
  savedAt: number;
  selectedPostTypeId: "offer_service";
  step?: "compose" | "review";
  caption: string;
  offerServiceCategory: string;
  offerCustomCategory: string;
  offerSubcategories: string[];
  offerSuggestionSlugs: string[];
  offerFollowUp: Record<string, string | string[]>;
  offerRate: string;
  offerRateType: "per_hour" | "per_treatment" | "fixed";
  offerAvailability?: { when: "now" | "flexible" | null } | null;
  postLocation: {
    address: string;
    lat: number | null;
    lng: number | null;
  } | null;
};

function isFresh(savedAt: unknown): savedAt is number {
  return (
    typeof savedAt === "number" &&
    Number.isFinite(savedAt) &&
    Date.now() - savedAt <= DRAFT_TTL_MS
  );
}

export function writePendingGuestPostResume(
  kind: PendingGuestPostKind,
  returnPath: string,
): void {
  try {
    const payload: PendingGuestPostResume = {
      kind,
      returnPath,
      savedAt: Date.now(),
    };
    localStorage.setItem(PENDING_GUEST_POST_RESUME_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export function readPendingGuestPostResume(): PendingGuestPostResume | null {
  try {
    const raw = localStorage.getItem(PENDING_GUEST_POST_RESUME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingGuestPostResume>;
    if (
      !parsed ||
      (parsed.kind !== "request" && parsed.kind !== "offer") ||
      typeof parsed.returnPath !== "string" ||
      !parsed.returnPath.startsWith("/") ||
      !isFresh(parsed.savedAt)
    ) {
      localStorage.removeItem(PENDING_GUEST_POST_RESUME_KEY);
      return null;
    }
    return {
      kind: parsed.kind,
      returnPath: parsed.returnPath,
      savedAt: parsed.savedAt,
    };
  } catch {
    localStorage.removeItem(PENDING_GUEST_POST_RESUME_KEY);
    return null;
  }
}

export function consumePendingGuestPostResume(): string | null {
  const pending = readPendingGuestPostResume();
  if (!pending) return null;
  try {
    localStorage.removeItem(PENDING_GUEST_POST_RESUME_KEY);
  } catch {
    // Ignore.
  }
  return pending.returnPath;
}

export function clearPendingGuestPostResume(): void {
  try {
    localStorage.removeItem(PENDING_GUEST_POST_RESUME_KEY);
  } catch {
    // Ignore.
  }
}

export function writeGuestOfferComposeDraft(
  draft: Omit<GuestOfferComposeDraft, "savedAt">,
): void {
  try {
    const payload: GuestOfferComposeDraft = {
      ...draft,
      savedAt: Date.now(),
    };
    localStorage.setItem(GUEST_OFFER_COMPOSE_DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore.
  }
}

export function readGuestOfferComposeDraft(): GuestOfferComposeDraft | null {
  try {
    const raw = localStorage.getItem(GUEST_OFFER_COMPOSE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestOfferComposeDraft>;
    if (!parsed || parsed.selectedPostTypeId !== "offer_service" || !isFresh(parsed.savedAt)) {
      localStorage.removeItem(GUEST_OFFER_COMPOSE_DRAFT_KEY);
      return null;
    }
    return parsed as GuestOfferComposeDraft;
  } catch {
    localStorage.removeItem(GUEST_OFFER_COMPOSE_DRAFT_KEY);
    return null;
  }
}

export function clearGuestOfferComposeDraft(): void {
  try {
    localStorage.removeItem(GUEST_OFFER_COMPOSE_DRAFT_KEY);
  } catch {
    // Ignore.
  }
}
