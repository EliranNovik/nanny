import { Router, Request, Response } from "express";
import { z } from "zod";
import { supabaseAdmin } from "../supabase";
import { findCandidates } from "../logic/match";
import {
  buildJobRequestEmbeddingText,
  enqueueEmbeddingJob,
} from "../logic/embeddings";
import { AuthenticatedRequest } from "../middleware/auth";
import {
  buildPostTextInputFromJob,
  generatePostText,
} from "../lib/postTextTemplates";
import { JOB_IMAGES_BUCKET } from "../lib/shareOgCommon";

export const jobsRouter = Router();

function jobImageStoragePathsFromDetails(details: unknown): string[] {
  if (!details || typeof details !== "object") return [];
  const images = (details as { images?: unknown }).images;
  if (!Array.isArray(images)) return [];
  const paths: string[] = [];
  for (const item of images) {
    if (typeof item !== "string" || !item.trim()) continue;
    const markers = [
      `/object/public/${JOB_IMAGES_BUCKET}/`,
      `/object/sign/${JOB_IMAGES_BUCKET}/`,
      `/object/authenticated/${JOB_IMAGES_BUCKET}/`,
    ];
    let path: string | null = null;
    for (const marker of markers) {
      const idx = item.indexOf(marker);
      if (idx >= 0) {
        path = item.slice(idx + marker.length).split("?")[0];
        break;
      }
    }
    if (!path && !item.includes("://")) path = item.replace(/^\/+/, "");
    if (!path) continue;
    try {
      path = decodeURIComponent(path);
    } catch {
      /* keep raw */
    }
    if (path) paths.push(path);
  }
  return paths;
}

async function removeJobImages(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabaseAdmin.storage.from(JOB_IMAGES_BUCKET).remove(paths);
  if (error) {
    console.error("[JobsAPI] Failed to remove job images after failed insert:", error);
  }
}

// ─── Allowed field lists ───────────────────────────────────────────────────────

/** Safe job fields returned to callers. Never includes internal admin flags. */
const JOB_SAFE_FIELDS = [
  "id", "client_id", "selected_freelancer_id", "status", "stage",
  "service_type", "care_type", "care_frequency", "time_duration",
  "service_details", "children_count", "children_age_group",
  "location_city", "location_lat", "location_lng", "start_at", "created_at", "locked_at",
  "confirm_starts_at", "confirm_ends_at", "confirm_window_seconds",
  "notes", "budget_min", "budget_max", "budget_rate_type", "languages_pref", "requirements",
  "when_timeframe", "custom_when_at",
  "offered_hourly_rate", "price_offer_status", "community_post_id",
  "community_post_expires_at",
].join(", ");

/** Freelancer profile fields safe to expose to another user (client). */
const FREELANCER_PROFILE_SAFE_FIELDS =
  [
    "hourly_rate_min",
    "hourly_rate_max",
    "bio",
    "available_now",
    "languages",
    "has_first_aid",
    "newborn_experience",
    "special_needs_experience",
    "live_until",
    "live_categories",
    "live_can_start_in",
    "rating_avg",
    "rating_count",
  ].join(", ");

/** Profile fields safe to include in confirmations list (categories lives on profiles, not freelancer_profiles). */
const PROFILE_CARD_FIELDS =
  "id, full_name, photo_url, city, categories, location_lat, location_lng, is_verified";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Pull caller role from profiles table. Used for role-gated actions. */
async function getCallerRole(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
  return data?.role ?? null;
}

/** Verify a job exists and belongs to the given client. Returns job or null. */
async function getJobForClient(jobId: string, clientId: string) {
  const { data } = await supabaseAdmin
    .from("job_requests")
    .select(JOB_SAFE_FIELDS)
    .eq("id", jobId)
    .eq("client_id", clientId)
    .single();
  return data ?? null;
}

/** Matches db / discover logic: empty live_categories = any category during an active window. */
function freelancerLiveCategoriesMatchJob(
  liveCategories: string[] | null | undefined,
  serviceType: string,
): boolean {
  const lc = Array.isArray(liveCategories) ? liveCategories : [];
  const st = (serviceType || "").trim();
  if (lc.length === 0) return true;
  if (!st) return true;
  return lc.includes(st);
}

type MapDebugConfirmed = Record<string, unknown>;

// ─── Schemas ──────────────────────────────────────────────────────────────────

const VALID_SERVICE_TYPES = [
  "cleaning", "cooking", "pickup_delivery", "nanny", "home_maintenance", "other_help",
] as const;

const VALID_CARE_FREQUENCIES = ["one_time", "part_time", "regularly"] as const;
const VALID_TIME_DURATIONS = [
  "1_2_hours", "3_4_hours", "5_6_hours", "full_day",
] as const;

const VALID_WHEN_TIMEFRAMES = [
  "now", "today", "tomorrow", "this_week", "not_sure", "custom",
] as const;

const VALID_BUDGET_RATE_TYPES = ["per_hour", "fixed", "volunteer"] as const;

const CreateJobSchema = z.object({
  service_type: z.enum(VALID_SERVICE_TYPES),
  care_frequency: z.enum(VALID_CARE_FREQUENCIES),
  time_duration: z.enum(VALID_TIME_DURATIONS),
  service_details: z.record(z.unknown()).optional(),

  // Old nanny-specific fields (backward compat)
  care_type: z.string().optional(),
  children_count: z.number().int().min(0).max(20).optional(),
  children_age_group: z.string().max(100).optional(),
  shift_hours: z.string().max(100).optional(),

  // Common fields
  location_city: z.string().min(1).max(200),
  location_lat: z.number().min(-90).max(90).optional().nullable(),
  location_lng: z.number().min(-180).max(180).optional().nullable(),
  // Expo "I am flexible" (not_sure) omits these; web may still send JSON null.
  start_at: z.string().min(1).max(40).optional().nullable(),
  when_timeframe: z.enum(VALID_WHEN_TIMEFRAMES).optional().nullable(),
  custom_when_at: z.string().min(1).max(40).optional().nullable(),
  languages_pref: z.array(z.string().max(50)).max(10).default([]),
  requirements: z.array(z.string().max(100)).max(20).default([]),
  budget_min: z.number().int().min(0).max(100_000).optional().nullable(),
  budget_max: z.number().int().min(0).max(100_000).optional().nullable(),
  budget_rate_type: z.enum(VALID_BUDGET_RATE_TYPES).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  confirm_window_seconds: z.number().int().min(30).max(180).default(90),
});

