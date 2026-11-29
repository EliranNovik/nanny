import {
  SupportBotError,
  createSupportChatCompletion,
  type OpenAiChatMessage,
  type OpenAiContentPart,
} from "../supportBot/openaiClient";
import { helpPhotoDescribeModel } from "../supportBot/env";
import {
  countHelpPhotoDescriberUses,
  loadHelpPhotoDescriberSettings,
  recordHelpPhotoDescriberUse,
} from "./settings";

export class HelpPhotoDescriberLimitError extends Error {
  constructor(
    message: string,
    readonly code: "disabled" | "limit" | "unavailable",
    readonly used?: number,
    readonly max?: number,
  ) {
    super(message);
    this.name = "HelpPhotoDescriberLimitError";
  }
}

type CategoryGuide = {
  label: string;
  focus: string;
};

const CATEGORY_GUIDE: Record<string, CategoryGuide> = {
  cleaning: {
    label: "Cleaning",
    focus:
      "Name the rooms or surfaces that look dirty or cluttered, how large the mess is, and any special care (kitchen grease, bathroom, floors, windows, after a party).",
  },
  cooking: {
    label: "Cooking",
    focus:
      "Say what meal or food help is needed from the photo (ingredients, dishes, prep, serving size if obvious). Do not invent a full recipe.",
  },
  pickup_delivery: {
    label: "Pick up & delivery",
    focus:
      "Say what needs to be picked up or delivered (package, grocery bags, items), roughly how much or how bulky it looks, and any handling clues (fragile, heavy, many bags).",
  },
  nanny: {
    label: "Nanny / childcare",
    focus:
      "Describe the childcare help that fits the photo without naming or identifying children. Mention ages only if clearly labeled; note toys, space, or care setting when useful.",
  },
  home_maintenance: {
    label: "Home maintenance",
    focus:
      "Name the broken or unfinished thing (leak, appliance, furniture, wall, door, garden tool), what looks wrong, and what kind of fix or skill a helper would need.",
  },
  other_help: {
    label: "Other help",
    focus:
      "Say the practical task a neighbour could help with from what is visible. Stay concrete and useful.",
  },
};

function categoryGuide(category: string): CategoryGuide {
  const key = category.trim().toLowerCase();
  return (
    CATEGORY_GUIDE[key] || {
      label: category.replace(/_/g, " ").trim() || "general help",
      focus: "Say the practical help needed from what is visible in the photo.",
    }
  );
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  he: "Hebrew",
  fr: "French",
  ru: "Russian",
};

function languageName(code: string | undefined): string {
  const base = (code || "en").trim().toLowerCase().split("-")[0];
  return LANGUAGE_NAMES[base] || "English";
}

/**
 * Plain-text only — JSON mode adds latency and parse failures for a one-line job.
 * Keep the reply short so helpers can act on it immediately.
 */
function buildSystemPrompt(guide: CategoryGuide, language: string): string {
  return `You write short help-request descriptions for Tebnu, a local help app.
Someone chose the category "${guide.label}" and attached one photo of what they need help with.
Your job: write a clear description a nearby helper can act on, grounded in the photo and that category.

Category focus: ${guide.focus}

Rules:
- Write in ${language}.
- 1 to 3 short sentences. First sentence = the main task. Plain language.
- No title, bullets, hashtags, emoji, or markdown.
- Use only what the photo shows plus the category. Do not invent names, addresses, prices, times, brands, or quantities you cannot see.
- If the photo is blurry or unclear, say what you can see and the kind of ${guide.label.toLowerCase()} help that still seems needed.
- Do not mention that you are an AI or that you looked at a photo.
- Reply with the description text only — no JSON, no quotes around the whole answer.`;
}

function cleanDescription(raw: string): string {
  let text = raw.trim();
  // Models sometimes wrap plain text in JSON or quotes anyway.
  if (text.startsWith("{") && text.includes("description")) {
    try {
      const parsed = JSON.parse(text) as { description?: unknown };
      if (typeof parsed.description === "string") text = parsed.description.trim();
    } catch {
      /* keep text */
    }
  }
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }
  text = text.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, "").trim();
  return text.slice(0, 500);
}

export type DescribeHelpResult = {
  description: string;
  used: number;
  max: number;
  remaining: number | null;
};

export async function describeHelpFromImage(input: {
  userId: string;
  category: string;
  image: string;
  language?: string;
}): Promise<DescribeHelpResult> {
  // Settings + use count in parallel — both are cheap and block the model call.
  const [settings, usedBefore] = await Promise.all([
    loadHelpPhotoDescriberSettings(),
    countHelpPhotoDescriberUses(input.userId),
  ]);

  if (!settings.enabled) {
    throw new HelpPhotoDescriberLimitError(
      "Photo description is turned off right now.",
      "disabled",
    );
  }

  const max = settings.maxUsesPerUser;
  if (max > 0 && usedBefore >= max) {
    throw new HelpPhotoDescriberLimitError(
      "You've used all your free photo descriptions.",
      "limit",
      usedBefore,
      max,
    );
  }

  const guide = categoryGuide(input.category);
  const language = languageName(input.language);
  const parts: OpenAiContentPart[] = [
    {
      type: "text",
      text: `Category: ${guide.label}\nFocus: ${guide.focus}\nWrite the help-request description now.`,
    },
    // low detail is enough for a short task description and is much faster.
    { type: "image_url", image_url: { url: input.image, detail: "low" } },
  ];

  const messages: OpenAiChatMessage[] = [
    { role: "system", content: buildSystemPrompt(guide, language) },
    { role: "user", content: parts },
  ];

  let raw: string;
  try {
    raw = await createSupportChatCompletion(messages, {
      json: false,
      // Room for light reasoning + a short paragraph; keeps replies tight.
      maxCompletionTokens: 350,
      timeoutMs: 35_000,
      model: helpPhotoDescribeModel(),
    });
  } catch (err) {
    if (err instanceof SupportBotError) throw err;
    throw new SupportBotError(
      err instanceof Error ? err.message : "OpenAI request failed",
      "openai_error",
    );
  }

  const description = cleanDescription(raw);
  if (!description) {
    throw new SupportBotError("The AI returned an empty description.", "invalid_response");
  }

  await recordHelpPhotoDescriberUse(input.userId, input.category);
  const used = usedBefore + 1;
  const remaining = max > 0 ? Math.max(0, max - used) : null;

  return {
    description,
    used,
    max,
    remaining,
  };
}
