import { loadOpenAiApiKey, supportBotModel } from "./env";

const CHAT_COMPLETIONS_URL = "https://api.openai.com/v1/chat/completions";

export class SupportBotError extends Error {
  constructor(
    message: string,
    readonly code: "missing_key" | "openai_error" | "invalid_response",
  ) {
    super(message);
    this.name = "SupportBotError";
  }
}

export type OpenAiContentPart =
  | { type: "text"; text: string }
  | {
      type: "image_url";
      image_url: { url: string; detail?: "low" | "high" | "auto" };
    };

export type ChatCompletionOptions = {
  /** Default true for support/quality. Photo describe uses plain text for speed. */
  json?: boolean;
  /** Caps output (and for reasoning models, leaves room for thinking). */
  maxCompletionTokens?: number;
  timeoutMs?: number;
  /** Override the shared support model when a faster vision model is configured. */
  model?: string;
};

export type OpenAiChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | OpenAiContentPart[];
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string | null };
  }>;
  error?: { message?: string };
};

/** Plain-text completion, delivered piece by piece through onDelta as the model writes it. */
export async function streamChatCompletion(
  messages: OpenAiChatMessage[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const apiKey = loadOpenAiApiKey();
  if (!apiKey) {
    throw new SupportBotError("OPENAI_API_KEY is not set.", "missing_key");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  signal?.addEventListener("abort", () => controller.abort(), { once: true });
  try {
  const response = await fetch(CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: supportBotModel(),
      reasoning_effort: "low",
      stream: true,
      messages,
    }),
    signal: controller.signal,
  });

  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => null)) as ChatCompletionResponse | null;
    throw new SupportBotError(
      payload?.error?.message || `OpenAI request failed (${response.status})`,
      "openai_error",
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const chunk = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string | null } }>;
        };
        const text = chunk.choices?.[0]?.delta?.content;
        if (text) onDelta(text);
      } catch {
        /* keep-alive or partial line */
      }
    }
  }
  } finally {
    clearTimeout(timer);
  }
}

export async function createSupportChatCompletion(
  messages: OpenAiChatMessage[],
  options: ChatCompletionOptions = {},
): Promise<string> {
  const apiKey = loadOpenAiApiKey();
  if (!apiKey) {
    throw new SupportBotError(
      "OPENAI_API_KEY is not set. Add it to backend/.env.",
      "missing_key",
    );
  }

  const hasVision = messages.some((message) => Array.isArray(message.content));
  const json = options.json !== false;
  const body: Record<string, unknown> = {
    model: options.model?.trim() || supportBotModel(),
    // GPT-6.1 Sol always reasons, so temperature is not accepted.
    reasoning_effort: "low",
    messages,
  };
  if (json) body.response_format = { type: "json_object" };
  if (typeof options.maxCompletionTokens === "number") {
    body.max_completion_tokens = options.maxCompletionTokens;
  }

  const response = await fetch(CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(
      options.timeoutMs ?? (hasVision ? 60_000 : 45_000),
    ),
  });

  const payload = (await response.json().catch(() => null)) as
    | ChatCompletionResponse
    | null;

  if (!response.ok) {
    throw new SupportBotError(
      payload?.error?.message || `OpenAI request failed (${response.status})`,
      "openai_error",
    );
  }

  const content = payload?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new SupportBotError(
      "OpenAI returned an empty support reply.",
      "invalid_response",
    );
  }
  return content;
}
