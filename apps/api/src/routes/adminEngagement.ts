import { Router, type Response } from "express";
import { z } from "zod";
import { requireAdmin, type AuthenticatedRequest } from "../middleware/auth";
import { recomputeEngagementUserState } from "../lib/engagement/behaviour";
import { simulateOnboardingJourney } from "../lib/engagement/simulate";
import {
  getCommunicationSettings,
  updateCommunicationSettings,
} from "../lib/engagement/settings";
import { runEngagementWorker } from "../lib/engagement/processEngagement";
import { enrollNewProfilesFromDatabase } from "../lib/engagement/journeys";
import {
  forceSendCommunicationJob,
  previewCommunicationJob,
} from "../lib/engagement/jobs";
import { getEmailProvider } from "../lib/engagement/email/resendProvider";
import {
  appendEngagementEmailTextFooter,
  buildRecipientUnsubscribeUrl,
  wrapEngagementEmailHtml,
} from "../lib/engagement/email/emailLayout";
import {
  interpolateEmailParams,
  loadRecipientTemplateParams,
} from "../lib/engagement/email/templateParams";
import {
  textToEmailHtml,
  videoMarkdown,
} from "../lib/engagement/email/templateHtml";
import { createEmailVideoPosterFromBuffer } from "../lib/engagement/email/emailVideoPoster";
import {
  deterministicStorySlug,
  slugifyStoryLabel,
} from "../lib/engagement/email/storySlug";
import { supabaseAdmin } from "../supabase";

const EMAIL_ASSETS_BUCKET = "engagement-email-assets";
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const VIDEO_MAX_BYTES = 12 * 1024 * 1024;

async function ensureEmailAssetsBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  const exists = buckets?.some((b) => b.id === EMAIL_ASSETS_BUCKET);
  const opts = {
    public: true,
    fileSizeLimit: VIDEO_MAX_BYTES,
    allowedMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "video/mp4",
      "video/webm",
      "video/quicktime",
    ],
  };
  if (!exists) {
    await supabaseAdmin.storage.createBucket(EMAIL_ASSETS_BUCKET, opts);
    return;
  }
  await supabaseAdmin.storage.updateBucket(EMAIL_ASSETS_BUCKET, opts);
}

export const adminEngagementRouter = Router();
adminEngagementRouter.use(requireAdmin);

adminEngagementRouter.get("/overview", async (_req, res: Response) => {
  try {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    const [
      enrollments,
      activated,
      decisions,
      logs,
      settings,
      behaviour,
      jobsStatusRows,
      logStatusRows,
    ] = await Promise.all([
      supabaseAdmin
        .from("engagement_enrollments")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabaseAdmin
        .from("engagement_user_state")
        .select("user_id", { count: "exact", head: true })
        .in("activation_status", ["activated", "highly_engaged"])
        .gte("registered_at", fourteenDaysAgo),
      supabaseAdmin
        .from("engagement_decisions")
        .select("outcome")
        .gte("created_at", fourteenDaysAgo)
        .limit(5000),
      supabaseAdmin
        .from("communication_logs")
        .select("id", { count: "exact", head: true })
        .gte("created_at", fourteenDaysAgo),
      getCommunicationSettings(),
      supabaseAdmin
        .from("engagement_user_state")
        .select("activation_status, behaviour_tags")
        .gte("registered_at", fourteenDaysAgo)
        .limit(2000),
      supabaseAdmin
        .from("communication_jobs")
        .select("status")
        .gte("created_at", fourteenDaysAgo)
        .limit(5000),
      supabaseAdmin
        .from("communication_logs")
        .select("status, opened_at, clicked_at, bounced_at")
        .gte("created_at", fourteenDaysAgo)
        .limit(5000),
    ]);

    const deliveryStats = {
      sent: 0,
      delivered: 0,
      opened: 0,
      clicked: 0,
      bounced: 0,
      pending: 0,
      postponed: 0,
      skipped: 0,
      blocked: 0,
      failed: 0,
    };
    for (const row of jobsStatusRows.data ?? []) {
      const s = String((row as { status?: string }).status || "");
      if (s === "sent") deliveryStats.sent += 1;
      else if (s === "pending") deliveryStats.pending += 1;
      else if (s === "postponed") deliveryStats.postponed += 1;
      else if (s === "skipped") deliveryStats.skipped += 1;
      else if (s === "blocked") deliveryStats.blocked += 1;
      else if (s === "failed") deliveryStats.failed += 1;
    }
    for (const row of logStatusRows.data ?? []) {
      const r = row as { status?: string; opened_at?: string | null; clicked_at?: string | null; bounced_at?: string | null };
      if (r.status === "delivered" || r.opened_at || r.clicked_at) deliveryStats.delivered += 1;
      if (r.opened_at || r.status === "opened") deliveryStats.opened += 1;
      if (r.clicked_at || r.status === "clicked") deliveryStats.clicked += 1;
      if (r.bounced_at || r.status === "bounced") deliveryStats.bounced += 1;
    }

    const registered = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gte("created_at", fourteenDaysAgo);

    const behaviourDist: Record<string, number> = {
      unactivated: 0,
      exploring: 0,
      activated: 0,
      highly_engaged: 0,
    };
    for (const row of behaviour.data ?? []) {
      const key = String(row.activation_status || "unactivated");
      behaviourDist[key] = (behaviourDist[key] || 0) + 1;
    }

    const decisionCounts: Record<string, number> = {};
    for (const row of decisions.data ?? []) {
      const o = String((row as { outcome?: string }).outcome || "unknown");
      decisionCounts[o] = (decisionCounts[o] || 0) + 1;
    }

    const registeredCount = registered.count ?? 0;
    const activatedCount = activated.count ?? 0;

    res.json({
      overview: {
        usersInJourney: enrollments.count ?? 0,
        registeredLast14d: registeredCount,
        activationRate:
          registeredCount > 0
            ? Math.round((activatedCount / registeredCount) * 1000) / 10
            : 0,
        activatedLast14d: activatedCount,
        decisionCounts,
        logsCount: logs.count ?? 0,
        deliveryStats,
        emergencyPause: settings.emergency_pause,
        behaviourDistribution: behaviourDist,
      },
      settings,
    });
  } catch (err) {
    console.error("[AdminEngagement] overview failed:", err);
    res.status(500).json({ error: "Failed to load engagement overview" });
  }
});

adminEngagementRouter.get("/journeys", async (_req, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from("engagement_journeys")
    .select("*, engagement_journey_versions(id, version, status, published_at, created_at)")
    .order("created_at", { ascending: true });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ journeys: data ?? [] });
});

