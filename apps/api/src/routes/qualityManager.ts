import { Router } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/auth";
import { supabaseAdmin } from "../supabase";
import { SupportBotError } from "../lib/supportBot/openaiClient";
import { reviewPost, takeFlagReview, type QualityReview } from "../lib/qualityManager/reviewPost";

export const qualityRouter = Router();

const imageSchema = z
  .string()
  .max(1_500_000)
  .refine(
    (value) => value.startsWith("data:image/") || value.startsWith("https://"),
    "Images must be photos",
  );

const reviewSchema = z.object({
  postType: z.string().max(40).default("post"),
  title: z.string().max(400).default(""),
  text: z.string().max(4000).default(""),
  images: z.array(imageSchema).max(3).default([]),
});

const flagSchema = z.object({
  reviewId: z.string().uuid(),
  profilePostId: z.string().uuid().optional(),
  communityPostId: z.string().uuid().optional(),
});

const reviewPublishedSchema = reviewSchema.extend({
  profilePostId: z.string().uuid().optional(),
  communityPostId: z.string().uuid().optional(),
}).refine(
  (value) => Boolean(value.profilePostId) !== Boolean(value.communityPostId),
  "Provide exactly one post id",
);

async function recordBlock(userId: string, review: QualityReview): Promise<void> {
  const { error } = await supabaseAdmin.from("quality_post_flags").insert({
    profile_post_id: null,
    community_post_id: null,
    author_id: userId,
    title: review.postTitle || null,
    excerpt:
      review.postExcerpt ||
      review.reasons.map((reason) => reason.detail).join(" ").slice(0, 280) ||
      null,
    reasons: review.reasons,
    outcome: "block",
  });
  if (error) console.error("[Quality] Blocked post was not saved:", error.message);
}

async function recordFlag(
  userId: string,
  review: QualityReview,
  post: { profilePostId?: string; communityPostId?: string },
): Promise<void> {
  const { error } = await supabaseAdmin.from("quality_post_flags").insert({
    profile_post_id: post.profilePostId ?? null,
    community_post_id: post.communityPostId ?? null,
    author_id: userId,
    title: review.postTitle || null,
    excerpt:
      review.postExcerpt ||
      review.reasons.map((reason) => reason.detail).join(" ").slice(0, 280),
    reasons: review.reasons,
    outcome: "flag",
  });
  if (error) console.error("[Quality] Flag save failed:", error.message);
}

class QualityOwnershipError extends Error {
  constructor(message = "That post is not yours") {
    super(message);
    this.name = "QualityOwnershipError";
  }
}

/** Delete a live post (and linked help request) after a post-publish block. */
async function retractPublishedPost(
  userId: string,
  post: { profilePostId?: string; communityPostId?: string },
): Promise<void> {
  if (post.profilePostId) {
    const { data: row } = await supabaseAdmin
      .from("profile_posts")
      .select("id, author_id, post_metadata")
      .eq("id", post.profilePostId)
      .maybeSingle();
    if (!row || row.author_id !== userId) {
      throw new QualityOwnershipError();
    }
    const meta = (row.post_metadata ?? {}) as Record<string, unknown>;
    const jobId = typeof meta.job_request_id === "string" ? meta.job_request_id : null;
    if (jobId) {
      await supabaseAdmin.from("job_candidate_notifications").delete().eq("job_id", jobId);
      await supabaseAdmin.from("job_confirmations").delete().eq("job_id", jobId);
      const { error: jobErr } = await supabaseAdmin
        .from("job_requests")
        .delete()
        .eq("id", jobId)
        .eq("client_id", userId);
      if (jobErr) console.error("[Quality] Linked job was not removed:", jobErr.message);
    }
    const { error } = await supabaseAdmin
      .from("profile_posts")
      .delete()
      .eq("id", post.profilePostId)
      .eq("author_id", userId);
    if (error) throw new Error(error.message);
    return;
  }

  if (post.communityPostId) {
    const { data: row } = await supabaseAdmin
      .from("community_posts")
      .select("id, author_id")
      .eq("id", post.communityPostId)
      .maybeSingle();
    if (!row || row.author_id !== userId) {
      throw new QualityOwnershipError();
    }
    const { error } = await supabaseAdmin
      .from("community_posts")
      .delete()
      .eq("id", post.communityPostId)
      .eq("author_id", userId);
    if (error) throw new Error(error.message);
  }
}

qualityRouter.post("/review", async (req, res) => {
  const userId = (req as AuthenticatedRequest).user.id;
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  try {
    const review = await reviewPost({ userId, ...parsed.data });
    if (review.decision === "block") {
      await recordBlock(userId, review);
    }
    res.json(review);
  } catch (err) {
    const message = err instanceof SupportBotError ? err.message : "Quality review failed";
    console.error("[Quality]", message);
    res.status(503).json({ error: "Quality review is unavailable" });
  }
});

/**
 * Review a post that is already live. Allow/flag keep it; block retracts it.
 * Used so create/publish can return before the OpenAI call finishes.
 */
qualityRouter.post("/review-published", async (req, res) => {
  const userId = (req as AuthenticatedRequest).user.id;
  const parsed = reviewPublishedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const { profilePostId, communityPostId, ...content } = parsed.data;
  try {
    const review = await reviewPost({ userId, ...content });
    if (review.decision === "allow") {
      res.json({ decision: "allow", note: "", retracted: false });
      return;
    }
    if (review.decision === "flag") {
      await recordFlag(userId, review, { profilePostId, communityPostId });
      res.json({ decision: "flag", note: review.note, retracted: false });
      return;
    }
    await retractPublishedPost(userId, { profilePostId, communityPostId });
    await recordBlock(userId, review);
    res.json({ decision: "block", note: review.note, retracted: true });
  } catch (err) {
    if (err instanceof QualityOwnershipError) {
      res.status(403).json({ error: err.message });
      return;
    }
    const message = err instanceof SupportBotError ? err.message : "Quality review failed";
    console.error("[Quality] review-published", message);
    res.status(503).json({ error: "Quality review is unavailable" });
  }
});

qualityRouter.post("/flag", async (req, res) => {
  const userId = (req as AuthenticatedRequest).user.id;
  const parsed = flagSchema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.profilePostId && !parsed.data.communityPostId)) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const review = takeFlagReview(userId, parsed.data.reviewId);
  if (!review) {
    res.status(400).json({ error: "This review is no longer available" });
    return;
  }

  const postId = parsed.data.profilePostId ?? parsed.data.communityPostId;
  const table = parsed.data.profilePostId ? "profile_posts" : "community_posts";
  const { data: post, error: postError } = await supabaseAdmin
    .from(table)
    .select("author_id")
    .eq("id", postId)
    .maybeSingle();
  if (postError || !post || (post as { author_id?: string }).author_id !== userId) {
    res.status(403).json({ error: "That post is not yours" });
    return;
  }

  await recordFlag(userId, review, {
    profilePostId: parsed.data.profilePostId,
    communityPostId: parsed.data.communityPostId,
  });
  res.json({ ok: true });
});
