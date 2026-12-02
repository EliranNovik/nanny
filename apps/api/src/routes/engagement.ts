import { Router, type Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/auth";
import { recordEngagementEvents } from "../lib/engagement/events";
import { enrollUserInOnboarding } from "../lib/engagement/journeys";
import { supabaseAdmin } from "../supabase";

export const engagementRouter = Router();

const eventSchema = z.object({
  name: z.string().trim().min(1).max(120),
  props: z.record(z.string(), z.unknown()).optional(),
  occurredAt: z.string().datetime().optional(),
});

const batchSchema = z.object({
  events: z.array(eventSchema).min(1).max(50),
});

engagementRouter.post("/events", async (req, res: Response) => {
  try {
    const userId = (req as AuthenticatedRequest).user.id;
    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid events payload", issues: parsed.error.flatten() });
      return;
    }

    const result = await recordEngagementEvents(
      parsed.data.events.map((e) => ({
        userId,
        name: e.name,
        props: e.props,
        source: "web",
        occurredAt: e.occurredAt,
      })),
    );

    res.json({ ok: true, ...result });
  } catch (err) {
    console.error("[Engagement] events ingest failed:", err);
    res.status(500).json({ error: "Could not record events" });
  }
});

engagementRouter.post("/heartbeat", async (req, res: Response) => {
  try {
    const userId = (req as AuthenticatedRequest).user.id;
    const now = new Date().toISOString();
    await supabaseAdmin
      .from("profiles")
      .update({ last_active_at: now })
      .eq("id", userId);
    await recordEngagementEvents([
      { userId, name: "app.heartbeat", source: "web", occurredAt: now },
    ]);
    res.json({ ok: true, last_active_at: now });
  } catch (err) {
    console.error("[Engagement] heartbeat failed:", err);
    res.status(500).json({ error: "Heartbeat failed" });
  }
});

engagementRouter.post("/enroll-onboarding", async (req, res: Response) => {
  try {
    const userId = (req as AuthenticatedRequest).user.id;
    const result = await enrollUserInOnboarding(userId);
    res.json(result);
  } catch (err) {
    console.error("[Engagement] enroll failed:", err);
    res.status(500).json({ error: "Enrollment failed" });
  }
});

engagementRouter.get("/preferences", async (req, res: Response) => {
  try {
    const userId = (req as AuthenticatedRequest).user.id;
    const { data } = await supabaseAdmin
      .from("communication_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    res.json({
      preferences: data ?? {
        user_id: userId,
        product_email_opt_in: true,
        marketing_email_opt_in: false,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Could not load preferences" });
  }
});

engagementRouter.patch("/preferences", async (req, res: Response) => {
  try {
    const userId = (req as AuthenticatedRequest).user.id;
    const schema = z.object({
      product_email_opt_in: z.boolean().optional(),
      marketing_email_opt_in: z.boolean().optional(),
      locale: z.string().max(16).nullable().optional(),
      timezone: z.string().max(64).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid preferences" });
      return;
    }
    const { data, error } = await supabaseAdmin
      .from("communication_preferences")
      .upsert(
        {
          user_id: userId,
          ...parsed.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    res.json({ preferences: data });
  } catch (err) {
    res.status(500).json({ error: "Could not update preferences" });
  }
});