/** Users in onboarding with computed day stage + emails received. */
adminEngagementRouter.get("/enrollments", async (req, res: Response) => {
  try {
    try {
      await enrollNewProfilesFromDatabase();
    } catch (syncErr) {
      console.error(
        "[Engagement] enrollment sync failed:",
        syncErr instanceof Error ? syncErr.message : syncErr,
      );
    }
    const statusFilter =
      typeof req.query.status === "string" && req.query.status !== "all"
        ? req.query.status
        : null;
    const limit = Math.min(Number(req.query.limit) || 200, 500);

    let enrollQuery = supabaseAdmin
      .from("engagement_enrollments")
      .select(
        "id, user_id, status, enrolled_at, current_day, last_evaluated_at, completed_at, exit_reason, journey_id, version_id, engagement_journeys(key, name, duration_days)",
      )
      .order("enrolled_at", { ascending: false })
      .limit(limit);

    if (statusFilter) {
      enrollQuery = enrollQuery.eq("status", statusFilter);
    }

    const { data: enrollments, error } = await enrollQuery;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const rows = enrollments ?? [];
    const userIds = [...new Set(rows.map((r) => r.user_id))];

    const [profilesRes, statesRes, jobsRes, logsRes, typesRes, templatesRes] = await Promise.all([
      userIds.length
        ? supabaseAdmin
            .from("profiles")
            .select("id, full_name, role, photo_url, city, created_at")
            .in("id", userIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      userIds.length
        ? supabaseAdmin
            .from("engagement_user_state")
            .select(
              "user_id, activation_status, behaviour_tags, last_active_at, last_email_sent_at, tasks_created, matches_created",
            )
            .in("user_id", userIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      userIds.length
        ? supabaseAdmin
            .from("communication_jobs")
            .select(
              "id, user_id, communication_type_id, status, origin, sent_at, created_at, scheduled_for",
            )
            .in("user_id", userIds)
            .order("created_at", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      userIds.length
        ? supabaseAdmin
            .from("communication_logs")
            .select(
              "id, user_id, communication_type_id, status, subject, to_email, sent_at, created_at",
            )
            .in("user_id", userIds)
            .order("created_at", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      supabaseAdmin.from("communication_types").select("id, name, priority"),
      supabaseAdmin
        .from("email_templates")
        .select("communication_type_id, subject, status, updated_at")
        .order("updated_at", { ascending: false }),
    ]);

    const profileById = new Map(
      (profilesRes.data ?? []).map((p) => [String(p.id), p]),
    );
    const stateById = new Map(
      (statesRes.data ?? []).map((s) => [String(s.user_id), s]),
    );
    const templateSubjectById = new Map<string, string>();
    for (const tpl of templatesRes.data ?? []) {
      const tid = String(tpl.communication_type_id || "");
      const subj = String(tpl.subject || "").trim();
      if (!tid || !subj) continue;
      if (tpl.status === "approved" || !templateSubjectById.has(tid)) {
        templateSubjectById.set(tid, subj);
      }
    }
    const typeNameById = new Map(
      (typesRes.data ?? []).map((t) => [
        String(t.id),
        templateSubjectById.get(String(t.id)) || String(t.name),
      ]),
    );

    const jobsByUser = new Map<string, Array<Record<string, unknown>>>();
    for (const job of jobsRes.data ?? []) {
      const uid = String(job.user_id);
      const list = jobsByUser.get(uid) ?? [];
      list.push(job);
      jobsByUser.set(uid, list);
    }
    const logsByUser = new Map<string, Array<Record<string, unknown>>>();
    for (const log of logsRes.data ?? []) {
      const uid = String(log.user_id);
      const list = logsByUser.get(uid) ?? [];
      list.push(log);
      logsByUser.set(uid, list);
    }

    const CHECKPOINTS = [0, 1, 3, 5, 7, 10, 14];

    const items = rows.map((enrollment) => {
      const enrolledAtMs = Date.parse(enrollment.enrolled_at);
      const elapsedDay = Number.isNaN(enrolledAtMs)
        ? enrollment.current_day ?? 0
        : Math.max(
            0,
            Math.floor((Date.now() - enrolledAtMs) / (1000 * 60 * 60 * 24)),
          );
      const duration =
        Number(
          (enrollment.engagement_journeys as { duration_days?: number } | null)
            ?.duration_days,
        ) || 14;
      const journeyDay = Math.min(elapsedDay, duration);
      const nextCheckpoint =
        CHECKPOINTS.find((d) => d > journeyDay) ??
        (journeyDay >= duration ? null : duration);
      const currentCheckpoint =
        [...CHECKPOINTS].reverse().find((d) => d <= journeyDay) ?? 0;

      const profile = profileById.get(enrollment.user_id);
      const state = stateById.get(enrollment.user_id);
      const userJobs = jobsByUser.get(enrollment.user_id) ?? [];
      const userLogs = logsByUser.get(enrollment.user_id) ?? [];

      const emailsSent = userLogs
        .filter((l) => ["sent", "delivered", "opened", "clicked"].includes(String(l.status)))
        .map((l) => ({
          id: l.id,
          typeId: l.communication_type_id,
          typeName: typeNameById.get(String(l.communication_type_id)) || l.communication_type_id,
          subject: l.subject,
          status: l.status,
          to: l.to_email,
          at: l.sent_at || l.created_at,
        }));

      const emailsPending = userJobs
        .filter((j) => ["pending", "postponed", "claimed"].includes(String(j.status)))
        .map((j) => ({
          id: j.id,
          typeId: j.communication_type_id,
          typeName: typeNameById.get(String(j.communication_type_id)) || j.communication_type_id,
          status: j.status,
          scheduledFor: j.scheduled_for,
          origin: j.origin,
        }));

      const emailsBlockedOrSkipped = userJobs
        .filter((j) =>
          ["blocked", "skipped", "cancelled", "failed"].includes(String(j.status)),
        )
        .slice(0, 10)
        .map((j) => ({
          id: j.id,
          typeId: j.communication_type_id,
          typeName: typeNameById.get(String(j.communication_type_id)) || j.communication_type_id,
          status: j.status,
          at: j.created_at,
        }));

      return {
        enrollmentId: enrollment.id,
        userId: enrollment.user_id,
        status: enrollment.status,
        enrolledAt: enrollment.enrolled_at,
        lastEvaluatedAt: enrollment.last_evaluated_at,
        completedAt: enrollment.completed_at,
        exitReason: enrollment.exit_reason,
        journeyKey:
          (enrollment.engagement_journeys as { key?: string } | null)?.key ?? null,
        journeyName:
          (enrollment.engagement_journeys as { name?: string } | null)?.name ??
          null,
        durationDays: duration,
        journeyDay,
        currentCheckpoint,
        nextCheckpoint,
        stageLabel:
          enrollment.status === "completed"
            ? "Completed"
            : enrollment.status === "exited" || enrollment.status === "cancelled"
              ? String(enrollment.status)
              : journeyDay >= duration
                ? "Day 14 (final)"
                : `Day ${journeyDay} · checkpoint ${currentCheckpoint}`,
        profile: profile
          ? {
              fullName: profile.full_name,
              role: profile.role,
              photoUrl: profile.photo_url,
              city: profile.city,
              createdAt: profile.created_at,
            }
          : null,
        activationStatus: state?.activation_status ?? "unknown",
        behaviourTags: Array.isArray(state?.behaviour_tags)
          ? state?.behaviour_tags
          : [],
        lastActiveAt: state?.last_active_at ?? null,
        lastEmailSentAt: state?.last_email_sent_at ?? null,
        tasksCreated: state?.tasks_created ?? 0,
        matchesCreated: state?.matches_created ?? 0,
        emailsSent,
        emailsPending,
        emailsBlockedOrSkipped,
        emailsSentCount: emailsSent.length,
      };
    });

    const stageCounts: Record<string, number> = {};
    for (const item of items) {
      if (item.status !== "active") {
        stageCounts[item.status] = (stageCounts[item.status] || 0) + 1;
        continue;
      }
      const key = `day_${item.currentCheckpoint}`;
      stageCounts[key] = (stageCounts[key] || 0) + 1;
    }

    const availableTemplates = (typesRes.data ?? [])
      .filter((t) => templateSubjectById.has(String(t.id)))
      .map((t) => {
        const tid = String(t.id);
        return {
          typeId: tid,
          subject: templateSubjectById.get(tid) || String(t.name),
        };
      });

    res.json({
      enrollments: items,
      stageCounts,
      checkpoints: CHECKPOINTS,
      availableTemplates,
      total: items.length,
    });
  } catch (err) {
    console.error("[AdminEngagement] enrollments failed:", err);
    res.status(500).json({ error: "Failed to load enrollments" });
  }
});

adminEngagementRouter.get("/journeys/:id", async (req, res: Response) => {
  const { data: journey, error } = await supabaseAdmin
    .from("engagement_journeys")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();
  if (error || !journey) {
    res.status(404).json({ error: "Journey not found" });
    return;
  }
  const { data: versions } = await supabaseAdmin
    .from("engagement_journey_versions")
    .select("*")
    .eq("journey_id", journey.id)
    .order("version", { ascending: false });

  const versionIds = (versions ?? []).map((v) => v.id);
  const { data: steps } = versionIds.length
    ? await supabaseAdmin
        .from("engagement_journey_steps")
        .select("*")
        .in("version_id", versionIds)
        .order("day_offset", { ascending: true })
    : { data: [] as unknown[] };

  res.json({ journey, versions: versions ?? [], steps: steps ?? [] });
});

adminEngagementRouter.patch("/journeys/:id", async (req, res: Response) => {
  const schema = z.object({
    status: z.enum(["draft", "active", "paused", "archived"]).optional(),
    name: z.string().min(1).max(120).optional(),
    description: z.string().max(2000).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload" });
    return;
  }
  const { data, error } = await supabaseAdmin
    .from("engagement_journeys")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  // Keep latest version status in sync when activating/pausing
  if (parsed.data.status) {
    const { data: latest } = await supabaseAdmin
      .from("engagement_journey_versions")
      .select("id")
      .eq("journey_id", req.params.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest) {
      await supabaseAdmin
        .from("engagement_journey_versions")
        .update({
          status: parsed.data.status,
          published_at:
            parsed.data.status === "active" ? new Date().toISOString() : null,
        })
        .eq("id", latest.id);
    }
  }

  res.json({ journey: data });
});

adminEngagementRouter.get("/communication-types", async (_req, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from("communication_types")
    .select(
      "*, email_templates(id, locale, status, version, subject, html_body, text_body)",
    )
    .order("priority", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ types: data ?? [] });
});

adminEngagementRouter.get("/logs", async (req, res: Response) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const { data, error } = await supabaseAdmin
    .from("communication_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ logs: data ?? [] });
});

adminEngagementRouter.get("/unsubscribes", async (_req, res: Response) => {
  try {
    const [{ data: rows, error }, { data: logRows, error: logError }] =
      await Promise.all([
        supabaseAdmin
          .from("communication_suppressions")
          .select("id, user_id, email, reason, details, created_at")
          .eq("reason", "unsubscribe")
          .order("created_at", { ascending: false })
          .limit(500),
        supabaseAdmin
          .from("communication_logs")
          .select("user_id, to_email, status")
          .in("status", ["sent", "delivered", "opened", "clicked"])
          .limit(5000),
      ]);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    if (logError) {
      res.status(500).json({ error: logError.message });
      return;
    }

    const recipientIds = new Set<string>();
    for (const row of logRows ?? []) {
      if (row.user_id) recipientIds.add(String(row.user_id));
      else if (row.to_email) recipientIds.add(String(row.to_email).toLowerCase());
    }

    const unsubRows = rows ?? [];
    const userIds = [
      ...new Set(
        unsubRows
          .map((r) => r.user_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const profilesById = new Map<
      string,
      { full_name: string | null; photo_url: string | null }
    >();
    if (userIds.length) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, photo_url")
        .in("id", userIds);
      for (const p of profiles ?? []) {
        profilesById.set(p.id, {
          full_name: p.full_name ?? null,
          photo_url: p.photo_url ?? null,
        });
      }
    }

    const unsubscribedCount = unsubRows.length;
    const recipientsReached = recipientIds.size;
    const pct =
      recipientsReached > 0
        ? Math.round((unsubscribedCount / recipientsReached) * 1000) / 10
        : 0;

    res.json({
      stats: {
        unsubscribedCount,
        recipientsReached,
        unsubscribeRatePercent: pct,
      },
      unsubscribes: unsubRows.map((row) => {
        const profile = row.user_id ? profilesById.get(row.user_id) : null;
        return {
          id: row.id,
          userId: row.user_id,
          email: row.email,
          reason: row.reason,
          createdAt: row.created_at,
          fullName: profile?.full_name ?? null,
          photoUrl: profile?.photo_url ?? null,
          source:
            row.details && typeof row.details === "object"
              ? (row.details as { source?: string }).source ?? null
              : null,
        };
      }),
    });
  } catch (err) {
    console.error("[AdminEngagement] unsubscribes failed:", err);
    res.status(500).json({ error: "Failed to load unsubscribes" });
  }
});

adminEngagementRouter.get("/decisions", async (req, res: Response) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const userId = typeof req.query.userId === "string" ? req.query.userId : null;
  let q = supabaseAdmin
    .from("engagement_decisions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ decisions: data ?? [] });
});

adminEngagementRouter.get("/users/:userId", async (req, res: Response) => {
  const userId = req.params.userId;
  const state = await recomputeEngagementUserState(userId);
  const [events, decisions, jobs, logs, enrollments] = await Promise.all([
    supabaseAdmin
      .from("engagement_events")
      .select("*")
      .eq("user_id", userId)
      .order("occurred_at", { ascending: false })
      .limit(100),
    supabaseAdmin
      .from("engagement_decisions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabaseAdmin
      .from("communication_jobs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("communication_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("engagement_enrollments")
      .select("*, engagement_journeys(key, name)")
      .eq("user_id", userId)
      .order("enrolled_at", { ascending: false }),
  ]);

  res.json({
    state,
    events: events.data ?? [],
    decisions: decisions.data ?? [],
    jobs: jobs.data ?? [],
    logs: logs.data ?? [],
    enrollments: enrollments.data ?? [],
  });
});

adminEngagementRouter.post("/users/:userId/simulate", async (req, res: Response) => {
  try {
    const result = await simulateOnboardingJourney(req.params.userId);
    res.json(result);
  } catch (err) {
    console.error("[AdminEngagement] simulate failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Simulation failed",
    });
  }
});

adminEngagementRouter.get("/settings", async (_req, res: Response) => {
  res.json({ settings: await getCommunicationSettings() });
});

adminEngagementRouter.patch("/settings", async (req, res: Response) => {
  try {
    const schema = z.object({
      emergency_pause: z.boolean().optional(),
      quiet_hours_start: z.string().optional(),
      quiet_hours_end: z.string().optional(),
      max_engagement_per_48h: z.number().int().min(0).max(20).optional(),
      max_engagement_per_7d: z.number().int().min(0).max(50).optional(),
      max_onboarding_engagement: z.number().int().min(0).max(50).optional(),
      daily_send_limit: z.number().int().min(0).nullable().optional(),
      monthly_send_limit: z.number().int().min(0).nullable().optional(),
      default_from_email: z.string().min(3).max(200).optional(),
      default_reply_to: z.string().email().nullable().optional(),
      test_recipients: z.array(z.string().email()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid settings", issues: parsed.error.flatten() });
      return;
    }
    const settings = await updateCommunicationSettings(parsed.data);
    res.json({ settings });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Update failed",
    });
  }
});

adminEngagementRouter.post("/process", async (_req, res: Response) => {
  try {
    const result = await runEngagementWorker();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Process failed",
    });
  }
});

/** Preview the personalized email that would be sent for a job. */
adminEngagementRouter.get("/jobs/:jobId/preview", async (req, res: Response) => {
  try {
    const jobId = String(req.params.jobId || "");
    const typeId = typeof req.query.typeId === "string" ? req.query.typeId : undefined;
    if (!jobId) {
      res.status(400).json({ error: "Missing job id" });
      return;
    }
    const result = await previewCommunicationJob(jobId, typeId);
    if (!result.ok) {
      res.status(400).json({ error: result.error || "Preview failed", ...result });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error("[AdminEngagement] job preview failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to preview email",
    });
  }
});

/** Send a blocked / skipped / failed job now, bypassing the original skip reason. */
adminEngagementRouter.post("/jobs/:jobId/send", async (req, res: Response) => {
  try {
    const jobId = String(req.params.jobId || "");
    const typeId = typeof req.body?.typeId === "string" ? req.body.typeId : undefined;
    if (!jobId) {
      res.status(400).json({ error: "Missing job id" });
      return;
    }
    const result = await forceSendCommunicationJob(jobId, typeId);
    if (!result.ok) {
      res.status(400).json({ error: result.error || "Send failed", ...result });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error("[AdminEngagement] force send failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Send failed",
    });
  }
});

/** Re-queue recent skipped jobs so they can be evaluated and sent immediately. */
adminEngagementRouter.post("/jobs/retry-skipped", async (_req, res: Response) => {
  try {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("communication_jobs")
      .update({
        status: "pending",
        scheduled_for: nowIso,
        last_error: null,
        updated_at: nowIso,
      })
      .eq("status", "skipped")
      .gte("created_at", fourteenDaysAgo)
      .select("id");

    if (updateErr) throw updateErr;
    const retriedCount = updated?.length ?? 0;
    const processed = retriedCount > 0 ? await runEngagementWorker() : null;
    res.json({ ok: true, retried: retriedCount, processed });
  } catch (err) {
    console.error("[AdminEngagement] retry-skipped failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Retry failed",
    });
  }
});

/** Active members usable as test-email recipients. */
adminEngagementRouter.get("/test-recipients", async (req, res: Response) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 80, 200);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    let profileQuery = supabaseAdmin
      .from("profiles")
      .select("id, full_name, role, photo_url, city, last_active_at, created_at")
      .order("last_active_at", { ascending: false, nullsFirst: false })
      .limit(Math.min(limit * 2, 300));

    if (q) {
      const clauses = [`full_name.ilike.%${q}%`, `city.ilike.%${q}%`];
      if (uuidRe.test(q)) clauses.push(`id.eq.${q}`);
      profileQuery = profileQuery.or(clauses.join(","));
    }

    const { data: profiles, error } = await profileQuery;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const resolved = await Promise.all(
      (profiles ?? []).map(async (profile) => {
        const { data: authData } = await supabaseAdmin.auth.admin.getUserById(
          profile.id,
        );
        const email = authData.user?.email;
        if (!email) return null;
        if (q && q.includes("@") && !email.toLowerCase().includes(q.toLowerCase())) {
          return null;
        }
        return {
          id: profile.id as string,
          fullName: profile.full_name as string | null,
          role: profile.role as string | null,
          photoUrl: profile.photo_url as string | null,
          city: profile.city as string | null,
          lastActiveAt: profile.last_active_at as string | null,
          email,
        };
      }),
    );

    const recipients = resolved.filter(Boolean).slice(0, limit);
    res.json({ recipients });
  } catch (err) {
    console.error("[AdminEngagement] test-recipients failed:", err);
    res.status(500).json({ error: "Failed to load recipients" });
  }
});

/**
 * Send one template immediately to one or more real users
 * (bypasses journey/pause/frequency). Draft content is OK for testing.
 */
adminEngagementRouter.post("/templates/:typeId/test-send", async (req, res: Response) => {
  try {
    const typeId = req.params.typeId;
    const parsed = z
      .object({
        userId: z.string().uuid().optional(),
        userIds: z.array(z.string().uuid()).min(1).max(40).optional(),
        locale: z.string().min(2).max(16).optional().default("en"),
      })
      .safeParse(req.body);

    const userIds = [
      ...new Set(
        [
          ...(parsed.success ? parsed.data.userIds ?? [] : []),
          ...(parsed.success && parsed.data.userId ? [parsed.data.userId] : []),
        ].filter(Boolean),
      ),
    ];

    if (!parsed.success || userIds.length === 0) {
      res.status(400).json({ error: "Select at least one user (userIds)" });
      return;
    }

    const { data: typeRow } = await supabaseAdmin
      .from("communication_types")
      .select("id, name")
      .eq("id", typeId)
      .maybeSingle();
    if (!typeRow) {
      res.status(404).json({ error: "Unknown communication type" });
      return;
    }

    const locale = parsed.data.locale || "en";
    const { data: template } = await supabaseAdmin
      .from("email_templates")
      .select("*")
      .eq("communication_type_id", typeId)
      .eq("locale", locale)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!template?.subject?.trim() || !(template.html_body || template.text_body)) {
      res.status(400).json({
        error:
          "Template has no content yet. Edit and save the subject/body first, then test send.",
      });
      return;
    }

    const settings = await getCommunicationSettings();
    const provider = getEmailProvider();
    const subject = `[TEST] ${template.subject}`;
    const renderedBody =
      template.html_body ||
      (await textToEmailHtml(String(template.text_body || "")));
    const bodyHtml = `<div style="padding:12px;margin:0 0 16px;border-radius:10px;background:#FFF7ED;color:#9A3412;font-family:Inter,Arial,sans-serif;font-size:13px;">This is a <strong>test send</strong> from Tebnu Engagement Center (${typeId}).</div>${renderedBody}`;

    const results: Array<{
      userId: string;
      to?: string;
      ok: boolean;
      error?: string;
      providerMessageId?: string;
    }> = [];

    for (const userId of userIds) {
      const { data: authUser, error: authError } =
        await supabaseAdmin.auth.admin.getUserById(userId);
      if (authError || !authUser.user?.email) {
        results.push({ userId, ok: false, error: "User email not found" });
        continue;
      }

      const to = authUser.user.email;
      const unsubscribeUrl = buildRecipientUnsubscribeUrl(userId, to);
      const recipientParams = await loadRecipientTemplateParams(userId, to);
      const personalizedHtml = interpolateEmailParams(bodyHtml, recipientParams, {
        escapeHtml: true,
      });
      const personalizedSubject = interpolateEmailParams(subject, recipientParams);
      const personalizedText = template.text_body
        ? interpolateEmailParams(
            `[TEST SEND — ${typeId}]\n\n${template.text_body}`,
            recipientParams,
          )
        : undefined;
      const html = await wrapEngagementEmailHtml(personalizedHtml, {
        includeExploreCta: typeId.startsWith("WELCOME_"),
        unsubscribeUrl,
      });
      const text = appendEngagementEmailTextFooter(
        personalizedText,
        unsubscribeUrl,
      );
      const result = await provider.send({
        to,
        subject: personalizedSubject,
        html,
        text,
        from: settings.default_from_email,
        replyTo: settings.default_reply_to ?? undefined,
        idempotencyKey: `test:${typeId}:${userId}:${Date.now()}`,
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [
          { name: "type", value: typeId.slice(0, 50) },
          { name: "test", value: "true" },
        ],
      });

      if (!result.ok) {
        results.push({ userId, to, ok: false, error: result.error });
        continue;
      }

      const sentAt = new Date().toISOString();
      await supabaseAdmin.from("communication_logs").insert({
        job_id: null,
        user_id: userId,
        communication_type_id: typeId,
        channel: "email",
        provider: provider.name,
        provider_message_id: result.providerMessageId,
        to_email: to,
        subject,
        status: "sent",
        sent_at: sentAt,
        scheduled_at: sentAt,
        metadata: { test_send: true },
      });

      await supabaseAdmin.from("engagement_decisions").insert({
        user_id: userId,
        communication_type_id: typeId,
        origin: "admin_test_send",
        outcome: "SEND",
        reason_code: "admin_test_send",
        context: {
          to,
          provider_message_id: result.providerMessageId,
          template_status: template.status,
        },
      });

      results.push({
        userId,
        to,
        ok: true,
        providerMessageId: result.providerMessageId,
      });
    }

    const sent = results.filter((r) => r.ok);
    const failed = results.filter((r) => !r.ok);
    if (sent.length === 0) {
      res.status(502).json({
        error: failed[0]?.error || "Test send failed for all recipients",
        results,
      });
      return;
    }

    res.json({
      ok: true,
      subject,
      typeId,
      typeName: typeRow.name,
      sentCount: sent.length,
      failedCount: failed.length,
      to: sent.map((r) => r.to).filter(Boolean),
      results,
    });
  } catch (err) {
    console.error("[AdminEngagement] test-send failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Test send failed",
    });
  }
});

