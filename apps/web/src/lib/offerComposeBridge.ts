type OfferComposeListener = (opts?: { category?: string | null }) => void;

let opener: OfferComposeListener | null = null;

export function registerOfferComposeOpener(fn: OfferComposeListener | null): void {
  opener = fn;
}

export function openOfferComposeModal(opts?: { category?: string | null }): boolean {
  if (!opener) return false;
  opener(opts);
  return true;
}
