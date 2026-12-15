/**
 * Lightweight product analytics — batches to Engagement Center when authenticated.
 */
import { apiPost } from "./api";
import { detectRegistrationDevice } from "./registrationDevice";

type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

const SESSION_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const queue: Array<{ name: string; props?: AnalyticsProps; occurredAt: string }> = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight = false;

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushAnalyticsQueue();
  }, 2000);
}

export async function flushAnalyticsQueue(): Promise<void> {
  if (flushInFlight || queue.length === 0) return;
  flushInFlight = true;
  const batch = queue.splice(0, 50);
  try {
    await apiPost("/api/engagement/events", {
      events: batch.map((e) => ({
        name: e.name,
        props: e.props ?? {},
        occurredAt: e.occurredAt,
      })),
    });
  } catch {
    // Re-queue a small batch on auth/network failure (avoid unbounded growth)
    if (queue.length < 100) queue.unshift(...batch.slice(0, 20));
  } finally {
    flushInFlight = false;
    if (queue.length) scheduleFlush();
  }
}

export function trackEvent(
  name: string,
  props?: AnalyticsProps,
): void {
  const enrichedProps: AnalyticsProps = {
    platform: detectRegistrationDevice(),
    session_id: SESSION_ID,
    ...(props ?? {}),
  };
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug("[analytics]", name, enrichedProps);
  }
  try {
    window.dispatchEvent(
      new CustomEvent("app-analytics", {
        detail: { name, props: enrichedProps, t: Date.now() },
      }),
    );
  } catch {
    /* ignore */
  }

  queue.push({
    name,
    props: enrichedProps,
    occurredAt: new Date().toISOString(),
  });
  if (queue.length >= 20) {
    void flushAnalyticsQueue();
  } else {
    scheduleFlush();
  }
}

/** Throttled app presence heartbeat for engagement last_active_at. */
let lastHeartbeat = 0;
export async function trackEngagementHeartbeat(): Promise<void> {
  const now = Date.now();
  if (now - lastHeartbeat < 60_000) return;
  lastHeartbeat = now;
  try {
    await apiPost("/api/engagement/heartbeat", {
      platform: detectRegistrationDevice(),
    });
  } catch {
    /* ignore when logged out */
  }
}
