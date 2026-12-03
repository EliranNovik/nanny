import {
  type EmailProvider,
  type SendEmailInput,
  type SendEmailResult,
  normalizeRecipients,
} from "./provider";

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "Tebnu <info@tebnu.com>";

export function resolveFromEmail(configured?: string | null): string {
  const raw = configured?.trim().replace(/^["']|["']$/g, "");
  if (!raw) return DEFAULT_FROM;
  const address = raw.match(/<([^>]+)>/)?.[1] ?? raw;
  if (/^[^@\s]+@tebnu\.com$/i.test(address)) return raw;
  return DEFAULT_FROM;
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";

  constructor(private readonly apiKey = process.env.RESEND_API_KEY?.trim()) {}

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    if (!this.apiKey) {
      return { ok: false, error: "RESEND_API_KEY is not configured", retryable: false };
    }

    const to = normalizeRecipients(input.to);
    if (!to.length) {
      return { ok: false, error: "Missing recipient", retryable: false };
    }

    const from = resolveFromEmail(input.from ?? process.env.CONTACT_FROM_EMAIL);
    const body: Record<string, unknown> = {
      from,
      to,
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      ...(input.headers && Object.keys(input.headers).length
        ? { headers: input.headers }
        : {}),
      ...(input.tags?.length ? { tags: input.tags } : {}),
    };

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
    if (input.idempotencyKey) {
      headers["Idempotency-Key"] = input.idempotencyKey.slice(0, 256);
    }

    let res: Response;
    try {
      res = await fetch(RESEND_API_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Resend network error",
        retryable: true,
      };
    }

    let raw: unknown = null;
    try {
      raw = await res.json();
    } catch {
      /* ignore */
    }

    if (res.ok) {
      const id =
        raw && typeof raw === "object" && "id" in raw
          ? String((raw as { id: unknown }).id)
          : "";
      return { ok: true, providerMessageId: id || `resend-${Date.now()}`, raw };
    }

    const message =
      raw && typeof raw === "object"
        ? String(
            (raw as { message?: string; error?: string }).message ||
              (raw as { error?: string }).error ||
              `Resend HTTP ${res.status}`,
          )
        : `Resend HTTP ${res.status}`;

    // Retry without reply_to if from/reply rejected
    if (input.replyTo && /from|domain|verify|reply/i.test(message)) {
      return this.send({ ...input, replyTo: undefined, from: DEFAULT_FROM });
    }

    return {
      ok: false,
      error: message,
      retryable: res.status >= 500 || res.status === 429,
      raw,
    };
  }
}

let singleton: ResendEmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (!singleton) singleton = new ResendEmailProvider();
  return singleton;
}
