import { supabaseAdmin } from "../../supabase";
import type { EngagementUserState } from "./types";

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return (Date.now() - t) / (1000 * 60 * 60 * 24);
}

export async function recomputeEngagementUserState(
  userId: string,
): Promise<EngagementUserState | null> {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select(
      "id, role, categories, created_at, last_active_at, full_name, phone, photo_url, city, bio",
    )
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    console.warn("[Engagement] profile missing for state recompute", userId, profileError?.message);
    return null;
  }

  const [
    jobsRes,
    confirmationsRes,
    messagesSentRes,
    postsRes,
    freelancerRes,
    enrollmentRes,
    eventsRes,
    emailLogsRes,
  ] = await Promise.all([
    supabaseAdmin
      .from("job_requests")
      .select("id, status, created_at, selected_freelancer_id")
      .eq("client_id", userId),
    supabaseAdmin
      .from("job_confirmations")
      .select("id, status, created_at, job_id")
      .eq("freelancer_id", userId),
    supabaseAdmin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_id", userId),
    supabaseAdmin
      .from("profile_posts")
      .select("id", { count: "exact", head: true })
      .eq("author_id", userId),
    supabaseAdmin
      .from("freelancer_profiles")
      .select("user_id, available_now, updated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    supabaseAdmin
      .from("engagement_enrollments")
      .select("id, journey_id, current_day, status, enrolled_at")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle(),
    supabaseAdmin
      .from("engagement_events")
      .select("name, props, occurred_at")
      .eq("user_id", userId)
      .order("occurred_at", { ascending: false })
      .limit(500),
    supabaseAdmin
      .from("communication_logs")
      .select("sent_at, status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const jobs = jobsRes.data ?? [];
  const confirmations = confirmationsRes.data ?? [];
  const events = eventsRes.data ?? [];

  const publishedJobs = jobs.filter((j) => j.status && j.status !== "draft");
  const draftJobs = jobs.filter((j) => j.status === "draft");
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const matchedJobs = jobs.filter((j) => Boolean(j.selected_freelancer_id));

  const tasksCreated = publishedJobs.length;
  const tasksCompleted = completedJobs.length;
  const matchesCreated = matchedJobs.length + confirmations.filter((c) => c.status === "available").length;
  const taskResponsesSent = confirmations.length;

  // Approximate tasks with/without responses via candidate notifications for client's jobs
  let tasksWithResponses = 0;
  let tasksWithoutResponses = 0;
  if (publishedJobs.length) {
    const jobIds = publishedJobs.map((j) => j.id);
    const { data: notifs } = await supabaseAdmin
      .from("job_candidate_notifications")
      .select("job_id, status")
      .in("job_id", jobIds);
    const byJob = new Map<string, number>();
    for (const n of notifs ?? []) {
      if (n.status === "opened" || n.status === "selected") {
        byJob.set(n.job_id, (byJob.get(n.job_id) ?? 0) + 1);
      }
    }
    for (const j of publishedJobs) {
      if ((byJob.get(j.id) ?? 0) > 0 || j.selected_freelancer_id) tasksWithResponses += 1;
      else tasksWithoutResponses += 1;
    }
  }

  const preferredCategories = asStringArray(profile.categories);
  const discovered = new Set<string>();
  const intents = new Set<string>();
  let tasksViewed = 0;
  let offersViewed = 0;
  let communityViews = 0;
  let communityInteractions = 0;
  let sessions = 0;

  for (const ev of events) {
    const name = String(ev.name || "");
    if (name === "session.start" || name === "app.open") sessions += 1;
    if (name === "tasks.view" || name === "task.viewed") tasksViewed += 1;
    if (name === "offers.view" || name === "helpers.browse") offersViewed += 1;
    if (name.startsWith("community.") || name.startsWith("post.")) {
      if (name.includes("view")) communityViews += 1;
      else communityInteractions += 1;
    }
    if (name.includes("helper") || name.includes("find_helper")) discovered.add("find_helpers");
    if (name.includes("create_request") || name === "task.create_started") discovered.add("create_request");
    if (name.includes("help_others") || name.includes("open_task")) discovered.add("help_others");
    if (name.includes("create_offer") || name.includes("offer.")) discovered.add("create_offer");
    if (name.includes("community") || name.includes("post.")) discovered.add("community");
    if (name.includes("message") || name.includes("chat")) discovered.add("messaging");

    const cats = asStringArray((ev.props as { categories?: unknown } | null)?.categories);
    for (const c of cats) preferredCategories.push(c);
  }

  if (profile.role === "client") intents.add("help_seeker");
  if (profile.role === "freelancer") intents.add("helper");
  if (tasksCreated > 0) intents.add("help_seeker");
  if (taskResponsesSent > 0 || freelancerRes.data) intents.add("helper");

  if (tasksCreated > 0) discovered.add("create_request");
  if (taskResponsesSent > 0) discovered.add("help_others");
  if ((messagesSentRes.count ?? 0) > 0) discovered.add("messaging");
  if ((postsRes.count ?? 0) > 0) discovered.add("community");

  const uniqueCategories = [...new Set(preferredCategories)];

  const profileFields = [
    profile.full_name,
    profile.phone,
    profile.photo_url,
    profile.city,
    profile.bio,
  ];
  const filled = profileFields.filter((v) => typeof v === "string" && v.trim()).length;
  const profileCompletion =
    filled >= 4 ? "complete" : filled >= 2 ? "partial" : "incomplete";

  const lastActive =
    profile.last_active_at ||
    (events[0]?.occurred_at as string | undefined) ||
    null;

  const meaningfulTimes: string[] = [];
  for (const j of publishedJobs) if (j.created_at) meaningfulTimes.push(j.created_at);
  for (const c of confirmations) if (c.created_at) meaningfulTimes.push(c.created_at);
  for (const ev of events) {
    if (
      /task\.published|offer\.published|task\.response|match\.created|helper\.went_available/.test(
        String(ev.name),
      )
    ) {
      meaningfulTimes.push(String(ev.occurred_at));
    }
  }
  meaningfulTimes.sort();
  const lastMeaningful = meaningfulTimes.length
    ? meaningfulTimes[meaningfulTimes.length - 1]
    : null;

  const inactiveDays = daysSince(lastActive);
  const tags = new Set<string>();

  const activated =
    tasksCreated > 0 ||
    taskResponsesSent > 0 ||
    matchesCreated > 0 ||
    Boolean(freelancerRes.data?.available_now);

  if (!activated && !lastActive) tags.add("unactivated");
  if (!activated && lastActive) tags.add("passive_explorer");
  if (intents.has("help_seeker")) tags.add("help_seeker");
  if (intents.has("helper")) tags.add("potential_helper");
  if (tasksWithoutResponses > 0) tags.add("unsuccessful_help_seeker");
  if (taskResponsesSent > 0 && matchesCreated === 0) tags.add("unsuccessful_helper");
  if (matchesCreated > 0 || tasksCompleted > 0) tags.add("successfully_connected");
  if (communityViews > 0 || communityInteractions > 0 || (postsRes.count ?? 0) > 0) {
    tags.add("community_user");
  }
  if (activated && inactiveDays != null && inactiveDays >= 3) tags.add("inactive");
  if (
    activated &&
    (tasksCreated + taskResponsesSent + matchesCreated + (messagesSentRes.count ?? 0) >= 5)
  ) {
    tags.add("highly_engaged");
  }
  if (draftJobs.length > 0) tags.add("abandoned_task_draft");

  let activation_status: EngagementUserState["activation_status"] = "unactivated";
  if (tags.has("highly_engaged")) activation_status = "highly_engaged";
  else if (activated) activation_status = "activated";
  else if (lastActive || tasksViewed > 0 || offersViewed > 0) activation_status = "exploring";

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const engagementEmails7d = (emailLogsRes.data ?? []).filter((l) => {
    const t = Date.parse(String(l.sent_at || l.created_at));
    return !Number.isNaN(t) && t >= sevenDaysAgo && l.status !== "failed";
  }).length;

  const lastEmailSent =
    (emailLogsRes.data ?? []).find((l) => l.sent_at)?.sent_at ??
    null;

  const row = {
    user_id: userId,
    behaviour_tags: [...tags],
    inferred_intents: [...intents],
    preferred_categories: uniqueCategories,
    discovered_features: [...discovered],
    registered_at: profile.created_at,
    last_active_at: lastActive,
    last_meaningful_activity_at: lastMeaningful,
    total_sessions: sessions,
    profile_completion_status: profileCompletion,
    tasks_viewed: tasksViewed,
    tasks_created: tasksCreated,
    tasks_with_responses: tasksWithResponses,
    tasks_without_responses: tasksWithoutResponses,
    tasks_completed: tasksCompleted,
    offers_viewed: offersViewed,
    offers_created: freelancerRes.data ? 1 : 0,
    task_responses_sent: taskResponsesSent,
    matches_created: matchesCreated,
    messages_sent: messagesSentRes.count ?? 0,
    unread_messages: 0,
    community_posts_viewed: communityViews,
    community_interactions: communityInteractions,
    activation_status,
    current_journey_id: enrollmentRes.data?.journey_id ?? null,
    journey_day: enrollmentRes.data?.current_day ?? null,
    last_email_sent_at: lastEmailSent,
    last_email_clicked_at: null,
    engagement_emails_sent_7d: engagementEmails7d,
    engagement_emails_sent_onboarding: engagementEmails7d,
    recomputed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { error: upsertError } = await supabaseAdmin
    .from("engagement_user_state")
    .upsert(row, { onConflict: "user_id" });

  if (upsertError) {
    console.warn("[Engagement] state upsert failed:", upsertError.message);
  }

  // Ensure prefs exist
  await supabaseAdmin
    .from("communication_preferences")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });

  return {
    ...row,
    behaviour_tags: row.behaviour_tags,
    inferred_intents: row.inferred_intents,
    preferred_categories: row.preferred_categories,
    discovered_features: row.discovered_features,
  };
}

export async function getEngagementUserState(
  userId: string,
  recompute = false,
): Promise<EngagementUserState | null> {
  if (recompute) return recomputeEngagementUserState(userId);

  const { data } = await supabaseAdmin
    .from("engagement_user_state")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) return recomputeEngagementUserState(userId);

  return {
    ...data,
    behaviour_tags: asStringArray(data.behaviour_tags),
    inferred_intents: asStringArray(data.inferred_intents),
    preferred_categories: asStringArray(data.preferred_categories),
    discovered_features: asStringArray(data.discovered_features),
  } as EngagementUserState;
}