function finiteCoord(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function toIsoDateTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

/** Pickup point from service_details, else the client's profile pin. */
async function resolveJobCoordinates(
  clientId: string,
  serviceDetails: Record<string, unknown> | undefined,
): Promise<{ lat: number; lng: number } | null> {
  const fromLat = finiteCoord(serviceDetails?.from_lat);
  const fromLng = finiteCoord(serviceDetails?.from_lng);
  if (fromLat != null && fromLng != null) return { lat: fromLat, lng: fromLng };

  const { data } = await supabaseAdmin
    .from("profiles")
    .select("location_lat, location_lng")
    .eq("id", clientId)
    .maybeSingle();
  const lat = finiteCoord(data?.location_lat);
  const lng = finiteCoord(data?.location_lng);
  return lat != null && lng != null ? { lat, lng } : null;
}

/** Values must match DB job_requests_time_duration_check and CreateJobPage TIME_DURATIONS. */
function timeDurationFromCommunityPayload(payload: unknown): string {
  const p = payload as { quick_details?: string; duration_preset?: string } | null;
  const q = typeof p?.quick_details === "string" ? p.quick_details.trim() : "";
  if (q === "full_day") return "full_day";
  if (q === "1_2h") return "1_2_hours";
  if (q === "emergency") return "1_2_hours";
  if (q === "recurring") return "3_4_hours";
  const d = typeof p?.duration_preset === "string" ? p.duration_preset.trim() : "";
  if (d === "full_day" || d === "full day") return "full_day";
  if (d === "1_2_hours" || d === "1_2h") return "1_2_hours";
  if (d === "3_4_hours") return "3_4_hours";
  if (d === "5_6_hours") return "5_6_hours";
  return "1_2_hours";
}

function buildCommunityHireJobRow(params: {
  post: {
    id: string;
    author_id: string;
    category: string;
    title: string;
    note: string | null;
    expires_at: string;
    availability_payload: unknown;
  };
  clientId: string;
  locationCity: string;
  notes: string;
}): Record<string, unknown> {
  const { post, clientId, locationCity, notes } = params;
  const time_duration = timeDurationFromCommunityPayload(post.availability_payload);
  const isNannyCategory = post.category === "nanny";
  return {
    client_id: clientId,
    status: "locked",
    stage: "Request",
    selected_freelancer_id: post.author_id,
    locked_at: new Date().toISOString(),
    community_post_id: post.id,
    community_post_expires_at: post.expires_at,
    service_type: post.category,
    care_frequency: "one_time",
    time_duration,
    service_details: { source: "community_post" },
    care_type: "occasional",
    children_count: isNannyCategory ? 1 : 0,
    children_age_group: isNannyCategory ? "mixed" : "n/a",
    location_city: locationCity,
    languages_pref: [],
    requirements: [],
    notes,
    confirm_window_seconds: 90,
    confirm_starts_at: null,
    confirm_ends_at: null,
  };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// POST / — Create job (CLIENT only)
jobsRouter.post("/", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;

  // SECURITY: only clients may create job requests
  const role = await getCallerRole(user.id);
  if (role !== "client" && role !== "freelancer") {
    // freelancers with is_available_for_jobs can also post — keep original intent
    // but block requests from unknown/admin-only roles
    res.status(403).json({ error: "Only registered users can create job requests" });
    return;
  }

  const parsed = CreateJobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data", details: parsed.error.flatten() });
    return;
  }

  const payload = parsed.data;

  const duplicateSince = new Date(Date.now() - 90_000).toISOString();
  const { data: recentJobs } = await supabaseAdmin
    .from("job_requests")
    .select("id, confirm_ends_at, notes, location_city, service_type, service_details, budget_min")
    .eq("client_id", user.id)
    .in("status", ["ready", "notifying", "confirmations_closed"])
    .gte("created_at", duplicateSince)
    .order("created_at", { ascending: false })
    .limit(8);
  const duplicateFingerprint = (row: {
    service_type?: unknown;
    location_city?: unknown;
    notes?: unknown;
    budget_min?: unknown;
    service_details?: unknown;
  }) => {
    const details =
      row.service_details && typeof row.service_details === "object" && !Array.isArray(row.service_details)
        ? (row.service_details as Record<string, unknown>)
        : {};
    const original =
      typeof details.original_service_type === "string" ? details.original_service_type.trim() : "";
    const service = (original || String(row.service_type || "")).trim().toLowerCase();
    const slugs = Array.isArray(details.suggestion_slugs)
      ? details.suggestion_slugs.map((item) => String(item)).join(",")
      : "";
    return [
      service,
      String(row.location_city || "").trim().toLowerCase(),
      String(row.notes || "").replace(/\s+/g, " ").trim(),
      row.budget_min == null ? "" : String(row.budget_min),
      slugs,
    ].join("\n");
  };
  const duplicate = (recentJobs || []).find(
    (row) => duplicateFingerprint(row) === duplicateFingerprint(payload),
  );
  if (duplicate?.id) {
    const ends =
      typeof duplicate.confirm_ends_at === "string"
        ? duplicate.confirm_ends_at
        : new Date(Date.now() + 90_000).toISOString();
    res.json({ job_id: duplicate.id, confirm_ends_at: ends });
    return;
  }

  // INTEGRITY: budget_max must be >= budget_min if both present
  if (
    payload.budget_min != null &&
    payload.budget_max != null &&
    payload.budget_max < payload.budget_min
  ) {
    res.status(400).json({ error: "budget_max must be greater than or equal to budget_min" });
    return;
  }

  const incomingDetails =
    payload.service_details &&
    typeof payload.service_details === "object" &&
    !Array.isArray(payload.service_details)
      ? { ...(payload.service_details as Record<string, unknown>) }
      : {};
  const stampedDetails =
    payload.service_type && payload.service_type !== "other_help"
      ? {
          ...incomingDetails,
          original_service_type:
            typeof incomingDetails.original_service_type === "string"
              ? incomingDetails.original_service_type
              : payload.service_type,
        }
      : payload.service_details;

  const baseInsert = {
    client_id: user.id,
    status: "ready",
    stage: "Request" as const,
    ...payload,
    service_details: stampedDetails,
    start_at: toIsoDateTime(payload.start_at),
    custom_when_at: toIsoDateTime(payload.custom_when_at),
  };

  let { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .insert(baseInsert)
    .select(JOB_SAFE_FIELDS)
    .single();

  // Older live DBs still have job_requests_service_type_check without home_maintenance.
  if (
    jobErr &&
    /service_type_check/i.test(jobErr.message) &&
    payload.service_type !== "other_help"
  ) {
    const fallbackDetails =
      payload.service_details && typeof payload.service_details === "object"
        ? { ...payload.service_details, original_service_type: payload.service_type }
        : { original_service_type: payload.service_type };
    const retry = await supabaseAdmin
      .from("job_requests")
      .insert({
        ...baseInsert,
        service_type: "other_help",
        service_details: fallbackDetails,
      })
      .select(JOB_SAFE_FIELDS)
      .single();
    job = retry.data;
    jobErr = retry.error;
    if (!jobErr && job) {
      (job as { service_type?: string }).service_type = payload.service_type;
    }
  }

  if (jobErr) {
    void removeJobImages(jobImageStoragePathsFromDetails(payload.service_details));
    res.status(500).json({ error: jobErr.message });
    return;
  }
  const j = job as any;

  // Helper alerts (new_request pushes) are distance-based and need a pin.
  if (j.location_lat == null || j.location_lng == null) {
    try {
      const coords = await resolveJobCoordinates(user.id, payload.service_details);
      if (coords) {
        const { error: coordErr } = await supabaseAdmin
          .from("job_requests")
          .update({ location_lat: coords.lat, location_lng: coords.lng })
          .eq("id", j.id);
        if (coordErr) {
          console.error("[JobsAPI] Failed to set job coordinates:", coordErr);
        } else {
          j.location_lat = coords.lat;
          j.location_lng = coords.lng;
        }
      }
    } catch (coordErr) {
      console.error("[JobsAPI] Coordinate lookup failed:", coordErr);
    }
  }

  try {
    const generatedCopy = generatePostText(buildPostTextInputFromJob(j as Record<string, unknown>));
    await supabaseAdmin
      .from("job_requests")
      .update({ ai_generated_copy: generatedCopy })
      .eq("id", j.id);
    j.ai_generated_copy = generatedCopy;
  } catch (copyErr) {
    console.error("[JobsAPI] Post copy generation failed:", copyErr);
  }

  const starts = new Date();
  const ends = new Date(starts.getTime() + (j.confirm_window_seconds || 90) * 1000);

  await supabaseAdmin
    .from("job_requests")
    .update({
      status: "notifying",
      confirm_starts_at: starts.toISOString(),
      confirm_ends_at: ends.toISOString(),
    })
    .eq("id", j.id);

  // Return before candidate matching so create/post UX is not blocked on the query.
  res.json({ job_id: j.id, confirm_ends_at: ends.toISOString() });

  void enqueueEmbeddingJob({
    entityType: "job_request",
    entityId: j.id,
    sourceText: buildJobRequestEmbeddingText(j),
  });

  void (async () => {
    try {
      console.log("[JobsAPI] Finding candidates for job:", j.id);
      const candidates = await findCandidates(j, 30);
      console.log("[JobsAPI] Found", candidates.length, "matching candidates");
      if (candidates.length === 0) return;
      const rows = candidates.map((fid) => ({
        job_id: j.id,
        freelancer_id: fid,
        status: "pending" as const,
      }));
      const { error: notifError } = await supabaseAdmin
        .from("job_candidate_notifications")
        .insert(rows);
      if (notifError) {
        console.error("[JobsAPI] Error creating notifications:", notifError);
        return;
      }
      console.log("[JobsAPI] Created", candidates.length, "notifications");
    } catch (matchErr) {
      console.error("[JobsAPI] Background matching failed:", matchErr);
    }
  })();
});

// POST /from-community-post — CLIENT hires from a community post
jobsRouter.post("/from-community-post", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const parsed = z.object({ community_post_id: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid community_post_id" });
    return;
  }

  const { data: me, error: meErr } = await supabaseAdmin
    .from("profiles")
    .select("id, role, city")
    .eq("id", user.id)
    .single();

  if (meErr || !me) {
    res.status(500).json({ error: meErr?.message ?? "Profile not found" });
    return;
  }

  // SECURITY: only clients can hire from community posts (freelancers have their own flow)
  if (me.role !== "client") {
    res.status(403).json({ error: "Only client accounts can hire from community posts" });
    return;
  }

  const { data: post, error: postErr } = await supabaseAdmin
    .from("community_posts")
    .select("id, author_id, category, title, body, note, expires_at, status, availability_payload")
    .eq("id", parsed.data.community_post_id)
    .single();

  if (postErr || !post) {
    res.status(404).json({ error: "Post not found" });
    return;
  }

  if (post.status !== "active" || !post.expires_at || new Date(post.expires_at) <= new Date()) {
    res.status(400).json({ error: "This post is no longer available" });
    return;
  }
  if (post.author_id === user.id) {
    res.status(400).json({ error: "You cannot hire yourself" });
    return;
  }

  const { data: author, error: authorErr } = await supabaseAdmin
    .from("profiles")
    .select("id, role, city")
    .eq("id", post.author_id)
    .single();

  if (authorErr || !author) {
    res.status(500).json({ error: "Could not load post author" });
    return;
  }
  if (author.role !== "freelancer") {
    res.status(400).json({ error: "This offer is not from a helper account" });
    return;
  }

  const { data: inserted, error: insErr } = await supabaseAdmin
    .from("community_post_hire_interests")
    .insert({
      community_post_id: post.id,
      client_id: user.id,
      status: "pending",
    })
    .select("id")
    .single();

  if (insErr) {
    if (insErr.code === "23505") {
      // INTEGRITY: return existing pending interest instead of error
      const { data: existing } = await supabaseAdmin
        .from("community_post_hire_interests")
        .select("id")
        .eq("community_post_id", post.id)
        .eq("client_id", user.id)
        .eq("status", "pending")
        .maybeSingle();
      res.json({ interest_id: existing?.id ?? null, already_pending: true });
      return;
    }
    res.status(500).json({ error: insErr.message });
    return;
  }

  res.json({ interest_id: inserted.id, already_pending: false });
});

// GET /community-post/:postId/hire-interests — Post author lists interests
jobsRouter.get("/community-post/:postId/hire-interests", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const postId = req.params.postId;
  if (!z.string().uuid().safeParse(postId).success) {
    res.status(400).json({ error: "Invalid post id" });
    return;
  }

  const { data: post, error: postErr } = await supabaseAdmin
    .from("community_posts")
    .select("id, author_id")
    .eq("id", postId)
    .single();

  // SECURITY: only the post author can see hire interests
  if (postErr || !post || post.author_id !== user.id) {
    res.status(404).json({ error: "Post not found" });
    return;
  }

  const { data: rows, error } = await supabaseAdmin
    .from("community_post_hire_interests")
    .select("id, client_id, status, created_at, job_request_id")
    .eq("community_post_id", postId)
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const list = rows ?? [];
  const clientIds = [...new Set(list.map((r) => r.client_id))];
  const { data: profs } =
    clientIds.length > 0
      ? await supabaseAdmin
          .from("profiles")
          // SECURITY: only public-safe profile fields
          .select(PROFILE_CARD_FIELDS)
          .in("id", clientIds)
      : { data: [] as Record<string, unknown>[] };
  const profMap = new Map((profs || []).map((p: any) => [p.id, p]));

  const interests = list.map((r) => ({
    ...r,
    profiles: profMap.get(r.client_id) ?? null,
  }));

  res.json({ interests });
});

