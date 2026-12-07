/** User-written post body (community caption, listing notes, event details). */
export const POST_FREE_TEXT_MAX_CHARS = 4000;

/** Prefer the real caption over generated `short_text` when the latter is a truncated copy. */
export function preferredPostFreeText(
  caption?: string | null,
  generatedShortText?: string | null,
): string {
  const cap = caption?.trim() ?? "";
  const generated = generatedShortText?.trim() ?? "";
  if (!cap) return generated;
  if (!generated) return cap;
  return cap.length >= generated.length ? cap : generated;
}
