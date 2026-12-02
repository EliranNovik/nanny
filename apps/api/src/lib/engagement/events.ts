import { supabaseAdmin } from "../../supabase";

export type EngagementEventInput = {
  userId: string;
  name: string;
  props?: Record<string, unknown>;
  source?: "api" | "web" | "mobile" | "system" | "worker";
  occurredAt?: string | Date;
};

function missingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = error.message ?? "";
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (/engagement_events|does not exist|schema cache/i.test(message))
  );
}

export async function recordEngagementEvents(
  events: EngagementEventInput[],
): Promise<{ inserted: number; skipped: boolean }> {
  if (!events.length) return { inserted: 0, skipped: false };

  const rows = events.map((e) => ({
    user_id: e.userId,
    name: e.name.trim(),
    props: e.props ?? {},
    source: e.source ?? "api",
    occurred_at:
      e.occurredAt instanceof Date
        ? e.occurredAt.toISOString()
        : e.occurredAt ?? new Date().toISOString(),
  }));

  const { error, count } = await supabaseAdmin
    .from("engagement_events")
    .insert(rows, { count: "exact" });

  if (error) {
    if (missingTable(error)) {
      console.warn(
        "[Engagement] engagement_events missing. Run db/sql/173_engagement_foundation.sql",
      );
      return { inserted: 0, skipped: true };
    }
    throw new Error(error.message);
  }

  // Touch last_active for app/session style events
  const activeUserIds = [
    ...new Set(
      events
        .filter((e) =>
          /session|app\.open|app_open|heartbeat|page\.view/i.test(e.name),
        )
        .map((e) => e.userId),
    ),
  ];
  if (activeUserIds.length) {
    const now = new Date().toISOString();
    await Promise.all(
      activeUserIds.map((id) =>
        supabaseAdmin
          .from("profiles")
          .update({ last_active_at: now })
          .eq("id", id),
      ),
    );
  }

  return { inserted: count ?? rows.length, skipped: false };
}

export async function recordEngagementEvent(
  event: EngagementEventInput,
): Promise<void> {
  await recordEngagementEvents([event]);
}
