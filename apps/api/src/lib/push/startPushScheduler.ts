import { runEngagementWorker } from "../engagement/processEngagement";
import { processTranslationJobs } from "../translate/processTranslationJobs";
import { runPushWorker } from "./processQueue";
import { PUSH_WORKER_VERSION, pushLog } from "./log";

let timer: ReturnType<typeof setInterval> | null = null;
let tickInFlight = false;
let engagementTickCounter = 0;

function isSchedulerEnabled(): boolean {
  const flag = process.env.PUSH_CRON_ENABLED?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  // Default: run in-process worker when secret is configured (local/single-instance).
  return Boolean(process.env.PUSH_CRON_SECRET?.trim());
}

async function tick(): Promise<void> {
  if (tickInFlight) {
    console.log("[PushScheduler] Previous run still in progress, skipping tick");
    return;
  }

  tickInFlight = true;
  try {
    const result = await runPushWorker();
    if (result.processed > 0 || result.expiry_enqueued > 0) {
      console.log("[PushScheduler] Tick complete", result);
    }

    try {
      const translations = await processTranslationJobs();
      if (translations.claimed > 0) {
        console.log("[TranslateQueue] Tick complete", translations);
      }
    } catch (translateErr: unknown) {
      const translateMessage =
        translateErr instanceof Error
          ? translateErr.message
          : "Translation worker failed";
      console.error("[TranslateQueue] Tick failed:", translateMessage);
    }

    // Engagement worker: every ~6th push tick (~30s when interval is 5s)
    engagementTickCounter += 1;
    if (engagementTickCounter >= 6) {
      engagementTickCounter = 0;
      try {
        const engagement = await runEngagementWorker();
        if (
          engagement.jobs_claimed > 0 ||
          engagement.enrollments_evaluated > 0 ||
          engagement.enrollments_synced > 0 ||
          engagement.automations_enqueued > 0
        ) {
          console.log("[Engagement] Tick complete", engagement);
        }
      } catch (engagementErr: unknown) {
        const engagementMessage =
          engagementErr instanceof Error
            ? engagementErr.message
            : "Engagement worker failed";
        console.error("[Engagement] Tick failed:", engagementMessage);
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Push worker failed";
    console.error("[PushScheduler] Tick failed:", message);
  } finally {
    tickInFlight = false;
  }
}

export function startPushScheduler(): void {
  if (timer) return;

  if (!process.env.PUSH_CRON_SECRET?.trim()) {
    console.warn(
      "[PushScheduler] Disabled — set PUSH_CRON_SECRET to enable in-process or external cron",
    );
    return;
  }

  if (!isSchedulerEnabled()) {
    console.log(
      "[PushScheduler] In-process scheduler disabled (PUSH_CRON_ENABLED=false). Use POST /api/push/process-queue with x-cron-secret.",
    );
    return;
  }

  // A chat alert should arrive in a few seconds. Cap the wait so an old
  // 2-minute setting cannot leave messages sitting in the queue.
  const requested = Number(process.env.PUSH_CRON_INTERVAL_MS || 5_000) || 5_000;
  const intervalMs = Math.min(10_000, Math.max(5_000, requested));

  pushLog("Scheduler starting", {
    worker_version: PUSH_WORKER_VERSION,
    interval_sec: Math.round(intervalMs / 1000),
  });

  void tick();
  timer = setInterval(() => {
    void tick();
  }, intervalMs);
}

export function stopPushScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
