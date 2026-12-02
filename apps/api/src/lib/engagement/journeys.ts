import { supabaseAdmin } from "../../supabase";
import { getEngagementUserState, recomputeEngagementUserState } from "./behaviour";
import { recordEngagementEvent } from "./events";
import { enqueueFromDecision } from "./jobs";
import type { EngagementUserState } from "./types";

const ONBOARDING_KEY = "new_user_onboarding";

function pickWelcomeType(state: EngagementUserState): string {
  if (state.inferred_intents.includes("help_seeker") && !state.inferred_intents.includes("helper")) {
    return "WELCOME_HELP_SEEKER";
  }
  if (state.inferred_intents.includes("helper") && !state.inferred_intents.includes("help_seeker")) {
    return "WELCOME_HELPER";
  }
  return "WELCOME_GENERAL";
}

function pickBestType(
  candidates: string[],
  state: EngagementUserState,
  stepKey: string,
): string | null {
  if (!candidates.length) return null;

  if (stepKey === "day_0_welcome") {
    const welcome = pickWelcomeType(state);
    return candidates.includes(welcome) ? welcome : candidates[0];
  }

  const tags = new Set(state.behaviour_tags);
  const discovered = new Set(state.discovered_features);

  const scored = candidates.map((id) => {
    let score = 0;
    if (id === "GETTING_STARTED_REMINDER" && tags.has("unactivated")) score += 50;
    if (id === "FIRST_ACTION_GUIDANCE" && tags.has("passive_explorer")) score += 40;
    if (id === "ABANDONED_TASK_CREATION" && tags.has("abandoned_task_draft")) score += 60;
    if (id === "PROFILE_COMPLETION" && state.profile_completion_status !== "complete") score += 30;
    if (id === "TASK_WITHOUT_RESPONSES" && state.tasks_without_responses > 0) score += 55;
    if (id === "UNRESOLVED_TASK_ASSISTANCE" && state.tasks_without_responses > 0) score += 55;
    if (id === "UNRESOLVED_REQUEST_FOLLOWUP" && state.tasks_without_responses > 0) score += 50;
    if (id === "RELEVANT_AVAILABLE_TASKS" && tags.has("potential_helper")) score += 35;
    if (id === "RELEVANT_LOCAL_HELPERS" && tags.has("help_seeker")) score += 35;
    if (id === "OFFER_VISIBILITY_ASSISTANCE" && tags.has("unsuccessful_helper")) score += 45;
    if (id === "GENERAL_VALUE_DISCOVERY" && tags.has("unactivated")) score += 25;
    if (id === "DISCOVER_FIND_HELPERS" && !discovered.has("find_helpers") && tags.has("help_seeker")) score += 40;
    if (id === "DISCOVER_CREATE_REQUEST" && !discovered.has("create_request")) score += 35;
    if (id === "DISCOVER_HELP_OTHERS" && !discovered.has("help_others") && tags.has("potential_helper")) score += 40;
    if (id === "DISCOVER_CREATE_OFFER" && !discovered.has("create_offer")) score += 30;
    if (id === "DISCOVER_COMMUNITY" && !discovered.has("community")) score += 25;
    if (id === "DISCOVER_MESSAGING" && !discovered.has("messaging")) score += 25;
    if (id === "FIRST_WEEK_ACTIVATION" && state.activation_status === "unactivated") score += 50;
    if (id === "FIRST_INTERACTION_GUIDANCE" && state.activation_status === "exploring") score += 40;
    if (id === "HELPER_OPPORTUNITY_DISCOVERY" && tags.has("unsuccessful_helper")) score += 40;
    if (id === "REPEAT_USAGE_ENCOURAGEMENT" && tags.has("successfully_connected")) score += 45;
    if (id === "REDISCOVER_TEBNU" && tags.has("unactivated")) score += 50;
    if (id === "WHATS_NEW_SINCE_LAST_VISIT" && tags.has("inactive")) score += 45;
    if (id === "WHAT_YOU_MISSED" && state.activation_status === "unactivated") score += 50;
    if (id === "CONTINUE_GETTING_VALUE" && state.activation_status === "activated") score += 40;
    if (id === "ALTERNATIVE_HELP_OPTIONS" && tags.has("unsuccessful_help_seeker")) score += 45;
    if (id === "HELPER_OPPORTUNITY_SUMMARY" && tags.has("unsuccessful_helper")) score += 40;
    return { id, score };
  });

  scored.sort((a, b) => b.score - a.score);
  if (scored[0].score <= 0) return candidates[0];
  return scored[0].id;
}

