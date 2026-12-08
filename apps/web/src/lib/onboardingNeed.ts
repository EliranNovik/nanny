const STORAGE_KEY = "tebnu:onboarding-need";

export type OnboardingNeed = {
  category?: string | null;
  note?: string | null;
};

export function saveOnboardingNeed(need: OnboardingNeed): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(need));
  } catch {
    /* ignore */
  }
}

export function readOnboardingNeed(): OnboardingNeed | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnboardingNeed;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearOnboardingNeed(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
