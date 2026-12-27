import express from "express";
import cors from "cors";
import "dotenv/config";
import { corsOriginDelegate } from "./lib/corsOrigins";
import { requireUser } from "./middleware/auth";
import { jobsRouter } from "./routes/jobs";
import { devRouter } from "./routes/dev";
import { adminRouter } from "./routes/admin";
import { freelancerRouter } from "./routes/freelancer";
import { kycRouter, handleDiditWebhook } from "./routes/kyc";
import {
  handleLinkPreviewImageGet,
  linkPreviewRouter,
} from "./routes/linkPreview";
import { ogProfilePostRouter } from "./routes/ogProfilePost";
import { ogJobRequestRouter } from "./routes/ogJobRequest";
import { ogPublicProfileRouter } from "./routes/ogPublicProfile";
import { postsRouter } from "./routes/posts";
import { contactRouter } from "./routes/contact";
import { aiRouter } from "./routes/ai";
import { qualityRouter } from "./routes/qualityManager";
import { translateRouter } from "./routes/translate";
import { pushRouter } from "./routes/push";
import { handleProcessPushQueue } from "./routes/pushCron";
import { handleProcessTranslationQueue } from "./routes/translateProcessQueue";
import { handleProcessEngagement } from "./routes/engagementCron";
import { handleResendWebhook } from "./routes/engagementWebhooks";
import { engagementRouter } from "./routes/engagement";
import { engagementUnsubscribeRouter } from "./routes/engagementUnsubscribe";
import { engagementWatchRouter } from "./routes/engagementWatch";
import { adminEngagementRouter } from "./routes/adminEngagement";
import { requireCronSecret } from "./middleware/cronSecret";
import { startPushScheduler } from "./lib/push/startPushScheduler";
import { supportBotConfigured, supportBotModel } from "./lib/supportBot";
import { startSupportBot } from "./lib/supportBot/supportBotWorker";
import { startChatQualityScan } from "./lib/qualityManager/scanChats";
import { recommendationsRouter } from "./routes/recommendations";
import { startEmbeddingWorker } from "./logic/embeddings";

const app = express();

app.use(
  cors({
    origin: corsOriginDelegate,
    credentials: true,
  }),
);

/** Didit webhook must receive parsed JSON (signature V2 re-canonicalises the object). */
app.post(
  "/api/kyc/webhook",
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
  handleDiditWebhook,
);

/** Resend delivery webhooks — capture raw body for optional signature checks. */
app.post(
  "/api/engagement/webhooks/resend",
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
  handleResendWebhook,
);

// 16mb allows engagement image/video template uploads (base64).
app.use(express.json({ limit: "16mb" }));

// Health check
app.get("/health", (_, res) => res.json({ ok: true }));

// Public Open Graph HTML for shared profile posts and help requests
app.use("/api/og", ogProfilePostRouter);
app.use("/api/og", ogJobRequestRouter);
app.use("/api/og", ogPublicProfileRouter);
app.use("/api/contact", contactRouter);
app.use("/api/engagement/unsubscribe", engagementUnsubscribeRouter);
app.use("/api/engagement/watch", engagementWatchRouter);

// Translation + push + engagement queue workers — cron secret only (no user JWT)
app.post(
  "/api/translate/process-queue",
  requireCronSecret,
  handleProcessTranslationQueue,
);
app.use("/api/translate", translateRouter);
app.post("/api/push/process-queue", requireCronSecret, handleProcessPushQueue);
app.post(
  "/api/engagement/process",
  requireCronSecret,
  handleProcessEngagement,
);

// Protected routes
app.use("/api/engagement", requireUser, engagementRouter);
app.use("/api/admin/engagement", requireUser, adminEngagementRouter);
app.use("/api/push", requireUser, pushRouter);
app.use("/api/kyc", requireUser, kycRouter);
app.use("/api/jobs", requireUser, jobsRouter);
app.use("/api/posts", requireUser, postsRouter);
app.use("/api/freelancer", requireUser, freelancerRouter);
app.use("/api/dev", requireUser, devRouter);
app.use("/api/admin", requireUser, adminRouter);
app.use("/api/ai", requireUser, aiRouter);
app.use("/api/recommendations", requireUser, recommendationsRouter);
app.use("/api/quality", requireUser, qualityRouter);
app.get("/api/link-preview/image", handleLinkPreviewImageGet);
app.use("/api/link-preview", requireUser, linkPreviewRouter);

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`🚀 API running on port ${port}`);
  console.log(
    supportBotConfigured()
      ? `[SupportBot] OpenAI connected (${supportBotModel()})`
      : "[SupportBot] OPENAI_API_KEY missing — set it in backend/.env",
  );
  startPushScheduler();
  startSupportBot();
  startChatQualityScan();
  startEmbeddingWorker();
});
