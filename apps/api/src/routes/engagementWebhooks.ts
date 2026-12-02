import type { Request, Response } from "express";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "../supabase";

/**
 * Resend webhook receiver.
 * Configure RESEND_WEBHOOK_SECRET for signature verification when available.
 */
export async function handleResendWebhook(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
    if (secret) {
      const signature = String(req.headers["svix-signature"] || req.headers["resend-signature"] || "");
      const raw =
        (req as Request & { rawBody?: Buffer }).rawBody?.toString("utf8") ||
        JSON.stringify(req.body ?? {});
      // Best-effort HMAC check when a simple shared secret is configured
      if (signature && !signature.includes("v1=")) {
        const expected = createHmac("sha256", secret).update(raw).digest("hex");
        const a = Buffer.from(expected);
        const b = Buffer.from(signature);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          res.status(401).json({ error: "Invalid signature" });
          return;
        }
      }
    }

    const body = req.body as {
      type?: string;
      created_at?: string;
      data?: {
        email_id?: string;
        to?: string[];
        from?: string;
        bounce?: { message?: string };
        click?: { link?: string };
      };
    };

    const eventType = String(body.type || "unknown");
    const providerEventId =
      typeof req.headers["svix-id"] === "string"
        ? req.headers["svix-id"]
        : `${eventType}:${body.data?.email_id || ""}:${body.created_at || Date.now()}`;

    const providerMessageId = body.data?.email_id || null;

    let logId: string | null = null;
    if (providerMessageId) {
      const { data: log } = await supabaseAdmin
        .from("communication_logs")
        .select("id, user_id")
        .eq("provider_message_id", providerMessageId)
        .maybeSingle();
      logId = log?.id ?? null;

      if (log && (eventType === "email.clicked" || eventType === "email.opened")) {
        if (eventType === "email.clicked" && log.user_id) {
          await supabaseAdmin
            .from("engagement_user_state")
            .update({
              last_email_clicked_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", log.user_id);
        }
        await supabaseAdmin
          .from("communication_logs")
          .update({
            status: eventType === "email.clicked" ? "clicked" : "opened",
            metadata: body.data ?? {},
          })
          .eq("id", log.id);
      }

      if (eventType === "email.bounced" || eventType === "email.complained") {
        const email = body.data?.to?.[0];
        if (email) {
          const { data: existing } = await supabaseAdmin
            .from("communication_suppressions")
            .select("id")
            .ilike("email", email)
            .maybeSingle();
          if (!existing) {
            await supabaseAdmin.from("communication_suppressions").insert({
              email: email.toLowerCase(),
              user_id: log?.user_id ?? null,
              reason:
                eventType === "email.complained" ? "complaint" : "hard_bounce",
              details: body.data ?? {},
            });
          }
        }
        if (logId) {
          await supabaseAdmin
            .from("communication_logs")
            .update({
              status: eventType === "email.complained" ? "complained" : "bounced",
            })
            .eq("id", logId);
        }
      }
    }

    const { data: existingEvent } = await supabaseAdmin
      .from("communication_events")
      .select("id")
      .eq("provider", "resend")
      .eq("provider_event_id", providerEventId)
      .maybeSingle();
    if (!existingEvent) {
      await supabaseAdmin.from("communication_events").insert({
        log_id: logId,
        provider: "resend",
        provider_event_id: providerEventId,
        event_type: eventType,
        payload: body,
        occurred_at: body.created_at || new Date().toISOString(),
      });
    }

    res.json({ ok: true });
  } catch (err) {
    console.error("[EngagementWebhook] failed:", err);
    res.status(500).json({ error: "Webhook processing failed" });
  }
}
