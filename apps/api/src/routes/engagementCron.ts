import type { Request, Response } from "express";
import { runEngagementWorker } from "../lib/engagement/processEngagement";

export async function handleProcessEngagement(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const result = await runEngagementWorker();
    res.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Engagement worker failed";
    console.error("[EngagementCron]", message);
    res.status(500).json({ error: message });
  }
}
