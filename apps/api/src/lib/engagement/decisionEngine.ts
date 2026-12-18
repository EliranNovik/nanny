import { supabaseAdmin } from "../../supabase";
import { getEngagementUserState } from "./behaviour";
import { getCommunicationSettings } from "./settings";
import type {
  CommunicationCandidate,
  CommunicationTypeRow,
  DecisionOutcome,
  EngagementUserState,
} from "./types";

export type DecisionResult = {
  outcome: DecisionOutcome;
  reasonCode: string;
  context: Record<string, unknown>;
  priority: number;
  communicationType: CommunicationTypeRow | null;
  scheduledFor: Date;
};

function parseTimeToMinutes(value: string): number {
  const parts = value.split(":").map((p) => Number(p));
  const h = parts[0] || 0;
  const m = parts[1] || 0;
  return h * 60 + m;
}

function localMinutesOfDay(now: Date, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "Asia/Jerusalem",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

function inQuietHours(
  now: Date,
  start: string,
  end: string,
  timeZone: string,
): boolean {
  try {
    const mins = localMinutesOfDay(now, timeZone);
    const s = parseTimeToMinutes(start);
    const e = parseTimeToMinutes(end);
    if (s === e) return false;
    if (s < e) return mins >= s && mins < e;
    return mins >= s || mins < e;
  } catch {
    return false;
  }
}

function nextQuietHoursEnd(
  now: Date,
  end: string,
  timeZone: string,
): Date {
  try {
    const mins = localMinutesOfDay(now, timeZone);
    const e = parseTimeToMinutes(end);
    const deltaMinutes = ((e - mins + 1440) % 1440) || 1;
    return new Date(now.getTime() + (deltaMinutes + 1) * 60 * 1000);
  } catch {
    return new Date(now.getTime() + 60 * 60 * 1000);
  }
}

async function loadType(id: string): Promise<CommunicationTypeRow | null> {
  const { data } = await supabaseAdmin
    .from("communication_types")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return (data as CommunicationTypeRow) || null;
}

async function hasApprovedTemplate(typeId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("email_templates")
    .select("id")
    .eq("communication_type_id", typeId)
    .eq("status", "approved")
    .limit(1)
    .maybeSingle();
  return Boolean(data?.id);
}

async function isSuppressed(userId: string, email: string | null): Promise<boolean> {
  if (email) {
    const { data } = await supabaseAdmin
      .from("communication_suppressions")
      .select("id")
      .ilike("email", email)
      .limit(1)
      .maybeSingle();
    if (data) return true;
  }
  const { data: byUser } = await supabaseAdmin
    .from("communication_suppressions")
    .select("id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return Boolean(byUser);
}

async function recentSimilarSent(
  userId: string,
  typeId: string,
  hours = 24 * 14,
  excludeJobId?: string | null,
): Promise<boolean> {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  let query = supabaseAdmin
    .from("communication_jobs")
    .select("id")
    .eq("user_id", userId)
    .eq("communication_type_id", typeId)
    .in("status", ["sent", "claimed", "pending"])
    .gte("created_at", since)
    .limit(1);
  if (excludeJobId) {
    query = query.neq("id", excludeJobId);
  }
  const { data } = await query.maybeSingle();
  return Boolean(data?.id);
}

async function countEngagementSent(
  userId: string,
  sinceIso: string,
): Promise<number> {
  const { data: types } = await supabaseAdmin
    .from("communication_types")
    .select("id")
    .in("consent_class", ["service", "marketing"])
    .neq("purpose", "transactional");

  const typeIds = (types ?? [])
    .map((t) => String(t.id))
    .filter((id) => !id.startsWith("WELCOME_"));
  if (!typeIds.length) return 0;

  const { count } = await supabaseAdmin
    .from("communication_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("communication_type_id", typeIds)
    .eq("status", "sent")
    .gte("sent_at", sinceIso);

  return count ?? 0;
}

async function higherPriorityPending(
  userId: string,
  priority: number,
  excludeJobId?: string | null,
): Promise<boolean> {
  let query = supabaseAdmin
    .from("communication_jobs")
    .select("id")
    .eq("user_id", userId)
    .in("status", ["pending", "postponed", "claimed"])
    .gt("priority", priority)
    .limit(1);
  if (excludeJobId) {
    query = query.neq("id", excludeJobId);
  }
  const { data } = await query.maybeSingle();
  return Boolean(data?.id);
}

/** Re-check relevance for assistance-style types against live DB. */
async function relevanceStillValid(
  userId: string,
  typeId: string,
  state: EngagementUserState,
): Promise<{ ok: boolean; reason?: string }> {
  if (typeId === "TASK_WITHOUT_RESPONSES" || typeId === "UNRESOLVED_TASK_ASSISTANCE" || typeId === "UNRESOLVED_REQUEST_FOLLOWUP") {
    if (state.tasks_without_responses <= 0) {
      return { ok: false, reason: "task_already_resolved_or_missing" };
    }
  }
  if (typeId === "ABANDONED_TASK_CREATION") {
    const { data } = await supabaseAdmin
      .from("job_requests")
      .select("id")
      .eq("client_id", userId)
      .eq("status", "draft")
      .limit(1)
      .maybeSingle();
    if (!data) return { ok: false, reason: "no_draft_task" };
  }
  if (typeId === "GETTING_STARTED_REMINDER") {
    if (state.last_active_at || state.activation_status !== "unactivated") {
      return { ok: false, reason: "user_already_active_or_activated" };
    }
  }
  if (
    typeId.startsWith("WELCOME_") ||
    typeId === "REDISCOVER_TEBNU" ||
    typeId === "WHAT_YOU_MISSED"
  ) {
    if (state.activation_status === "highly_engaged") {
      return { ok: false, reason: "highly_engaged_skip" };
    }
  }
  if (
    [
      "WHATS_NEW_SINCE_LAST_VISIT",
      "REDISCOVER_TEBNU",
      "PERSONALISED_LOCAL_UPDATE",
    ].includes(typeId)
  ) {
    const inactiveDays = state.last_active_at
      ? (Date.now() - Date.parse(state.last_active_at)) / (1000 * 60 * 60 * 24)
      : 999;
    if (inactiveDays < 2 && state.activation_status !== "unactivated") {
      return { ok: false, reason: "currently_active" };
    }
  }
  void userId;
  return { ok: true };
}

export async function evaluateCommunicationCandidate(
  candidate: CommunicationCandidate,
  opts?: { simulation?: boolean },
): Promise<DecisionResult> {
  const simulation = Boolean(opts?.simulation);
  const scheduledFor = candidate.scheduledFor ?? new Date();
  const type = await loadType(candidate.communicationTypeId);
  const priority = candidate.priority ?? type?.priority ?? 40;

  const base = {
    priority,
    communicationType: type,
    scheduledFor,
  };

  if (!type || !type.active) {
    return {
      ...base,
      outcome: "CANCEL",
      reasonCode: "unknown_or_inactive_type",
      context: { typeId: candidate.communicationTypeId },
    };
  }

  const settings = await getCommunicationSettings();
  if (settings.emergency_pause && type.consent_class !== "transactional") {
    return {
      ...base,
      outcome: "BLOCK",
      reasonCode: "emergency_pause",
      context: { emergency_pause: true },
    };
  }

  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
    candidate.userId,
  );
  const email = authUser.user?.email ?? null;

  if (await isSuppressed(candidate.userId, email)) {
    return {
      ...base,
      outcome: "BLOCK",
      reasonCode: "suppressed",
      context: { email },
    };
  }

  const { data: prefs } = await supabaseAdmin
    .from("communication_preferences")
    .select("*")
    .eq("user_id", candidate.userId)
    .maybeSingle();

  if (type.consent_class === "marketing" && prefs?.marketing_email_opt_in !== true) {
    return {
      ...base,
      outcome: "BLOCK",
      reasonCode: "marketing_consent_missing",
      context: {},
    };
  }
  if (
    type.consent_class === "service" &&
    prefs &&
    prefs.product_email_opt_in === false
  ) {
    return {
      ...base,
      outcome: "BLOCK",
      reasonCode: "product_email_opt_out",
      context: {},
    };
  }

  const state = await getEngagementUserState(candidate.userId, true);
  if (!state) {
    return {
      ...base,
      outcome: "CANCEL",
      reasonCode: "user_state_unavailable",
      context: {},
    };
  }

  const relevance = await relevanceStillValid(
    candidate.userId,
    type.id,
    state,
  );
  if (!relevance.ok) {
    return {
      ...base,
      outcome: "CANCEL",
      reasonCode: relevance.reason || "no_longer_relevant",
      context: { tags: state.behaviour_tags },
    };
  }

  // Welcome once
  if (type.id.startsWith("WELCOME_")) {
    let welcomeQuery = supabaseAdmin
      .from("communication_jobs")
      .select("id")
      .eq("user_id", candidate.userId)
      .like("communication_type_id", "WELCOME_%")
      .in("status", ["sent", "pending", "claimed"])
      .limit(1);
    if (candidate.excludeJobId) {
      welcomeQuery = welcomeQuery.neq("id", candidate.excludeJobId);
    }
    const { data: priorWelcome } = await welcomeQuery.maybeSingle();
    if (priorWelcome) {
      return {
        ...base,
        outcome: "SKIP",
        reasonCode: "welcome_already_sent",
        context: {},
      };
    }
  }

  if (await recentSimilarSent(candidate.userId, type.id, 24 * 14, candidate.excludeJobId)) {
    return {
      ...base,
      outcome: "SKIP",
      reasonCode: "similar_already_sent",
      context: { typeId: type.id },
    };
  }

  const isEngagement =
    type.consent_class !== "transactional" && type.priority < 90;

  if (isEngagement) {
    if (!type.id.startsWith("WELCOME_")) {
      const sent48h = await countEngagementSent(
        candidate.userId,
        new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
      );
      if (sent48h >= settings.max_engagement_per_48h) {
        return {
          ...base,
          outcome: "POSTPONE",
          reasonCode: "frequency_48h",
          context: { sent48h },
          scheduledFor: new Date(Date.now() + 48 * 60 * 60 * 1000),
        };
      }
    }
    const sent7d = await countEngagementSent(
      candidate.userId,
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    );
    if (sent7d >= settings.max_engagement_per_7d) {
      return {
        ...base,
        outcome: "SKIP",
        reasonCode: "frequency_7d",
        context: { sent7d },
      };
    }
    if (
      !type.id.startsWith("WELCOME_") &&
      state.engagement_emails_sent_onboarding >= settings.max_onboarding_engagement
    ) {
      return {
        ...base,
        outcome: "SKIP",
        reasonCode: "onboarding_cap",
        context: {
          sent: state.engagement_emails_sent_onboarding,
          cap: settings.max_onboarding_engagement,
        },
      };
    }
  }

  if (await higherPriorityPending(candidate.userId, priority, candidate.excludeJobId)) {
    return {
      ...base,
      outcome: "POSTPONE",
      reasonCode: "higher_priority_pending",
      context: { priority },
      scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000),
    };
  }

  const { data: pushPrefs } = await supabaseAdmin
    .from("push_notification_preferences")
    .select("timezone")
    .eq("user_id", candidate.userId)
    .maybeSingle();
  const tz =
    (prefs?.timezone as string | undefined) ||
    pushPrefs?.timezone ||
    "Asia/Jerusalem";

  if (
    isEngagement &&
    !type.id.startsWith("WELCOME_") &&
    inQuietHours(scheduledFor, settings.quiet_hours_start, settings.quiet_hours_end, tz)
  ) {
    return {
      ...base,
      outcome: "POSTPONE",
      reasonCode: "quiet_hours",
      context: { timezone: tz },
      scheduledFor: nextQuietHoursEnd(
        scheduledFor,
        settings.quiet_hours_end,
        tz,
      ),
    };
  }

  if (!(await hasApprovedTemplate(type.id))) {
    return {
      ...base,
      outcome: "BLOCK",
      reasonCode: "template_not_approved",
      context: { simulation, typeId: type.id },
    };
  }

  return {
    ...base,
    outcome: "SEND",
    reasonCode: "eligible",
    context: {
      simulation,
      activation_status: state.activation_status,
      tags: state.behaviour_tags,
    },
  };
}

export async function persistDecision(
  candidate: CommunicationCandidate,
  decision: DecisionResult,
  jobId?: string | null,
): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("engagement_decisions")
    .insert({
      user_id: candidate.userId,
      communication_type_id: candidate.communicationTypeId,
      job_id: jobId ?? null,
      enrollment_id: candidate.enrollmentId ?? null,
      step_id: candidate.stepId ?? null,
      origin: candidate.origin,
      outcome: decision.outcome,
      reason_code: decision.reasonCode,
      context: decision.context,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    console.warn("[Engagement] decision persist failed:", error.message);
    return null;
  }
  return data?.id ?? null;
}
