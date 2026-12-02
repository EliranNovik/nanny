import { supabaseAdmin } from "../../supabase";
import { recomputeEngagementUserState } from "./behaviour";
import { evaluateEnrollmentCheckpoint, enrollUserInOnboarding } from "./journeys";

const CHECKPOINT_DAYS = [0, 1, 3, 5, 7, 10, 14];

export async function simulateOnboardingJourney(userId: string): Promise<{
  userId: string;
  enrollmentId: string | null;
  state: Awaited<ReturnType<typeof recomputeEngagementUserState>>;
  timeline: Array<{
    day: number;
    selectedType: string | null;
    results: Array<{ typeId?: string; outcome: string; reasonCode: string }>;
  }>;
}> {
  const state = await recomputeEngagementUserState(userId);

  let enrollmentId: string | null = null;
  const { data: existing } = await supabaseAdmin
    .from("engagement_enrollments")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (existing?.id) {
    enrollmentId = existing.id;
  } else {
    const enrolled = await enrollUserInOnboarding(userId);
    enrollmentId = enrolled.enrollmentId ?? null;
  }

  const timeline: Array<{
    day: number;
    selectedType: string | null;
    results: Array<{ typeId?: string; outcome: string; reasonCode: string }>;
  }> = [];

  if (!enrollmentId) {
    return { userId, enrollmentId: null, state, timeline };
  }

  for (const day of CHECKPOINT_DAYS) {
    const result = await evaluateEnrollmentCheckpoint(enrollmentId, {
      simulation: true,
      forceDay: day,
    });
    timeline.push({
      day,
      selectedType: result.selectedType,
      results: result.results,
    });
  }

  return { userId, enrollmentId, state, timeline };
}
