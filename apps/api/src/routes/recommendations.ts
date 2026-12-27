import { Router, Request, Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/auth";
import {
  buildHelperProfileEmbeddingText,
  buildJobRequestEmbeddingText,
  buildOfferPostEmbeddingText,
  enqueueEmbeddingJob,
} from "../logic/embeddings";
import {
  getRecommendationsForOffer,
  getRecommendationsForRequest,
  logRecommendationImpressions,
  recordRecommendationAction,
} from "../logic/postRecommendations";
import { supabaseAdmin } from "../supabase";

export const recommendationsRouter = Router();

const UuidParamSchema = z.string().uuid();

/**
 * GET /api/recommendations/for-request/:jobId
 * Pure read-only endpoint: returns matching offers/helpers for a specific request.
 * Never triggers push notifications.
 */
recommendationsRouter.get(
  "/for-request/:jobId",
  async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;
    const parsedId = UuidParamSchema.safeParse(req.params.jobId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid jobId" });
      return;
    }

    const limit = Math.max(1, Math.min(Number(req.query.limit ?? 12) || 12, 30));
    const logImpression = req.query.log !== "0";

    try {
      const result = await getRecommendationsForRequest({
        jobId: parsedId.data,
        viewerId: user.id,
        limit,
      });

      const shownItems = [...result.offers, ...result.helpers];
      if (logImpression && shownItems.length > 0) {
        const logMap = await logRecommendationImpressions({
          viewerId: user.id,
          sourceType: "job_request",
          sourceId: parsedId.data,
          items: shownItems,
        });
        for (const item of shownItems) {
          item.logId = logMap.get(item.candidateId) ?? null;
        }
      }

      res.json(result);
    } catch (err) {
      console.error("[Recommendations] for-request failed:", err);
      res.status(500).json({ error: "Failed to load recommendations" });
    }
  },
);

/**
 * GET /api/recommendations/for-offer/:postId
 * Pure read-only endpoint: returns matching open requests for a specific offer post.
 * Never triggers push notifications.
 */
recommendationsRouter.get(
  "/for-offer/:postId",
  async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;
    const parsedId = UuidParamSchema.safeParse(req.params.postId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid postId" });
      return;
    }

    const limit = Math.max(1, Math.min(Number(req.query.limit ?? 12) || 12, 30));
    const logImpression = req.query.log !== "0";

    try {
      const result = await getRecommendationsForOffer({
        postId: parsedId.data,
        viewerId: user.id,
        limit,
      });

      if (logImpression && result.items.length > 0) {
        const logMap = await logRecommendationImpressions({
          viewerId: user.id,
          sourceType: "profile_post",
          sourceId: parsedId.data,
          items: result.items,
        });
        for (const item of result.items) {
          item.logId = logMap.get(item.candidateId) ?? null;
        }
      }

      res.json(result);
    } catch (err) {
      console.error("[Recommendations] for-offer failed:", err);
      res.status(500).json({ error: "Failed to load recommendations" });
    }
  },
);

const EnqueueSchema = z.object({
  entityType: z.enum(["job_request", "profile_post", "profile"]),
  entityId: z.string().uuid(),
});

/**
 * POST /api/recommendations/enqueue-embedding
 * Off-path embedding trigger for client-created/edited offers and profiles.
 */
recommendationsRouter.post(
  "/enqueue-embedding",
  async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;
    const parsed = EnqueueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    const { entityType, entityId } = parsed.data;
    try {
      if (entityType === "profile_post") {
        const { data: post } = await supabaseAdmin
          .from("profile_posts")
          .select("id, author_id, caption, custom_category, post_metadata, ai_generated_copy")
          .eq("id", entityId)
          .maybeSingle();
        if (!post || post.author_id !== user.id) {
          res.status(404).json({ error: "Post not found" });
          return;
        }
        await enqueueEmbeddingJob({
          entityType: "profile_post",
          entityId,
          sourceText: buildOfferPostEmbeddingText(post as any),
        });
      } else if (entityType === "job_request") {
        const { data: job } = await supabaseAdmin
          .from("job_requests")
          .select("id, client_id, service_type, notes, location_city, service_details, ai_generated_copy")
          .eq("id", entityId)
          .maybeSingle();
        if (!job || job.client_id !== user.id) {
          res.status(404).json({ error: "Request not found" });
          return;
        }
        await enqueueEmbeddingJob({
          entityType: "job_request",
          entityId,
          sourceText: buildJobRequestEmbeddingText(job as any),
        });
      } else if (entityType === "profile") {
        if (entityId !== user.id) {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("id, categories, bio, city, languages")
          .eq("id", entityId)
          .maybeSingle();
        if (!profile) {
          res.status(404).json({ error: "Profile not found" });
          return;
        }
        await enqueueEmbeddingJob({
          entityType: "profile",
          entityId,
          sourceText: buildHelperProfileEmbeddingText(profile as any),
        });
      }

      res.json({ ok: true });
    } catch (err) {
      console.warn("[Recommendations] enqueue-embedding failed:", err);
      res.status(500).json({ error: "Failed to enqueue embedding" });
    }
  },
);

const LogActionSchema = z.object({
  logId: z.string().uuid().optional().nullable(),
  sourceType: z.enum(["job_request", "profile_post"]).optional(),
  sourceId: z.string().uuid().optional(),
  candidateId: z.string().uuid().optional(),
  action: z.enum(["view_offer", "contact_helper", "i_can_help", "view_request"]),
});

/**
 * POST /api/recommendations/log-action
 * Records when a user taps a recommended offer/helper or taps "I can help".
 */
recommendationsRouter.post(
  "/log-action",
  async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;
    const parsed = LogActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    try {
      await recordRecommendationAction({
        viewerId: user.id,
        logId: parsed.data.logId,
        sourceType: parsed.data.sourceType,
        sourceId: parsed.data.sourceId,
        candidateId: parsed.data.candidateId,
        action: parsed.data.action,
      });
      res.json({ ok: true });
    } catch (err) {
      console.warn("[Recommendations] log-action failed:", err);
      res.json({ ok: false });
    }
  },
);
