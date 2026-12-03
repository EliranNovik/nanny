import crypto from "crypto";

function signingSecret(): string {
  return (
    process.env.ENGAGEMENT_UNSUBSCRIBE_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "engagement-unsubscribe-dev-insecure"
  );
}

export type UnsubscribePayload = {
  userId: string;
  email: string;
};

/** Stable HMAC token for one-click unsubscribe links in emails. */
export function createUnsubscribeToken(
  userId: string,
  email: string,
): string {
  const payload = JSON.stringify({
    u: userId,
    e: email.trim().toLowerCase(),
    p: "unsub",
  });
  const b64 = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", signingSecret())
    .update(payload)
    .digest("base64url");
  return `${b64}.${sig}`;
}

export function parseUnsubscribeToken(
  token: string,
): UnsubscribePayload | null {
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const b64 = token.slice(0, i);
  const sig = token.slice(i + 1);
  let payload: string;
  try {
    payload = Buffer.from(b64, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expect = crypto
    .createHmac("sha256", signingSecret())
    .update(payload)
    .digest("base64url");
  const expectBuf = Buffer.from(expect);
  const sigBuf = Buffer.from(sig);
  if (expectBuf.length !== sigBuf.length) return null;
  try {
    if (!crypto.timingSafeEqual(expectBuf, sigBuf)) return null;
  } catch {
    return null;
  }
  try {
    const data = JSON.parse(payload) as { u?: string; e?: string; p?: string };
    if (data.p !== "unsub" || !data.u || !data.e) return null;
    return { userId: data.u, email: data.e };
  } catch {
    return null;
  }
}
