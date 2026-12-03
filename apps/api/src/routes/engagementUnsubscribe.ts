import { Router, type Response } from "express";
import { z } from "zod";
import { applyEngagementUnsubscribe } from "../lib/engagement/unsubscribe";
import { parseUnsubscribeToken } from "../lib/engagement/unsubscribeToken";

export const engagementUnsubscribeRouter = Router();

engagementUnsubscribeRouter.get("/", async (req, res: Response) => {
  const token = String(req.query.token || "");
  const parsed = parseUnsubscribeToken(token);
  if (!parsed) {
    res.status(400).json({ error: "Invalid or missing unsubscribe link." });
    return;
  }
  res.json({
    ok: true,
    email: parsed.email.replace(
      /^(.).+(@.*)$/,
      (_m, a: string, b: string) => `${a}***${b}`,
    ),
  });
});

engagementUnsubscribeRouter.post("/", async (req, res: Response) => {
  const body = z
    .object({
      token: z.string().min(10),
    })
    .safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Invalid unsubscribe request." });
    return;
  }
  const parsed = parseUnsubscribeToken(body.data.token);
  if (!parsed) {
    res.status(400).json({ error: "Invalid or expired unsubscribe link." });
    return;
  }

  try {
    const result = await applyEngagementUnsubscribe({
      userId: parsed.userId,
      email: parsed.email,
      source: "email_footer",
    });
    res.json({
      ok: true,
      alreadyUnsubscribed: result.alreadyUnsubscribed,
      message: result.alreadyUnsubscribed
        ? "You were already unsubscribed from automated Tebnu emails."
        : "You have been unsubscribed from automated Tebnu emails.",
    });
  } catch (err) {
    console.error("[engagement/unsubscribe] failed:", err);
    res.status(500).json({ error: "Could not complete unsubscribe." });
  }
});
