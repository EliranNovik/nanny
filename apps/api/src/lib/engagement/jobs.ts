import { supabaseAdmin } from "../../supabase";
import {
  evaluateCommunicationCandidate,
  persistDecision,
} from "./decisionEngine";
import { getEmailProvider } from "./email/resendProvider";
import {
  appendEngagementEmailTextFooter,
  buildRecipientUnsubscribeUrl,
  wrapEngagementEmailHtml,
} from "./email/emailLayout";
import { getCommunicationSettings } from "./settings";
import type { CommunicationCandidate } from "./types";

const MAX_ATTEMPTS = 5;

export async function enqueueFromDecision(
  candidate: CommunicationCandidate,
  opts?: { simulation?: boolean },
): Promise<{
  decisionOutcome: string;
  reasonCode: string;
  jobId: string | null;
}> {
  const decision = await evaluateCommunicationCandidate(candidate, opts);
  if (opts?.simulation) {
    await persistDecision(candidate, decision, null);
    return {
      decisionOutcome: decision.outcome,
      reasonCode: decision.reasonCode,
      jobId: null,
    };
  }

  if (decision.outcome === "SEND" || decision.outcome === "POSTPONE") {
    const dedupe =
      candidate.dedupeKey ||
      `${candidate.userId}:${candidate.communicationTypeId}:${candidate.origin}`;

    const { data: job, error } = await supabaseAdmin
      .from("communication_jobs")
      .insert({
        user_id: candidate.userId,
        communication_type_id: candidate.communicationTypeId,
        channel: "email",
        priority: decision.priority,
        status: decision.outcome === "POSTPONE" ? "postponed" : "pending",
        dedupe_key: dedupe,
        payload: candidate.payload ?? {},
        enrollment_id: candidate.enrollmentId ?? null,
        step_id: candidate.stepId ?? null,
        origin: candidate.origin,
        scheduled_for: decision.scheduledFor.toISOString(),
      })
      .select("id")
      .maybeSingle();

    if (error) {
      // Unique dedupe conflict → skip
      if (/duplicate|unique/i.test(error.message)) {
        await persistDecision(candidate, {
          ...decision,
          outcome: "SKIP",
          reasonCode: "dedupe_conflict",
        });
        return {
          decisionOutcome: "SKIP",
          reasonCode: "dedupe_conflict",
          jobId: null,
        };
      }
      throw new Error(error.message);
    }

    await persistDecision(candidate, decision, job?.id);
    return {
      decisionOutcome: decision.outcome,
      reasonCode: decision.reasonCode,
      jobId: job?.id ?? null,
    };
  }

  await persistDecision(candidate, decision, null);
  return {
    decisionOutcome: decision.outcome,
    reasonCode: decision.reasonCode,
    jobId: null,
  };
}

async function loadApprovedTemplate(typeId: string): Promise<{
  subject: string;
  html: string;
  text: string | null;
} | null> {
  const { data } = await supabaseAdmin
    .from("email_templates")
    .select("subject, html_body, text_body, status")
    .eq("communication_type_id", typeId)
    .eq("status", "approved")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data?.subject || !data.html_body) return null;
  return {
    subject: data.subject,
    html: data.html_body,
    text: data.text_body,
  };
}