/** Upload an image for embedding in email templates (public URL). */
adminEngagementRouter.post("/template-images", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        fileName: z.string().trim().min(1).max(180),
        contentType: z.string().trim().min(3).max(80),
        dataBase64: z.string().min(32).max(18_000_000),
        alt: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid media upload" });
      return;
    }

    const contentType = parsed.data.contentType.toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.has(contentType);
    const isVideo = ALLOWED_VIDEO_TYPES.has(contentType);
    if (!isImage && !isVideo) {
      res.status(400).json({
        error:
          "Only JPEG, PNG, WebP, GIF images or MP4/WebM/MOV videos are allowed",
      });
      return;
    }

    const raw = parsed.data.dataBase64.replace(/^data:[^;]+;base64,/, "");
    let buffer: Buffer;
    try {
      buffer = Buffer.from(raw, "base64");
    } catch {
      res.status(400).json({ error: "Invalid media data" });
      return;
    }
    const maxBytes = isVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
    if (!buffer.length || buffer.length > maxBytes) {
      res.status(400).json({
        error: isVideo
          ? "Video must be under 12 MB"
          : "Image must be under 5 MB",
      });
      return;
    }

    await ensureEmailAssetsBucket();

    const ext =
      contentType === "image/png"
        ? "png"
        : contentType === "image/webp"
          ? "webp"
          : contentType === "image/gif"
            ? "gif"
            : contentType === "video/webm"
              ? "webm"
              : contentType === "video/quicktime"
                ? "mov"
                : contentType === "video/mp4"
                  ? "mp4"
                  : "jpg";
    const safeBase = parsed.data.fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 48)
      .replace(/^-|-$/g, "") || (isVideo ? "video" : "image");
    const path = `templates/${Date.now()}-${safeBase}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from(EMAIL_ASSETS_BUCKET)
      .upload(path, buffer, {
        contentType,
        upsert: false,
        cacheControl: "31536000",
      });
    if (uploadError) {
      res.status(500).json({ error: uploadError.message });
      return;
    }

    const { data: pub } = supabaseAdmin.storage
      .from(EMAIL_ASSETS_BUCKET)
      .getPublicUrl(path);
    const url = pub.publicUrl;
    const alt = parsed.data.alt?.trim() || safeBase.replace(/-/g, " ");
    let posterUrl: string | null = null;
    if (isVideo) {
      posterUrl = await createEmailVideoPosterFromBuffer(buffer, path);
    }
    res.json({
      url,
      path,
      alt,
      posterUrl,
      kind: isVideo ? "video" : "image",
      markdown: isVideo ? videoMarkdown(url, alt) : `![${alt}](${url})`,
    });
  } catch (err) {
    console.error("[AdminEngagement] template-images failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Media upload failed",
    });
  }
});

adminEngagementRouter.patch("/templates/:typeId", async (req, res: Response) => {
  try {
    const typeId = req.params.typeId;
    const schema = z.object({
      locale: z.string().min(2).max(16).optional().default("en"),
      subject: z.string().trim().min(1).max(300),
      text_body: z.string().trim().min(1).max(20000),
      html_body: z.string().trim().max(100000).optional().nullable(),
      status: z.enum(["draft", "approved", "archived"]).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid template", issues: parsed.error.flatten() });
      return;
    }

    const locale = parsed.data.locale || "en";
    const textBody = parsed.data.text_body;
    const htmlBody =
      parsed.data.html_body?.trim() || (await textToEmailHtml(textBody));

    const payload = {
      communication_type_id: typeId,
      locale,
      version: 1,
      subject: parsed.data.subject,
      text_body: textBody,
      html_body: htmlBody,
      status: parsed.data.status ?? "draft",
      updated_at: new Date().toISOString(),
    };

    const { data: existing } = await supabaseAdmin
      .from("email_templates")
      .select("id")
      .eq("communication_type_id", typeId)
      .eq("locale", locale)
      .eq("version", 1)
      .maybeSingle();

    const result = existing?.id
      ? await supabaseAdmin
          .from("email_templates")
          .update(payload)
          .eq("id", existing.id)
          .select("*")
          .maybeSingle()
      : await supabaseAdmin
          .from("email_templates")
          .insert(payload)
          .select("*")
          .maybeSingle();

    if (result.error) {
      res.status(500).json({ error: result.error.message });
      return;
    }
    res.json({ template: result.data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Template save failed",
    });
  }
});

adminEngagementRouter.post("/templates/:typeId/approve-stub", async (req, res: Response) => {
  // Dev helper: mark draft stub as approved with placeholder copy for testing only
  const typeId = req.params.typeId;
  const subject = `Tebnu: ${typeId}`;
  const html = `<p>Placeholder template for <strong>${typeId}</strong>. Replace before production.</p>`;
  const { data, error } = await supabaseAdmin
    .from("email_templates")
    .update({
      subject,
      html_body: html,
      text_body: `Placeholder template for ${typeId}`,
      status: "approved",
      updated_at: new Date().toISOString(),
    })
    .eq("communication_type_id", typeId)
    .eq("locale", "en")
    .eq("version", 1)
    .select("*")
    .maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ template: data });
});

// ── Newsletters ──────────────────────────────────────────────

adminEngagementRouter.get("/newsletters", async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("engagement_newsletters")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ newsletters: data ?? [] });
  } catch (err) {
    console.error("[AdminEngagement] newsletters list failed:", err);
    res.status(500).json({ error: "Failed to load newsletters" });
  }
});

adminEngagementRouter.post("/newsletters", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(160).optional(),
        subject: z.string().trim().max(300).optional(),
        text_body: z.string().max(50000).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid newsletter" });
      return;
    }
    const textBody = parsed.data.text_body?.trim() || "";
    const subject = parsed.data.subject?.trim() || "";
    const name =
      parsed.data.name?.trim() ||
      subject ||
      `Newsletter ${new Date().toLocaleDateString()}`;
    const userId = (req as AuthenticatedRequest).user?.id ?? null;

    const { data, error } = await supabaseAdmin
      .from("engagement_newsletters")
      .insert({
        name,
        subject,
        text_body: textBody,
        html_body: textBody ? await textToEmailHtml(textBody) : null,
        status: "draft",
        created_by: userId,
      })
      .select("*")
      .single();
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ newsletter: data });
  } catch (err) {
    console.error("[AdminEngagement] newsletter create failed:", err);
    res.status(500).json({ error: "Failed to create newsletter" });
  }
});

adminEngagementRouter.patch("/newsletters/:id", async (req, res: Response) => {
  try {
    const id = req.params.id;
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(160).optional(),
        subject: z.string().trim().max(300).optional(),
        text_body: z.string().max(50000).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid newsletter update" });
      return;
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.name != null) patch.name = parsed.data.name;
    if (parsed.data.subject != null) patch.subject = parsed.data.subject;
    if (parsed.data.text_body != null) {
      const textBody = parsed.data.text_body;
      patch.text_body = textBody;
      patch.html_body = textBody.trim()
        ? await textToEmailHtml(textBody)
        : null;
    }

    const { data, error } = await supabaseAdmin
      .from("engagement_newsletters")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    if (!data) {
      res.status(404).json({ error: "Newsletter not found" });
      return;
    }
    res.json({ newsletter: data });
  } catch (err) {
    console.error("[AdminEngagement] newsletter update failed:", err);
    res.status(500).json({ error: "Failed to update newsletter" });
  }
});

adminEngagementRouter.delete("/newsletters/:id", async (req, res: Response) => {
  try {
    const id = req.params.id;
    const { data: existing, error: loadError } = await supabaseAdmin
      .from("engagement_newsletters")
      .select("id, status")
      .eq("id", id)
      .maybeSingle();
    if (loadError) {
      res.status(500).json({ error: loadError.message });
      return;
    }
    if (!existing) {
      res.status(404).json({ error: "Newsletter not found" });
      return;
    }
    if (existing.status !== "draft") {
      res.status(400).json({ error: "Only draft newsletters can be deleted" });
      return;
    }
    const { error } = await supabaseAdmin
      .from("engagement_newsletters")
      .delete()
      .eq("id", id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("[AdminEngagement] newsletter delete failed:", err);
    res.status(500).json({ error: "Failed to delete newsletter" });
  }
});

adminEngagementRouter.get("/newsletter-recipients", async (req, res: Response) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const role =
      typeof req.query.role === "string" && req.query.role !== "all"
        ? req.query.role.trim()
        : "";
    const includeSuppressed = req.query.includeSuppressed === "1";
    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    let profileQuery = supabaseAdmin
      .from("profiles")
      .select("id, full_name, role, photo_url, city, last_active_at, created_at")
      .order("last_active_at", { ascending: false, nullsFirst: false })
      .limit(Math.min(limit * 3, 900));

    if (role) profileQuery = profileQuery.eq("role", role);
    if (q) {
      const clauses = [`full_name.ilike.%${q}%`, `city.ilike.%${q}%`];
      if (uuidRe.test(q)) clauses.push(`id.eq.${q}`);
      profileQuery = profileQuery.or(clauses.join(","));
    }

    const [{ data: profiles, error }, { data: suppressions }] = await Promise.all([
      profileQuery,
      supabaseAdmin.from("communication_suppressions").select("user_id, email"),
    ]);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const suppressedUserIds = new Set<string>();
    const suppressedEmails = new Set<string>();
    for (const row of suppressions ?? []) {
      if (row.user_id) suppressedUserIds.add(String(row.user_id));
      if (row.email) suppressedEmails.add(String(row.email).toLowerCase());
    }

    const resolved = await Promise.all(
      (profiles ?? []).map(async (profile) => {
        const { data: authData } = await supabaseAdmin.auth.admin.getUserById(
          profile.id,
        );
        const email = authData.user?.email;
        if (!email) return null;
        if (q && q.includes("@") && !email.toLowerCase().includes(q.toLowerCase())) {
          return null;
        }
        const suppressed =
          suppressedUserIds.has(String(profile.id)) ||
          suppressedEmails.has(email.toLowerCase());
        if (!includeSuppressed && suppressed) return null;
        return {
          id: profile.id as string,
          fullName: profile.full_name as string | null,
          role: profile.role as string | null,
          photoUrl: profile.photo_url as string | null,
          city: profile.city as string | null,
          lastActiveAt: profile.last_active_at as string | null,
          email,
          suppressed,
        };
      }),
    );

    const recipients = resolved.filter(Boolean).slice(0, limit);
    res.json({
      recipients,
      total: recipients.length,
      suppressedExcluded: !includeSuppressed,
    });
  } catch (err) {
    console.error("[AdminEngagement] newsletter-recipients failed:", err);
    res.status(500).json({ error: "Failed to load newsletter recipients" });
  }
});

adminEngagementRouter.post("/newsletters/preview", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        subject: z.string().optional(),
        text_body: z.string(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid preview payload" });
      return;
    }
    const rawBody = parsed.data.text_body || "";
    const bodyHtml = rawBody.trim()
      ? await textToEmailHtml(rawBody)
      : `<p style="margin:0;color:#64748b;font-family:Inter,Arial,sans-serif;">(Empty email body)</p>`;
    const html = await wrapEngagementEmailHtml(bodyHtml, {
      unsubscribeUrl: "#preview-unsubscribe",
    });
    res.json({ html });
  } catch (err) {
    console.error("[AdminEngagement] newsletter preview failed:", err);
    res.status(500).json({ error: "Failed to render newsletter preview" });
  }
});

adminEngagementRouter.post("/newsletters/:id/send", async (req, res: Response) => {
  try {
    const id = req.params.id;
    const parsed = z
      .object({
        userIds: z.array(z.string().uuid()).min(1).max(200),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Select at least one recipient (max 200)." });
      return;
    }

    const { data: newsletter, error: loadError } = await supabaseAdmin
      .from("engagement_newsletters")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (loadError) {
      res.status(500).json({ error: loadError.message });
      return;
    }
    if (!newsletter) {
      res.status(404).json({ error: "Newsletter not found" });
      return;
    }
    if (!String(newsletter.subject || "").trim() || !String(newsletter.text_body || "").trim()) {
      res.status(400).json({ error: "Subject and body are required before sending." });
      return;
    }

    // Always rebuild from text so videos/images use current Gmail-safe markup
    const bodyHtml = await textToEmailHtml(String(newsletter.text_body || ""));
    if (!bodyHtml.trim()) {
      res.status(400).json({ error: "Newsletter body could not be rendered." });
      return;
    }

    const { data: suppressions } = await supabaseAdmin
      .from("communication_suppressions")
      .select("user_id, email");
    const suppressedUserIds = new Set(
      (suppressions ?? [])
        .map((r) => r.user_id)
        .filter(Boolean)
        .map(String),
    );
    const suppressedEmails = new Set(
      (suppressions ?? [])
        .map((r) => String(r.email || "").toLowerCase())
        .filter(Boolean),
    );

    const settings = await getCommunicationSettings();
    const provider = getEmailProvider();
    const subject = String(newsletter.subject);

    let sent = 0;
    let skipped = 0;
    const failures: Array<{ userId: string; error: string }> = [];

    for (const userId of [...new Set(parsed.data.userIds)]) {
      if (suppressedUserIds.has(userId)) {
        skipped += 1;
        continue;
      }
      const { data: authUser, error: authError } =
        await supabaseAdmin.auth.admin.getUserById(userId);
      const to = authUser.user?.email;
      if (authError || !to) {
        failures.push({ userId, error: "User email not found" });
        continue;
      }
      if (suppressedEmails.has(to.toLowerCase())) {
        skipped += 1;
        continue;
      }

      try {
        const unsubscribeUrl = buildRecipientUnsubscribeUrl(userId, to);
        const recipientParams = await loadRecipientTemplateParams(userId, to);
        const personalizedHtml = interpolateEmailParams(
          bodyHtml,
          recipientParams,
          { escapeHtml: true },
        );
        const personalizedSubject = interpolateEmailParams(
          subject,
          recipientParams,
        );
        const personalizedText = interpolateEmailParams(
          String(newsletter.text_body),
          recipientParams,
        );
        const html = await wrapEngagementEmailHtml(personalizedHtml, {
          unsubscribeUrl,
        });
        const text = appendEngagementEmailTextFooter(
          personalizedText,
          unsubscribeUrl,
        );
        const result = await provider.send({
          to,
          subject: personalizedSubject,
          html,
          text,
          from: settings.default_from_email,
          replyTo: settings.default_reply_to ?? undefined,
          idempotencyKey: `newsletter:${id}:${userId}:${Date.now()}`,
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          tags: [
            { name: "type", value: "NEWSLETTER" },
            { name: "newsletter_id", value: id.slice(0, 50) },
          ],
        });

        if (!result.ok) {
          failures.push({
            userId,
            error: result.error || "Send failed",
          });
          await supabaseAdmin.from("communication_logs").insert({
            user_id: userId,
            communication_type_id: "NEWSLETTER",
            channel: "email",
            provider: provider.name,
            to_email: to,
            subject,
            status: "failed",
          });
          continue;
        }

        sent += 1;
        await supabaseAdmin.from("communication_logs").insert({
          user_id: userId,
          communication_type_id: "NEWSLETTER",
          channel: "email",
          provider: provider.name,
          provider_message_id: result.providerMessageId,
          to_email: to,
          subject,
          status: "sent",
          sent_at: new Date().toISOString(),
          scheduled_at: new Date().toISOString(),
        });
      } catch (err) {
        failures.push({
          userId,
          error: err instanceof Error ? err.message : "Send failed",
        });
      }
    }

    const now = new Date().toISOString();
    await supabaseAdmin
      .from("engagement_newsletters")
      .update({
        status: sent > 0 ? "sent" : newsletter.status,
        last_sent_at: sent > 0 ? now : newsletter.last_sent_at,
        last_sent_count: sent > 0 ? sent : newsletter.last_sent_count,
        updated_at: now,
      })
      .eq("id", id);

    const { data: updated } = await supabaseAdmin
      .from("engagement_newsletters")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    res.json({
      ok: true,
      sent,
      skipped,
      failedCount: failures.length,
      failures,
      newsletter: updated ?? newsletter,
    });
  } catch (err) {
    console.error("[AdminEngagement] newsletter send failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Newsletter send failed",
    });
  }
});

/** Hide a video from the public Stories page (does not delete the file). */
adminEngagementRouter.post("/watch/hide", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        videoUrl: z.string().url().max(2000),
        note: z.string().trim().max(200).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid video URL" });
      return;
    }
    const videoUrl = parsed.data.videoUrl.trim();
    const userId = (req as AuthenticatedRequest).user?.id ?? null;
    const { error } = await supabaseAdmin.from("engagement_watch_hidden").upsert(
      {
        video_url: videoUrl,
        hidden_by: userId,
        hidden_at: new Date().toISOString(),
        note: parsed.data.note || null,
      },
      { onConflict: "video_url" },
    );
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    // Drop curated row so it no longer leads the library
    await supabaseAdmin
      .from("engagement_watch_videos")
      .delete()
      .eq("video_url", videoUrl);
    res.json({ ok: true, videoUrl });
  } catch (err) {
    console.error("[AdminEngagement] watch hide failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Could not hide video",
    });
  }
});

/** Restore a video onto the public /watch page. */
adminEngagementRouter.delete("/watch/hide", async (req, res: Response) => {
  try {
    const videoUrl = String(
      req.body?.videoUrl || req.query.videoUrl || "",
    ).trim();
    if (!videoUrl) {
      res.status(400).json({ error: "videoUrl required" });
      return;
    }
    const { error } = await supabaseAdmin
      .from("engagement_watch_hidden")
      .delete()
      .eq("video_url", videoUrl);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ ok: true, videoUrl });
  } catch (err) {
    console.error("[AdminEngagement] watch unhide failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Could not restore video",
    });
  }
});

adminEngagementRouter.get("/watch/hidden", async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("engagement_watch_hidden")
      .select("video_url, hidden_at, note")
      .order("hidden_at", { ascending: false });
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ hidden: data ?? [] });
  } catch (err) {
    console.error("[AdminEngagement] watch hidden list failed:", err);
    res.status(500).json({ error: "Failed to load hidden videos" });
  }
});

/** Add a video to the public Tebnu Stories library. */
adminEngagementRouter.post("/watch/videos", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        label: z.string().trim().max(120).optional(),
        videoUrl: z.string().url().max(2000).optional(),
        fileName: z.string().trim().min(1).max(180).optional(),
        contentType: z.string().trim().min(3).max(80).optional(),
        dataBase64: z.string().min(32).max(18_000_000).optional(),
        slug: z.string().trim().max(80).optional(),
        description: z.string().trim().max(600).optional(),
        eyebrow: z.string().trim().max(80).optional(),
        ctaLabel: z.string().trim().max(80).optional(),
        ctaHref: z.string().trim().max(500).optional(),
        category: z.string().trim().max(60).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid watch video payload" });
      return;
    }

    const userId = (req as AuthenticatedRequest).user?.id ?? null;
    let videoUrl = parsed.data.videoUrl?.trim() || "";
    let posterUrl: string | null = null;
    let label =
      parsed.data.label?.trim() ||
      parsed.data.fileName
        ?.replace(/\.[^.]+$/, "")
        .replace(/^\d+-/, "")
        .replace(/[_-]+/g, " ")
        .trim() ||
      "Watch video";

    if (parsed.data.dataBase64 && parsed.data.contentType && parsed.data.fileName) {
      const contentType = parsed.data.contentType.toLowerCase();
      if (!ALLOWED_VIDEO_TYPES.has(contentType)) {
        res.status(400).json({ error: "Only MP4/WebM/MOV videos are allowed" });
        return;
      }
      const raw = parsed.data.dataBase64.replace(/^data:[^;]+;base64,/, "");
      let buffer: Buffer;
      try {
        buffer = Buffer.from(raw, "base64");
      } catch {
        res.status(400).json({ error: "Invalid video data" });
        return;
      }
      if (!buffer.length || buffer.length > VIDEO_MAX_BYTES) {
        res.status(400).json({ error: "Video must be under 12 MB" });
        return;
      }

      await ensureEmailAssetsBucket();
      const ext =
        contentType === "video/webm"
          ? "webm"
          : contentType === "video/quicktime"
            ? "mov"
            : "mp4";
      const safeBase =
        parsed.data.fileName
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/-+/g, "-")
          .slice(0, 48)
          .replace(/^-|-$/g, "") || "video";
      const path = `templates/${Date.now()}-${safeBase}.${ext}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from(EMAIL_ASSETS_BUCKET)
        .upload(path, buffer, {
          contentType,
          upsert: false,
          cacheControl: "31536000",
        });
      if (uploadError) {
        res.status(500).json({ error: uploadError.message });
        return;
      }
      const { data: pub } = supabaseAdmin.storage
        .from(EMAIL_ASSETS_BUCKET)
        .getPublicUrl(path);
      videoUrl = pub.publicUrl;
      posterUrl = await createEmailVideoPosterFromBuffer(buffer, path);
      if (!parsed.data.label?.trim()) {
        label = safeBase.replace(/-/g, " ");
      }
    }

    if (!videoUrl) {
      res.status(400).json({ error: "Provide a video file or videoUrl" });
      return;
    }

    if (!posterUrl && /\.(mp4|webm|mov)(\?|$)/i.test(videoUrl)) {
      posterUrl = `${videoUrl.split("?")[0].split("#")[0]}.frame.jpg`;
    }

    const slug =
      slugifyStoryLabel(parsed.data.slug || label) ||
      deterministicStorySlug(label, videoUrl);

    // If it was previously hidden, restore it when re-adding
    await supabaseAdmin
      .from("engagement_watch_hidden")
      .delete()
      .eq("video_url", videoUrl);

    const row = {
      video_url: videoUrl,
      label,
      poster_url: posterUrl,
      slug,
      description: parsed.data.description?.trim() || null,
      eyebrow: parsed.data.eyebrow?.trim() || null,
      cta_label: parsed.data.ctaLabel?.trim() || null,
      cta_href: parsed.data.ctaHref?.trim() || null,
      category: parsed.data.category?.trim() || null,
      created_by: userId,
    };

    let data: {
      id?: string;
      video_url?: string;
      label?: string;
      poster_url?: string | null;
      slug?: string | null;
      description?: string | null;
      eyebrow?: string | null;
      cta_label?: string | null;
      cta_href?: string | null;
      category?: string | null;
    } | null = null;

    const upserted = await supabaseAdmin
      .from("engagement_watch_videos")
      .upsert(row, { onConflict: "video_url" })
      .select(
        "id, video_url, label, poster_url, slug, description, eyebrow, cta_label, cta_href, category",
      )
      .maybeSingle();

    if (upserted.error) {
      // Migration 180 may not be applied yet — retry without story columns
      if (
        upserted.error.message.includes("slug") ||
        upserted.error.message.includes("cta_") ||
        upserted.error.message.includes("description") ||
        upserted.error.message.includes("eyebrow") ||
        upserted.error.message.includes("category")
      ) {
        const basic = await supabaseAdmin
          .from("engagement_watch_videos")
          .upsert(
            {
              video_url: videoUrl,
              label,
              poster_url: posterUrl,
              created_by: userId,
            },
            { onConflict: "video_url" },
          )
          .select("id, video_url, label, poster_url")
          .maybeSingle();
        if (basic.error) {
          res.status(500).json({
            error:
              basic.error.message.includes("engagement_watch_videos")
                ? "Run db/sql/179_engagement_watch_videos.sql in Supabase first"
                : basic.error.message,
          });
          return;
        }
        data = basic.data;
      } else {
        res.status(500).json({
          error:
            upserted.error.message.includes("engagement_watch_videos")
              ? "Run db/sql/179_engagement_watch_videos.sql (and 180) in Supabase first"
              : upserted.error.message,
        });
        return;
      }
    } else {
      data = upserted.data;
    }

    const finalUrl = data?.video_url || videoUrl;
    const finalLabel = data?.label || label;
    res.json({
      ok: true,
      video: {
        url: finalUrl,
        label: finalLabel,
        poster: data?.poster_url || posterUrl,
        slug: data?.slug || slug || deterministicStorySlug(finalLabel, finalUrl),
        description: data?.description ?? parsed.data.description ?? null,
        eyebrow: data?.eyebrow ?? parsed.data.eyebrow ?? null,
        ctaLabel: data?.cta_label ?? parsed.data.ctaLabel ?? null,
        ctaHref: data?.cta_href ?? parsed.data.ctaHref ?? null,
        category: data?.category ?? parsed.data.category ?? null,
        source: "upload",
        sourceName: "Stories",
      },
    });
  } catch (err) {
    console.error("[AdminEngagement] watch video add failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Could not add video",
    });
  }
});

