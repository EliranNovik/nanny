import { supabaseAdmin } from "../../supabase";
import type { CommunicationSettings } from "./types";

const DEFAULTS: CommunicationSettings = {
  emergency_pause: true,
  quiet_hours_start: "21:00:00",
  quiet_hours_end: "09:00:00",
  max_engagement_per_48h: 1,
  max_engagement_per_7d: 3,
  max_onboarding_engagement: 6,
  daily_send_limit: null,
  monthly_send_limit: null,
  default_from_email: "Tebnu <info@tebnu.com>",
  default_reply_to: null,
  provider: "resend",
  test_recipients: [],
};

export async function getCommunicationSettings(): Promise<CommunicationSettings> {
  const { data, error } = await supabaseAdmin
    .from("communication_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) return { ...DEFAULTS };

  return {
    emergency_pause: Boolean(data.emergency_pause),
    quiet_hours_start: String(data.quiet_hours_start || DEFAULTS.quiet_hours_start),
    quiet_hours_end: String(data.quiet_hours_end || DEFAULTS.quiet_hours_end),
    max_engagement_per_48h: Number(data.max_engagement_per_48h ?? 1),
    max_engagement_per_7d: Number(data.max_engagement_per_7d ?? 3),
    max_onboarding_engagement: Number(data.max_onboarding_engagement ?? 6),
    daily_send_limit:
      data.daily_send_limit == null ? null : Number(data.daily_send_limit),
    monthly_send_limit:
      data.monthly_send_limit == null ? null : Number(data.monthly_send_limit),
    default_from_email: String(data.default_from_email || DEFAULTS.default_from_email),
    default_reply_to: data.default_reply_to ? String(data.default_reply_to) : null,
    provider: String(data.provider || "resend"),
    test_recipients: Array.isArray(data.test_recipients)
      ? data.test_recipients.filter((v: unknown): v is string => typeof v === "string")
      : [],
  };
}

export async function updateCommunicationSettings(
  patch: Partial<CommunicationSettings>,
): Promise<CommunicationSettings> {
  const { error } = await supabaseAdmin
    .from("communication_settings")
    .upsert(
      {
        id: 1,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  if (error) throw new Error(error.message);
  return getCommunicationSettings();
}
