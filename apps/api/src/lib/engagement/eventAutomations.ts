import { supabaseAdmin } from "../../supabase";
import { enqueueFromDecision } from "./jobs";

/**
 * Delayed event automations — always re-check DB before enqueueing.
 */
export async function processEventAutomations(): Promise<{
  checked: number;
  enqueued: number;
}> {
  let checked = 0;
  let enqueued = 0;

  // Draft tasks older than 24h → abandoned task creation
  const draftCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: drafts } = await supabaseAdmin
    .from("job_requests")
    .select("id, client_id, created_at")
    .eq("status", "draft")
    .lte("created_at", draftCutoff)
    .limit(50);

  for (const draft of drafts ?? []) {
    checked += 1;
    const result = await enqueueFromDecision({
      userId: draft.client_id,
      communicationTypeId: "ABANDONED_TASK_CREATION",
      origin: "event:task_creation_abandoned",
      dedupeKey: `abandoned_task:${draft.id}`,
      payload: { job_id: draft.id },
    });
    if (result.decisionOutcome === "SEND" || result.decisionOutcome === "POSTPONE") {
      enqueued += 1;
    }
  }

  // Published tasks without responses after 36h
  const pubCutoff = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();
  const { data: published } = await supabaseAdmin
    .from("job_requests")
    .select("id, client_id, created_at, selected_freelancer_id, status")
    .in("status", ["ready", "notifying", "confirmations_closed"])
    .is("selected_freelancer_id", null)
    .lte("created_at", pubCutoff)
    .limit(50);

  for (const job of published ?? []) {
    checked += 1;
    const { count } = await supabaseAdmin
      .from("job_confirmations")
      .select("id", { count: "exact", head: true })
      .eq("job_id", job.id)
      .eq("status", "available");
    if ((count ?? 0) > 0) continue;

    const result = await enqueueFromDecision({
      userId: job.client_id,
      communicationTypeId: "TASK_WITHOUT_RESPONSES",
      origin: "event:task_no_responses",
      dedupeKey: `task_no_responses:${job.id}`,
      payload: { job_id: job.id },
    });
    if (result.decisionOutcome === "SEND" || result.decisionOutcome === "POSTPONE") {
      enqueued += 1;
    }
  }

  return { checked, enqueued };
}
