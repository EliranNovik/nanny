import { processEventAutomations } from "./eventAutomations";
import { claimAndProcessJobs } from "./jobs";
import { enrollNewProfilesFromDatabase, processDueEnrollments } from "./journeys";

export async function runEngagementWorker(): Promise<{
  enrollments_synced: number;
  enrollments_evaluated: number;
  automations_checked: number;
  automations_enqueued: number;
  jobs_claimed: number;
  jobs_sent: number;
  jobs_failed: number;
  jobs_blocked: number;
  jobs_postponed: number;
}> {
  const synced = await enrollNewProfilesFromDatabase();
  const enrollments = await processDueEnrollments(100);
  const automations = await processEventAutomations();
  const jobs = await claimAndProcessJobs(50);

  return {
    enrollments_synced: synced.enrolled,
    enrollments_evaluated: enrollments.evaluated,
    automations_checked: automations.checked,
    automations_enqueued: automations.enqueued,
    jobs_claimed: jobs.claimed,
    jobs_sent: jobs.sent,
    jobs_failed: jobs.failed,
    jobs_blocked: jobs.blocked,
    jobs_postponed: jobs.postponed,
  };
}
