import { apiPost } from "@/lib/api";

export type HelpPhotoDescribeResult = {
  description: string;
  used: number;
  max: number;
  remaining: number | null;
};

export class HelpPhotoDescribeError extends Error {
  constructor(
    message: string,
    readonly code: "limit" | "disabled" | "invalid" | "unavailable" | "network",
  ) {
    super(message);
    this.name = "HelpPhotoDescribeError";
  }
}

function mapError(err: unknown): HelpPhotoDescribeError {
  const raw = err instanceof Error ? err.message : "";
  const lower = raw.toLowerCase();
  if (
    lower.includes("all your free") ||
    lower.includes("used all") ||
    lower.includes("429")
  ) {
    return new HelpPhotoDescribeError(
      raw || "You've used all your free photo descriptions.",
      "limit",
    );
  }
  if (lower.includes("turned off") || lower.includes("403")) {
    return new HelpPhotoDescribeError(
      raw || "Photo description is turned off right now.",
      "disabled",
    );
  }
  if (
    lower.includes("add a clear photo") ||
    lower.includes("choose a category") ||
    lower.includes("400")
  ) {
    return new HelpPhotoDescribeError(
      raw || "Add a clear photo of what you need help with, and choose a category.",
      "invalid",
    );
  }
  if (
    lower.includes("cannot connect") ||
    lower.includes("failed to fetch") ||
    lower.includes("network")
  ) {
    return new HelpPhotoDescribeError(
      "Can't reach the server. Check your connection and try again.",
      "network",
    );
  }
  return new HelpPhotoDescribeError(
    raw || "We couldn't describe that photo. Try another photo or write it yourself.",
    "unavailable",
  );
}

/**
 * Resize for vision: sharper than quality-review (which only needs to spot violations),
 * still small enough for a fast upload. Paired with OpenAI detail=low on the server.
 */
async function imageFileForHelpDescribe(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const max = 1024;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return null;
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  }
}

/** Shrink the photo and ask the AI for a short help-request description. */
export async function describeHelpFromPhoto(input: {
  category: string;
  file: File;
  language?: string;
}): Promise<HelpPhotoDescribeResult> {
  if (!input.category.trim()) {
    throw new HelpPhotoDescribeError(
      "Choose a help category first, then try again.",
      "invalid",
    );
  }
  if (!input.file.type.startsWith("image/")) {
    throw new HelpPhotoDescribeError(
      "Please choose a photo (not a video).",
      "invalid",
    );
  }

  const image = await imageFileForHelpDescribe(input.file);
  if (!image) {
    throw new HelpPhotoDescribeError(
      "We couldn't read that photo. Try a different one.",
      "invalid",
    );
  }

  try {
    return await apiPost<HelpPhotoDescribeResult>("/api/ai/describe-help", {
      category: input.category.trim(),
      image,
      language: input.language?.trim() || undefined,
    });
  } catch (err) {
    throw mapError(err);
  }
}