// POST /community-hire-interest/:interestId/confirm — Post author confirms interest
jobsRouter.post("/community-hire-interest/:interestId/confirm", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const interestId = req.params.interestId;
  if (!z.string().uuid().safeParse(interestId).success) {
    res.status(400).json({ error: "Invalid interest id" });
    return;
  }

  const { data: interest, error: intErr } = await supabaseAdmin
    .from("community_post_hire_interests")
    .select("id, community_post_id, client_id, status, job_request_id")
    .eq("id", interestId)
    .single();

  if (intErr || !interest) {
    res.status(404).json({ error: "Interest not found" });
    return;
  }

  // INTEGRITY: only pending interests can be confirmed
  if (interest.status !== "pending") {
    res.status(400).json({ error: "This interest is no longer pending" });
    return;
  }

  // INTEGRITY: prevent confirming if a job request was already created
  if (interest.job_request_id) {
    res.status(400).json({ error: "A job has already been created for this interest" });
    return;
  }

  const { data: post, error: postErr } = await supabaseAdmin
    .from("community_posts")
    .select("id, author_id, category, title, note, expires_at, status, availability_payload")
    .eq("id", interest.community_post_id)
    .single();

  // SECURITY: only the post author can confirm interests
  if (postErr || !post || post.author_id !== user.id) {
    res.status(403).json({ error: "Not allowed" });
    return;
  }

  // INTEGRITY: the post must still be active
  if (post.status !== "active" || !post.expires_at || new Date(post.expires_at) <= new Date()) {
    res.status(400).json({ error: "This post is no longer active" });
    return;
  }

  const { data: clientProf } = await supabaseAdmin
    .from("profiles")
    .select("id, city")
    .eq("id", interest.client_id)
    .single();

  const { data: authorProf } = await supabaseAdmin
    .from("profiles")
    .select("id, city")
    .eq("id", post.author_id)
    .single();

  const payload = post.availability_payload as { area_tag?: string } | null;
  const area =
    typeof payload?.area_tag === "string" && payload.area_tag.trim()
      ? payload.area_tag.trim()
      : "";
  const location_city = area || authorProf?.city || clientProf?.city || "As discussed";

  const noteLines = [
    `Confirmed from community availability post.`,
    `Post: ${post.title}`,
    post.note ? `Note: ${post.note}` : null,
  ].filter(Boolean);

  const jobRow = buildCommunityHireJobRow({
    post: {
      id: post.id,
      author_id: post.author_id,
      category: post.category,
      title: post.title,
      note: post.note,
      expires_at: post.expires_at,
      availability_payload: post.availability_payload,
    },
    clientId: interest.client_id,
    locationCity: location_city,
    notes: noteLines.join("\n"),
  });

  const { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .insert(jobRow)
    .select("id")
    .single();

  if (jobErr || !job) {
    res.status(500).json({ error: jobErr?.message ?? "Failed to create job" });
    return;
  }

  const { data: convo, error: convoErr } = await supabaseAdmin
    .from("conversations")
    .insert({
      job_id: job.id,
      client_id: interest.client_id,
      freelancer_id: post.author_id,
    })
    .select("id")
    .single();

  if (convoErr || !convo) {
    await supabaseAdmin.from("job_requests").delete().eq("id", job.id);
    res.status(500).json({ error: convoErr?.message ?? "Failed to start chat" });
    return;
  }

  const { error: upErr } = await supabaseAdmin
    .from("community_post_hire_interests")
    .update({ status: "confirmed", job_request_id: job.id })
    .eq("id", interestId)
    .eq("status", "pending"); // double-check atomicity

  if (upErr) {
    res.status(500).json({ error: upErr.message });
    return;
  }

  res.json({ job_id: job.id, conversation_id: convo.id });
});

