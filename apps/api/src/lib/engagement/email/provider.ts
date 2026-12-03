export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  idempotencyKey?: string;
  /** Extra RFC headers (e.g. List-Unsubscribe) — improves inbox placement. */
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
};

export type SendEmailResult =
  | { ok: true; providerMessageId: string; raw?: unknown }
  | { ok: false; error: string; retryable?: boolean; raw?: unknown };

export interface EmailProvider {
  readonly name: string;
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

export function normalizeRecipients(to: string | string[]): string[] {
  return (Array.isArray(to) ? to : [to])
    .map((v) => v.trim())
    .filter(Boolean);
}