export async function processClaimedJob(job: {
  id: string;
  user_id: string;
  communication_type_id: string;
  attempts: number;
  payload: Record<string, unknown> | null;
  enrollment_id?: string | null;
  step_id?: string | null;
  origin?: string;
  priority?: number;
  dedupe_key?: string | null;
}): Promise<"sent" | "failed" | "blocked" | "cancelled" | "postponed"> {
  // Re-evaluate before send
  const recheck = await evaluateCommunicationCandidate({
    userId: job.user_id,
    communicationTypeId: job.communication_type_id,
    origin: job.origin || "job_recheck",
    enrollmentId: job.enrollment_id,
    stepId: job.step_id,
    payload: job.payload ?? {},
    priority: job.priority,
    dedupeKey: job.dedupe_key ?? undefined,
  });

  await persistDecision(
    {
      userId: job.user_id,
      communicationTypeId: job.communication_type_id,
      origin: "job_recheck",
      enrollmentId: job.enrollment_id,
      stepId: job.step_id,
    },
    recheck,
    job.id,
  );

  if (recheck.outcome === "POSTPONE") {
    await supabaseAdmin
      .from("communication_jobs")
      .update({
        status: "postponed",
        scheduled_for: recheck.scheduledFor.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return "postponed";
  }

  if (recheck.outcome !== "SEND") {
    const status =
      recheck.outcome === "BLOCK"
        ? "blocked"
        : recheck.outcome === "CANCEL"
          ? "cancelled"
          : "skipped";
    await supabaseAdmin
      .from("communication_jobs")
      .update({
        status,
        last_error: recheck.reasonCode,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return status === "blocked" ? "blocked" : "cancelled";
  }

  const template = await loadApprovedTemplate(job.communication_type_id);
  if (!template) {
    await supabaseAdmin
      .from("communication_jobs")
      .update({
        status: "blocked",
        last_error: "template_not_approved",
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return "blocked";
  }

  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
    job.user_id,
  );
  const to = authUser.user?.email;
  if (!to) {
    await supabaseAdmin
      .from("communication_jobs")
      .update({
        status: "failed",
        last_error: "missing_email",
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return "failed";
  }

  const settings = await getCommunicationSettings();
  const provider = getEmailProvider();
  const unsubscribeUrl = buildRecipientUnsubscribeUrl(job.user_id, to);
  const html = await wrapEngagementEmailHtml(template.html, {
    includeExploreCta: job.communication_type_id.startsWith("WELCOME_"),
    unsubscribeUrl,
  });
  const result = await provider.send({
    to,
    subject: template.subject,
    html,
    text: appendEngagementEmailTextFooter(template.text, unsubscribeUrl),
    from: settings.default_from_email,
    replyTo: settings.default_reply_to ?? undefined,
    idempotencyKey: job.dedupe_key || job.id,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    tags: [
      { name: "type", value: job.communication_type_id.slice(0, 50) },
      { name: "job_id", value: job.id },
    ],
  });

  if (!result.ok) {
    const failStatus =
      job.attempts >= MAX_ATTEMPTS || result.retryable === false
        ? "failed"
        : "pending";
    await supabaseAdmin
      .from("communication_jobs")
      .update({
        status: failStatus,
        last_error: result.error,
        scheduled_for:
          failStatus === "pending"
            ? new Date(
                Date.now() + Math.min(60, 2 ** job.attempts) * 60 * 1000,
              ).toISOString()
            : undefined,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);

    await supabaseAdmin.from("communication_logs").insert({
      job_id: job.id,
      user_id: job.user_id,
      communication_type_id: job.communication_type_id,
      channel: "email",
      provider: provider.name,
      to_email: to,
      subject: template.subject,
      status: "failed",
      error: result.error,
    });
    return "failed";
  }

  const sentAt = new Date().toISOString();
  await supabaseAdmin
    .from("communication_jobs")
    .update({
      status: "sent",
      provider_message_id: result.providerMessageId,
      sent_at: sentAt,
      updated_at: sentAt,
    })
    .eq("id", job.id);

  await supabaseAdmin.from("communication_logs").insert({
    job_id: job.id,
    user_id: job.user_id,
    communication_type_id: job.communication_type_id,
    channel: "email",
    provider: provider.name,
    provider_message_id: result.providerMessageId,
    to_email: to,
    subject: template.subject,
    status: "sent",
    sent_at: sentAt,
    scheduled_at: sentAt,
  });

  await supabaseAdmin
    .from("engagement_user_state")
    .update({
      last_email_sent_at: sentAt,
      updated_at: sentAt,
    })
    .eq("user_id", job.user_id);

  return "sent";
}

export async function claimAndProcessJobs(limit = 50): Promise<{
  claimed: number;
  sent: number;
  failed: number;
  blocked: number;
  postponed: number;
}> {
  const { data, error } = await supabaseAdmin.rpc("claim_communication_jobs", {
    p_limit: limit,
  });

  if (error) {
    if (/claim_communication_jobs|does not exist|schema cache/i.test(error.message)) {
      console.warn("[Engagement] claim RPC missing — run 175_engagement_communications.sql");
      return { claimed: 0, sent: 0, failed: 0, blocked: 0, postponed: 0 };
    }
    throw new Error(error.message);
  }

  const jobs = (data ?? []) as Array<{
    id: string;
    user_id: string;
    communication_type_id: string;
    attempts: number;
    payload: Record<string, unknown> | null;
    enrollment_id?: string | null;
    step_id?: string | null;
    origin?: string;
    priority?: number;
    dedupe_key?: string | null;
  }>;

  let sent = 0;
  let failed = 0;
  let blocked = 0;
  let postponed = 0;

  for (const job of jobs) {
    const result = await processClaimedJob(job);
    if (result === "sent") sent += 1;
    else if (result === "failed") failed += 1;
    else if (result === "blocked") blocked += 1;
    else if (result === "postponed") postponed += 1;
  }

  return { claimed: jobs.length, sent, failed, blocked, postponed };
}