export async function enrollUserInOnboarding(
  userId: string,
): Promise<{ enrolled: boolean; enrollmentId?: string; reason?: string }> {
  const { data: journey } = await supabaseAdmin
    .from("engagement_journeys")
    .select("id, status")
    .eq("key", ONBOARDING_KEY)
    .maybeSingle();

  if (!journey) {
    return { enrolled: false, reason: "journey_missing" };
  }

  // Prefer active version; fall back to latest paused/draft for enrollment bookkeeping
  let { data: version } = await supabaseAdmin
    .from("engagement_journey_versions")
    .select("id, status")
    .eq("journey_id", journey.id)
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!version) {
    const { data: anyVersion } = await supabaseAdmin
      .from("engagement_journey_versions")
      .select("id, status")
      .eq("journey_id", journey.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    version = anyVersion;
  }

  if (!version) return { enrolled: false, reason: "version_missing" };

  const { data: existing } = await supabaseAdmin
    .from("engagement_enrollments")
    .select("id, status")
    .eq("user_id", userId)
    .eq("journey_id", journey.id)
    .maybeSingle();

  if (existing) {
    return { enrolled: false, enrollmentId: existing.id, reason: "already_enrolled" };
  }

  const { data: enrollment, error } = await supabaseAdmin
    .from("engagement_enrollments")
    .insert({
      user_id: userId,
      journey_id: journey.id,
      version_id: version.id,
      status: "active",
      current_day: 0,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    if (/unique|duplicate/i.test(error.message)) {
      return { enrolled: false, reason: "already_enrolled" };
    }
    throw new Error(error.message);
  }

  await supabaseAdmin.from("communication_preferences").upsert(
    { user_id: userId },
    { onConflict: "user_id", ignoreDuplicates: true },
  );

  await recordEngagementEvent({
    userId,
    name: "user.registered",
    source: "system",
  });
  await recomputeEngagementUserState(userId);

  return { enrolled: true, enrollmentId: enrollment?.id };
}

type StepRow = {
  id: string;
  day_offset: number;
  key: string;
  name: string;
  conditions: Record<string, unknown>;
  actions: Array<Record<string, unknown>>;
};

export async function evaluateEnrollmentCheckpoint(
  enrollmentId: string,
  opts?: { simulation?: boolean; forceDay?: number },
): Promise<{
  day: number;
  selectedType: string | null;
  results: Array<{ typeId?: string; outcome: string; reasonCode: string }>;
}> {
  const { data: enrollment } = await supabaseAdmin
    .from("engagement_enrollments")
    .select("*")
    .eq("id", enrollmentId)
    .maybeSingle();

  if (!enrollment || enrollment.status !== "active") {
    return { day: -1, selectedType: null, results: [{ outcome: "SKIP", reasonCode: "enrollment_inactive" }] };
  }

  const enrolledAt = Date.parse(enrollment.enrolled_at);
  const day = opts?.forceDay ?? Math.floor((Date.now() - enrolledAt) / (1000 * 60 * 60 * 24));

  const { data: steps } = await supabaseAdmin
    .from("engagement_journey_steps")
    .select("*")
    .eq("version_id", enrollment.version_id)
    .eq("day_offset", day)
    .order("sort_order", { ascending: true });

  const state = await getEngagementUserState(enrollment.user_id, true);
  if (!state) {
    return { day, selectedType: null, results: [{ outcome: "CANCEL", reasonCode: "no_state" }] };
  }

  // Mark journey day
  await supabaseAdmin
    .from("engagement_enrollments")
    .update({
      current_day: day,
      last_evaluated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", enrollmentId);

  if (!steps?.length) {
    // Complete journey after duration
    const { data: journey } = await supabaseAdmin
      .from("engagement_journeys")
      .select("duration_days")
      .eq("id", enrollment.journey_id)
      .maybeSingle();
    if (journey && day >= (journey.duration_days ?? 14)) {
      await supabaseAdmin
        .from("engagement_enrollments")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          exit_reason: "journey_expired",
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollmentId);
    }
    return { day, selectedType: null, results: [{ outcome: "SKIP", reasonCode: "no_step_for_day" }] };
  }

  const results: Array<{ typeId?: string; outcome: string; reasonCode: string }> = [];
  let selectedType: string | null = null;

  for (const step of steps as StepRow[]) {
    const conditions = step.conditions || {};
    if (conditions.skip_if_activated && state.activation_status !== "unactivated" && state.activation_status !== "exploring") {
      results.push({ outcome: "SKIP", reasonCode: "already_activated" });
      continue;
    }
    if (conditions.skip_if_connected && state.behaviour_tags.includes("successfully_connected")) {
      results.push({ outcome: "SKIP", reasonCode: "already_connected" });
      continue;
    }
    if (conditions.skip_if_highly_engaged === true && state.activation_status === "highly_engaged") {
      results.push({ outcome: "SKIP", reasonCode: "highly_engaged" });
      continue;
    }
    if (conditions.skip_if_currently_active) {
      const inactiveDays = state.last_active_at
        ? (Date.now() - Date.parse(state.last_active_at)) / (1000 * 60 * 60 * 24)
        : 999;
      if (inactiveDays < 2 && state.activation_status !== "unactivated") {
        results.push({ outcome: "SKIP", reasonCode: "currently_active" });
        continue;
      }
    }

    for (const action of step.actions || []) {
      if (action.type === "select_communication") {
        const candidates = Array.isArray(action.candidates)
          ? action.candidates.filter((c): c is string => typeof c === "string")
          : [];
        const typeId = pickBestType(candidates, state, step.key);
        if (!typeId) {
          results.push({ outcome: "SKIP", reasonCode: "no_candidate" });
          continue;
        }
        selectedType = typeId;
        const queued = await enqueueFromDecision(
          {
            userId: enrollment.user_id,
            communicationTypeId: typeId,
            origin: `journey:${step.key}`,
            enrollmentId: enrollment.id,
            stepId: step.id,
            dedupeKey: `${enrollment.user_id}:${step.key}:${typeId}`,
            payload: { journey_day: day, step: step.key },
          },
          { simulation: opts?.simulation },
        );
        results.push({
          typeId,
          outcome: queued.decisionOutcome,
          reasonCode: queued.reasonCode,
        });
      }
      if (action.type === "exit_journey") {
        if (!opts?.simulation) {
          await supabaseAdmin
            .from("engagement_enrollments")
            .update({
              status: "completed",
              completed_at: new Date().toISOString(),
              exit_reason: String(action.reason || "journey_completed"),
              updated_at: new Date().toISOString(),
            })
            .eq("id", enrollmentId);
        }
        results.push({ outcome: "SKIP", reasonCode: "exit_journey" });
      }
    }
  }

  return { day, selectedType, results };
}

export async function processDueEnrollments(limit = 100): Promise<{
  evaluated: number;
}> {
  const { data: enrollments } = await supabaseAdmin
    .from("engagement_enrollments")
    .select("id, enrolled_at, last_evaluated_at, version_id")
    .eq("status", "active")
    .order("enrolled_at", { ascending: true })
    .limit(limit);

  let evaluated = 0;
  for (const enrollment of enrollments ?? []) {
    const day = Math.floor(
      (Date.now() - Date.parse(enrollment.enrolled_at)) / (1000 * 60 * 60 * 24),
    );
    const { data: steps } = await supabaseAdmin
      .from("engagement_journey_steps")
      .select("day_offset")
      .eq("version_id", enrollment.version_id);

    const checkpointDays = new Set((steps ?? []).map((s) => s.day_offset));
    if (!checkpointDays.has(day)) continue;

    // Evaluate once per checkpoint day
    const last = enrollment.last_evaluated_at
      ? Math.floor(
          (Date.parse(enrollment.last_evaluated_at) -
            Date.parse(enrollment.enrolled_at)) /
            (1000 * 60 * 60 * 24),
        )
      : -1;
    if (last === day) continue;

    await evaluateEnrollmentCheckpoint(enrollment.id, { forceDay: day });
    evaluated += 1;
  }
  return { evaluated };
}