/** Update story title / copy / CTA for a video (upserts curated row). */
adminEngagementRouter.patch("/watch/videos", async (req, res: Response) => {
  try {
    const parsed = z
      .object({
        videoUrl: z.string().url().max(2000),
        label: z.string().trim().min(1).max(120).optional(),
        slug: z.string().trim().max(80).optional(),
        description: z.string().trim().max(1200).nullable().optional(),
        eyebrow: z.string().trim().max(80).nullable().optional(),
        ctaLabel: z.string().trim().max(80).nullable().optional(),
        ctaHref: z.string().trim().max(500).nullable().optional(),
        category: z.string().trim().max(60).nullable().optional(),
        posterUrl: z.string().url().max(2000).nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid story update payload" });
      return;
    }

    const videoUrl = parsed.data.videoUrl.trim();
    const userId = (req as AuthenticatedRequest).user?.id ?? null;
    const label =
      parsed.data.label?.trim() ||
      deterministicStorySlug("story", videoUrl).replace(/-/g, " ");
    const slug =
      slugifyStoryLabel(parsed.data.slug || label) ||
      deterministicStorySlug(label, videoUrl);

    // Unhide if it was hidden
    await supabaseAdmin
      .from("engagement_watch_hidden")
      .delete()
      .eq("video_url", videoUrl);

    const row: Record<string, unknown> = {
      video_url: videoUrl,
      label,
      slug,
      created_by: userId,
    };
    if (parsed.data.description !== undefined) {
      row.description = parsed.data.description?.trim() || null;
    }
    if (parsed.data.eyebrow !== undefined) {
      row.eyebrow = parsed.data.eyebrow?.trim() || null;
    }
    if (parsed.data.ctaLabel !== undefined) {
      row.cta_label = parsed.data.ctaLabel?.trim() || null;
    }
    if (parsed.data.ctaHref !== undefined) {
      row.cta_href = parsed.data.ctaHref?.trim() || null;
    }
    if (parsed.data.category !== undefined) {
      row.category = parsed.data.category?.trim() || null;
    }
    if (parsed.data.posterUrl !== undefined) {
      row.poster_url = parsed.data.posterUrl;
    } else if (/\.(mp4|webm|mov)(\?|$)/i.test(videoUrl)) {
      row.poster_url = `${videoUrl.split("?")[0].split("#")[0]}.frame.jpg`;
    }

    const upserted = await supabaseAdmin
      .from("engagement_watch_videos")
      .upsert(row, { onConflict: "video_url" })
      .select(
        "id, video_url, label, poster_url, slug, description, eyebrow, cta_label, cta_href, category",
      )
      .maybeSingle();

    if (upserted.error) {
      if (
        upserted.error.message.includes("slug") ||
        upserted.error.message.includes("cta_") ||
        upserted.error.message.includes("description") ||
        upserted.error.message.includes("eyebrow") ||
        upserted.error.message.includes("category")
      ) {
        res.status(500).json({
          error: "Run db/sql/180_engagement_watch_stories.sql in Supabase first",
        });
        return;
      }
      res.status(500).json({ error: upserted.error.message });
      return;
    }

    const data = upserted.data;
    res.json({
      ok: true,
      video: {
        url: data?.video_url || videoUrl,
        label: data?.label || label,
        poster: data?.poster_url || null,
        slug: data?.slug || slug,
        description: data?.description ?? null,
        eyebrow: data?.eyebrow ?? null,
        ctaLabel: data?.cta_label ?? null,
        ctaHref: data?.cta_href ?? null,
        category: data?.category ?? null,
        source: "upload",
        sourceName: "Stories",
      },
    });
  } catch (err) {
    console.error("[AdminEngagement] watch video update failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Could not update story",
    });
  }
});
