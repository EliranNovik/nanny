import { Router, type Response } from "express";
import { z } from "zod";
import { requireAdmin } from "../middleware/auth";
import { recomputeEngagementUserState } from "../lib/engagement/behaviour";
import { simulateOnboardingJourney } from "../lib/engagement/simulate";
import {
  getCommunicationSettings,
  updateCommunicationSettings,
} from "../lib/engagement/settings";
import { runEngagementWorker } from "../lib/engagement/processEngagement";
import { getEmailProvider } from "../lib/engagement/email/resendProvider";
import {
  appendEngagementEmailTextFooter,
  buildRecipientUnsubscribeUrl,
  wrapEngagementEmailHtml,
} from "../lib/engagement/email/emailLayout";
import { textToEmailHtml } from "../lib/engagement/email/templateHtml";
import { supabaseAdmin } from "../supabase";

const EMAIL_ASSETS_BUCKET = "engagement-email-assets";
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

async function ensureEmailAssetsBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (buckets?.some((b) => b.id === EMAIL_ASSETS_BUCKET)) return;
  await supabaseAdmin.storage.createBucket(EMAIL_ASSETS_BUCKET, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  });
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
    ]);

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

    const [profilesRes, statesRes, jobsRes, logsRes, typesRes] = await Promise.all([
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
    ]);

    const profileById = new Map(
      (profilesRes.data ?? []).map((p) => [String(p.id), p]),
    );
    const stateById = new Map(
      (statesRes.data ?? []).map((s) => [String(s.user_id), s]),
    );
    const typeNameById = new Map(
      (typesRes.data ?? []).map((t) => [String(t.id), String(t.name)]),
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

    res.json({
      enrollments: items,
      stageCounts,
      checkpoints: CHECKPOINTS,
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
    const bodyHtml = `<div style="padding:12px;margin:0 0 16px;border-radius:10px;background:#FFF7ED;color:#9A3412;font-family:Inter,Arial,sans-serif;font-size:13px;">This is a <strong>test send</strong> from Tebnu Engagement Center (${typeId}).</div>${
      template.html_body ||
      textToEmailHtml(String(template.text_body || ""))
    }`;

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
      const html = await wrapEngagementEmailHtml(bodyHtml, {
        includeExploreCta: typeId.startsWith("WELCOME_"),
        unsubscribeUrl,
      });
      const text = appendEngagementEmailTextFooter(
        template.text_body
          ? `[TEST SEND — ${typeId}]\n\n${template.text_body}`
          : undefined,
        unsubscribeUrl,
      );
      const result = await provider.send({
        to,
        subject,
        html,
        text,
        from: settings.default_from_email,
        replyTo: settings.default_reply_to ?? undefined,
        idempotencyKey: `test:${typeId}:${userId}:${Date.now()}`,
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
        dataBase64: z.string().min(32).max(5_500_000),
        alt: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid image upload" });
      return;
    }

    const contentType = parsed.data.contentType.toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      res.status(400).json({
        error: "Only JPEG, PNG, WebP, or GIF images are allowed",
      });
      return;
    }

    const raw = parsed.data.dataBase64.replace(/^data:[^;]+;base64,/, "");
    let buffer: Buffer;
    try {
      buffer = Buffer.from(raw, "base64");
    } catch {
      res.status(400).json({ error: "Invalid image data" });
      return;
    }
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: "Image must be under 5 MB" });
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
            : "jpg";
    const safeBase = parsed.data.fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 48)
      .replace(/^-|-$/g, "") || "image";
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
    res.json({
      url,
      path,
      alt,
      markdown: `![${alt}](${url})`,
    });
  } catch (err) {
    console.error("[AdminEngagement] template-images failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Image upload failed",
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
      parsed.data.html_body?.trim() || textToEmailHtml(textBody);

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
