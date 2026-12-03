import { Router, type Response } from "express";
import { listEngagementWatchLibrary } from "../lib/engagement/email/watchLinks";

export const engagementWatchRouter = Router();

/** Public Tebnu Stories library (newsletters, templates, curated uploads). */
engagementWatchRouter.get("/videos", async (_req, res: Response) => {
  try {
    const videos = await listEngagementWatchLibrary();
    res.json({ ok: true, videos, count: videos.length });
  } catch (err) {
    console.error("[engagement/watch] videos failed:", err);
    res.status(500).json({ error: "Could not load stories." });
  }
});