// POST /community-hire-interest/:interestId/decline — Post author declines interest
jobsRouter.post("/community-hire-interest/:interestId/decline", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const interestId = req.params.interestId;
  if (!z.string().uuid().safeParse(interestId).success) {
    res.status(400).json({ error: "Invalid interest id" });
    return;
  }

  const { data: interest, error: intErr } = await supabaseAdmin
    .from("community_post_hire_interests")
    .select("id, community_post_id, status")
    .eq("id", interestId)
    .single();

  if (intErr || !interest) {
    res.status(404).json({ error: "Interest not found" });
    return;
  }

  // INTEGRITY: can only decline pending interests
  if (interest.status !== "pending") {
    res.status(400).json({ error: "This interest is no longer pending" });
    return;
  }

  const { data: post } = await supabaseAdmin
    .from("community_posts")
    .select("author_id")
    .eq("id", interest.community_post_id)
    .single();

  // SECURITY: only the post author can decline
  if (!post || post.author_id !== user.id) {
    res.status(403).json({ error: "Not allowed" });
    return;
  }

  const { error } = await supabaseAdmin
    .from("community_post_hire_interests")
    .update({ status: "declined" })
    .eq("id", interestId)
    .eq("status", "pending"); // atomic guard

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/notifications/:notifId/open — Freelancer opens notification
jobsRouter.post("/:jobId/notifications/:notifId/open", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId, notifId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success || !z.string().uuid().safeParse(notifId).success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  // SECURITY: .eq("job_id", jobId) & .eq("freelancer_id", user.id) prevents cross-user abuse
  const { error } = await supabaseAdmin
    .from("job_candidate_notifications")
    .update({ status: "opened", opened_at: new Date().toISOString() })
    .eq("id", notifId)
    .eq("job_id", jobId)
    .eq("freelancer_id", user.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/confirm — Freelancer confirms availability
jobsRouter.post("/:jobId/confirm", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  // SECURITY: verify this freelancer was actually invited to this job
  const { data: notification } = await supabaseAdmin
    .from("job_candidate_notifications")
    .select("id, status")
    .eq("job_id", jobId)
    .eq("freelancer_id", user.id)
    .maybeSingle();

  if (!notification) {
    res.status(403).json({ error: "You were not invited to this job" });
    return;
  }

  // INTEGRITY: check the job is still in a confirmable state
  const { data: job } = await supabaseAdmin
    .from("job_requests")
    .select("id, status, selected_freelancer_id, confirm_ends_at")
    .eq("id", jobId)
    .single();

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  if (job.status === "locked" || job.selected_freelancer_id) {
    res.status(400).json({ error: "This job has already been assigned" });
    return;
  }

  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : null;

  // INTEGRITY: check for duplicate confirmation (idempotent upsert is fine but log)
  const { error } = await supabaseAdmin
    .from("job_confirmations")
    .upsert({ job_id: jobId, freelancer_id: user.id, status: "available", note: note || undefined });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/freelancer-confirm-open — Freelancer confirms availability for an open request (no notification gate)
jobsRouter.post("/:jobId/freelancer-confirm-open", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .select("id, status, selected_freelancer_id, community_post_id")
    .eq("id", jobId)
    .single();

  if (jobErr || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  if ((job as any).community_post_id) {
    res.status(400).json({ error: "Not an open request" });
    return;
  }

  const st = String((job as any).status ?? "");
  if (!["ready", "notifying", "confirmations_closed"].includes(st)) {
    res.status(400).json({ error: "This job is not open for confirmations" });
    return;
  }

  if ((job as any).status === "locked" || (job as any).selected_freelancer_id) {
    res.status(400).json({ error: "This job has already been assigned" });
    return;
  }

  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : null;

  const { error } = await supabaseAdmin
    .from("job_confirmations")
    .upsert({ job_id: jobId, freelancer_id: user.id, status: "available", note: note || undefined });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/freelancer-decline-open — Freelancer declines an open request (persisted)
jobsRouter.post("/:jobId/freelancer-decline-open", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .select("id, status, selected_freelancer_id, community_post_id")
    .eq("id", jobId)
    .single();

  if (jobErr || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  if ((job as any).community_post_id) {
    res.status(400).json({ error: "Not an open request" });
    return;
  }

  if ((job as any).status === "locked" || (job as any).selected_freelancer_id) {
    res.status(400).json({ error: "This job has already been assigned" });
    return;
  }

  const { error } = await supabaseAdmin
    .from("job_confirmations")
    .upsert({ job_id: jobId, freelancer_id: user.id, status: "declined" });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/freelancer-decline — Freelancer declines an invitation (persisted)
jobsRouter.post("/:jobId/freelancer-decline", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const schema = z.object({ notifId: z.string().uuid() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(parsed.error);
    return;
  }
  const { notifId } = parsed.data;

  // SECURITY: verify this freelancer was actually invited via this notification
  const { data: notification, error: notifErr } = await supabaseAdmin
    .from("job_candidate_notifications")
    .select("id, status")
    .eq("id", notifId)
    .eq("job_id", jobId)
    .eq("freelancer_id", user.id)
    .maybeSingle();

  if (notifErr) {
    res.status(500).json({ error: notifErr.message });
    return;
  }
  if (!notification) {
    res.status(403).json({ error: "You were not invited to this job" });
    return;
  }

  // INTEGRITY: cannot decline once assigned
  const { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .select("id, status, selected_freelancer_id")
    .eq("id", jobId)
    .single();

  if (jobErr || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }
  if ((job as any).status === "locked" || (job as any).selected_freelancer_id) {
    res.status(400).json({ error: "This job has already been assigned" });
    return;
  }

  // Persist a declined confirmation for auditability
  const { error: confErr } = await supabaseAdmin
    .from("job_confirmations")
    .upsert({ job_id: jobId, freelancer_id: user.id, status: "declined" });

  if (confErr) {
    res.status(500).json({ error: confErr.message });
    return;
  }

  // Remove from active inbox without deleting the record
  const { error: updErr } = await supabaseAdmin
    .from("job_candidate_notifications")
    .update({ status: "withdrawn" })
    .eq("id", notifId)
    .eq("job_id", jobId)
    .eq("freelancer_id", user.id)
    .in("status", ["pending", "opened"]); // atomic guard

  if (updErr) {
    res.status(500).json({ error: updErr.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/accept-open-job — Freelancer accepts an open (expired-window) job
jobsRouter.post("/:jobId/accept-open-job", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const schema = z.object({ note: z.string().min(1).max(500) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Note is required (1-500 characters)" });
    return;
  }

  const { note } = parsed.data;

  // SECURITY: verify a notification exists for the caller
  const { data: notification } = await supabaseAdmin
    .from("job_candidate_notifications")
    .select("id")
    .eq("job_id", jobId)
    .eq("freelancer_id", user.id)
    .maybeSingle();

  if (!notification) {
    res.status(403).json({ error: "You were not invited to this job" });
    return;
  }

  const { data: job } = await supabaseAdmin
    .from("job_requests")
    .select("id, status, selected_freelancer_id, confirm_ends_at")
    .eq("id", jobId)
    .single();

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  const now = new Date();
  if (!job.confirm_ends_at || now <= new Date(job.confirm_ends_at)) {
    res.status(400).json({
      error: "Confirmation window is still open. Use /confirm endpoint instead.",
    });
    return;
  }

  // INTEGRITY: can't accept an already-assigned job
  if (job.status === "locked" || job.selected_freelancer_id) {
    res.status(400).json({ error: "Job has already been assigned" });
    return;
  }

  // INTEGRITY: can't accept completed/cancelled jobs
  if (job.status === "completed" || job.status === "cancelled") {
    res.status(400).json({ error: "This job is no longer available" });
    return;
  }

  const { error } = await supabaseAdmin
    .from("job_confirmations")
    .upsert({
      job_id: jobId,
      freelancer_id: user.id,
      status: "available",
      note,
      is_open_job_accepted: true,
    });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// GET /:jobId/confirmed — Client fetches confirmed candidates
jobsRouter.get("/:jobId/confirmed", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;
  const wantDebug =
    String((req.query as { debug?: string }).debug || "") === "1" ||
    process.env.CONFIRMED_MAP_DEBUG === "1";

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const { data: callerProfile } = await supabaseAdmin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  const job = callerProfile?.is_admin
    ? (
        await supabaseAdmin
          .from("job_requests")
          .select(JOB_SAFE_FIELDS)
          .eq("id", jobId)
          .maybeSingle()
      ).data
    : await getJobForClient(jobId, user.id);
  if (!job) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const jobRow = job as unknown as Record<string, unknown>;
  const clientId =
    typeof jobRow.client_id === "string" ? jobRow.client_id : user.id;
  const serviceType =
    typeof jobRow.service_type === "string" ? jobRow.service_type.trim() : "";

  const { data: confs, error } = await supabaseAdmin
    .from("job_confirmations")
    .select("freelancer_id, note, is_open_job_accepted")
    .eq("job_id", jobId)
    .eq("status", "available");

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const confRows = confs || [];
  const confirmationIds = new Set(confRows.map((c) => c.freelancer_id));
  const confsMap = new Map(confRows.map((c) => [c.freelancer_id, c]));

  /** Only people who tapped confirm on this job (list + full map avatars). */
  let freelancers: Record<string, unknown>[] = [];

  if (confirmationIds.size > 0) {
    const confirmationIdsArr = [...confirmationIds];
    const confirmedProfileSelect = `${PROFILE_CARD_FIELDS}, freelancer_profiles(${FREELANCER_PROFILE_SAFE_FIELDS})`;
    const { data: confProfiles, error: pErr } = await (
      supabaseAdmin as unknown as {
        from: (t: string) => {
          select: (s: string) => {
            in: (
              col: string,
              vals: string[],
            ) => Promise<{
              data: Record<string, unknown>[] | null;
              error: { message: string } | null;
            }>;
          };
        };
      }
    )
      .from("profiles")
      .select(confirmedProfileSelect)
      .in("id", confirmationIdsArr);

    if (pErr) {
      res.status(500).json({ error: pErr.message });
      return;
    }

    freelancers = (confProfiles || []).map((profile: Record<string, unknown>) => ({
      ...profile,
      confirmation_note: confsMap.get(profile.id as string)?.note ?? null,
      is_open_job_accepted:
        confsMap.get(profile.id as string)?.is_open_job_accepted ?? false,
    }));

    freelancers.sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
      const ao = a.is_open_job_accepted ? 1 : 0;
      const bo = b.is_open_job_accepted ? 1 : 0;
      return bo - ao;
    });
  }

  const nowIso = new Date().toISOString();

  const { data: liveRowsRaw, error: liveErr } = await supabaseAdmin
    .from("freelancer_profiles")
    .select("user_id, live_until, live_categories")
    .not("live_until", "is", null)
    .gt("live_until", nowIso)
    .limit(400);

  if (liveErr) {
    console.warn("[confirmed] freelancer_profiles live_until query failed:", liveErr.message);
  }

  const liveUserIdsNearCategory = new Set<string>();
  let liveSkippedCategory = 0;
  let liveExcludedClientSelf = 0;

  for (const row of liveRowsRaw || []) {
    const uid = String((row as { user_id?: string }).user_id ?? "");
    if (!uid) continue;
    if (uid === clientId) {
      liveExcludedClientSelf += 1;
      continue;
    }
    const fp = row as {
      live_categories?: string[] | null;
    };
    if (!freelancerLiveCategoriesMatchJob(fp.live_categories, serviceType)) {
      liveSkippedCategory += 1;
      continue;
    }
    liveUserIdsNearCategory.add(uid);
  }

  /** Map-only: active 24h live window, excluding responders already listed in `freelancers`. */
  const liveMapOnlyIds = [...liveUserIdsNearCategory].filter(
    (id) => !confirmationIds.has(id),
  );

  let live_map_helpers: Record<string, unknown>[] = [];

  if (liveMapOnlyIds.length > 0) {
    const { data: liveProfiles, error: lhErr } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, photo_url, location_lat, location_lng, city")
      .in("id", liveMapOnlyIds);

    if (lhErr) {
      console.warn("[confirmed] live_map_helpers profiles:", lhErr.message);
    } else {
      live_map_helpers = liveProfiles ?? [];
    }
  }

  let _map_debug: MapDebugConfirmed | undefined;
  if (wantDebug) {
    _map_debug = {
      job_id: jobId,
      confirmation_row_count: confRows.length,
      freelancer_list_count: freelancers.length,
      live_fp_rows_loaded: liveRowsRaw?.length ?? 0,
      live_user_ids_near_category: liveUserIdsNearCategory.size,
      live_map_helpers_count: live_map_helpers.length,
      live_skipped_wrong_category: liveSkippedCategory,
      live_excluded_matching_client: liveExcludedClientSelf,
      service_type: serviceType || null,
      now_iso: nowIso,
    };
    console.warn(
      "[confirmed map]",
      JSON.stringify({
        ..._map_debug,
        confirmation_freelancer_ids: [...confirmationIds],
      }),
    );
  }

  const payload: Record<string, unknown> = {
    freelancers,
    /** Map overlays only — not responders on this job unless also in job_confirmations. */
    live_map_helpers,
    confirm_ends_at: jobRow.confirm_ends_at,
    job,
  };
  if (wantDebug && _map_debug) {
    payload._map_debug = {
      ..._map_debug,
    };
  }

  res.json(payload);
});

// POST /:jobId/select — Client selects a freelancer and locks the job
jobsRouter.post("/:jobId/select", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const schema = z.object({ freelancer_id: z.string().uuid() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(parsed.error);
    return;
  }

  const { freelancer_id } = parsed.data;

  const job = await getJobForClient(jobId, user.id);
  if (!job) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  // INTEGRITY: cannot select on an already-locked or completed/cancelled job
  const status = (job as any).status;
  if ((job as any).selected_freelancer_id || status === "locked") {
    res.status(400).json({ error: "Job has already been assigned" });
    return;
  }
  if (status === "completed" || status === "cancelled") {
    res.status(400).json({ error: "Cannot modify a completed or cancelled job" });
    return;
  }

  // SECURITY: verify the selected freelancer actually confirmed this job
  const { data: confirmation } = await supabaseAdmin
    .from("job_confirmations")
    .select("id")
    .eq("job_id", jobId)
    .eq("freelancer_id", freelancer_id)
    .eq("status", "available")
    .single();

  if (!confirmation) {
    res.status(400).json({ error: "Freelancer has not confirmed availability for this job" });
    return;
  }

  // Determine stage based on price offer
  const { data: currentJob } = await supabaseAdmin
    .from("job_requests")
    .select("offered_hourly_rate, price_offer_status")
    .eq("id", jobId)
    .single();

  let newStage = "Request";
  if (currentJob?.offered_hourly_rate) {
    if (
      currentJob.price_offer_status === "accepted" ||
      currentJob.price_offer_status === "pending"
    ) {
      newStage = "Price Offer";
    }
  }

  const { error: lockErr } = await supabaseAdmin
    .from("job_requests")
    .update({
      status: "locked",
      selected_freelancer_id: freelancer_id,
      locked_at: new Date().toISOString(),
      stage: newStage,
    })
    .eq("id", jobId);

  if (lockErr) {
    res.status(500).json({ error: lockErr.message });
    return;
  }

  // Clean up all candidate notifications for this job
  const { error: deleteErr } = await supabaseAdmin
    .from("job_candidate_notifications")
    .delete()
    .eq("job_id", jobId);

  if (deleteErr) {
    console.error("[JobsAPI] Error deleting notifications:", deleteErr);
  }

  // One conversation per job (idx_conversations_job_unique). Instant match may have
  // already created this row via findOrCreateJobConversation — reuse if same helper.
  const { data: existingConvo, error: findConvoErr } = await supabaseAdmin
    .from("conversations")
    .select("id, freelancer_id")
    .eq("job_id", jobId)
    .maybeSingle();

  if (findConvoErr) {
    res.status(500).json({ error: findConvoErr.message });
    return;
  }

  if (existingConvo) {
    if (existingConvo.freelancer_id !== freelancer_id) {
      res.status(409).json({
        error:
          "This job already has a chat with another helper. Open that conversation or pick the same helper you matched with.",
      });
      return;
    }
    res.json({ conversation_id: existingConvo.id });
    return;
  }

  const { data: convo, error: convoErr } = await supabaseAdmin
    .from("conversations")
    .insert({
      job_id: jobId,
      client_id: user.id,
      freelancer_id,
    })
    .select("id")
    .single();

  if (convoErr) {
    // Race: another tab created the row between our check and insert
    if (
      convoErr.code === "23505" ||
      (typeof convoErr.message === "string" &&
        convoErr.message.includes("idx_conversations_job_unique"))
    ) {
      const { data: raced, error: raceErr } = await supabaseAdmin
        .from("conversations")
        .select("id, freelancer_id")
        .eq("job_id", jobId)
        .maybeSingle();
      if (!raceErr && raced?.freelancer_id === freelancer_id) {
        res.json({ conversation_id: raced.id });
        return;
      }
    }
    res.status(500).json({ error: convoErr.message });
    return;
  }

  res.json({ conversation_id: convo.id });
});

// POST /:jobId/decline — Client declines a freelancer's confirmation
jobsRouter.post("/:jobId/decline", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const schema = z.object({ freelancer_id: z.string().uuid() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(parsed.error);
    return;
  }

  const { freelancer_id } = parsed.data;

  const job = await getJobForClient(jobId, user.id);
  if (!job) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  // INTEGRITY: can't decline on an already-locked job
  if ((job as any).status === "locked" || (job as any).selected_freelancer_id) {
    res.status(400).json({ error: "Job has already been assigned" });
    return;
  }

  const { error } = await supabaseAdmin
    .from("job_confirmations")
    .update({ status: "declined" })
    .eq("job_id", jobId)
    .eq("freelancer_id", freelancer_id)
    .eq("status", "available"); // atomic — only decline if still available

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({ ok: true });
});

// POST /:jobId/restart — Client restarts candidate search
jobsRouter.post("/:jobId/restart", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const { data: job, error: jobErr } = await supabaseAdmin
    .from("job_requests")
    .select(JOB_SAFE_FIELDS)
    .eq("id", jobId)
    .single();

  if (jobErr || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  // SECURITY: only the job's client can restart
  if ((job as any).client_id !== user.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  // INTEGRITY: can only restart jobs that aren't closed
  const status = (job as any).status;
  if (status === "locked" || status === "active" || status === "completed" || status === "cancelled") {
    res.status(400).json({ error: "Cannot restart a job that has been assigned, completed, or cancelled" });
    return;
  }

  await supabaseAdmin.from("job_candidate_notifications").delete().eq("job_id", jobId);
  await supabaseAdmin.from("job_confirmations").delete().eq("job_id", jobId);

  console.log("[JobsAPI] Restarting search for job:", (job as any).id);
  const candidates = await findCandidates(job as any, 30);
  console.log("[JobsAPI] Found", candidates.length, "matching candidates");

  if (candidates.length > 0) {
    const rows = candidates.map((fid) => ({
      job_id: (job as any).id,
      freelancer_id: fid,
      status: "pending" as const,
    }));
    const { error: notifError } = await supabaseAdmin
      .from("job_candidate_notifications")
      .insert(rows);

    if (notifError) {
      console.error("[JobsAPI] Error creating notifications:", notifError);
      res.status(500).json({ error: `Failed to create notifications: ${notifError.message}` });
      return;
    }
    console.log("[JobsAPI] Created", candidates.length, "new notifications");
  } else {
    console.log("[JobsAPI] No matching candidates found");
  }

  const starts = new Date();
  const ends = new Date(starts.getTime() + ((job as any).confirm_window_seconds || 90) * 1000);

  const { error: updateErr } = await supabaseAdmin
    .from("job_requests")
    .update({
      status: "notifying",
      stage: "Request",
      confirm_starts_at: starts.toISOString(),
      confirm_ends_at: ends.toISOString(),
      selected_freelancer_id: null,
      locked_at: null,
    })
    .eq("id", jobId);

  if (updateErr) {
    res.status(500).json({ error: updateErr.message });
    return;
  }

  res.json({
    job_id: (job as any).id,
    confirm_ends_at: ends.toISOString(),
    notifications_sent: candidates.length,
  });
});

// GET /:jobId — Get job details (client or selected freelancer only)
jobsRouter.get("/:jobId", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  // SECURITY: explicit field list, no select(*)
  const { data: job, error } = await supabaseAdmin
    .from("job_requests")
    .select(JOB_SAFE_FIELDS)
    .eq("id", jobId)
    .single();

  if (error || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  // SECURITY: only the client or the selected freelancer can view
  const clientId = (job as any).client_id;
  const selectedFreelancerId = (job as any).selected_freelancer_id;

  if (clientId !== user.id && selectedFreelancerId !== user.id) {
    // Also allow any candidate who has a notification for this job
    const { data: notif } = await supabaseAdmin
      .from("job_candidate_notifications")
      .select("id")
      .eq("job_id", jobId)
      .eq("freelancer_id", user.id)
      .maybeSingle();

    if (!notif) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
  }

  res.json({ job });
});

// POST /:jobId/details — Client updates service details (follow-up questions)
const UpdateJobDetailsSchema = z.object({
  service_details: z.record(z.unknown()),
});

jobsRouter.post("/:jobId/details", async (req: Request, res: Response): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  const { jobId } = req.params;

  if (!z.string().uuid().safeParse(jobId).success) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const parsed = UpdateJobDetailsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid data", details: parsed.error.flatten() });
    return;
  }

  const { data: job, error: fetchErr } = await supabaseAdmin
    .from("job_requests")
    .select("id, client_id, service_details, status")
    .eq("id", jobId)
    .single();

  if (fetchErr || !job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  // SECURITY: only the client can update details
  if (job.client_id !== user.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  // INTEGRITY: cannot update details on closed/completed jobs
  if (job.status === "completed" || job.status === "cancelled") {
    res.status(400).json({ error: "Cannot modify a completed or cancelled job" });
    return;
  }

  const updatedDetails = {
    ...(job.service_details as Record<string, unknown> | null),
    ...parsed.data.service_details,
  };

  const { data: updatedJob, error: updateErr } = await supabaseAdmin
    .from("job_requests")
    .update({ service_details: updatedDetails })
    .eq("id", jobId)
    .select(JOB_SAFE_FIELDS)
    .single();

  if (updateErr) {
    console.error("Error updating job details:", updateErr);
    res.status(500).json({ error: "Failed to update job details" });
    return;
  }

  res.json({ job: updatedJob });
});
