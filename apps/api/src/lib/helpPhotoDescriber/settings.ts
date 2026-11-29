import { supabaseAdmin } from "../../supabase";

export type HelpPhotoDescriberSettings = {
  enabled: boolean;
  maxUsesPerUser: number;
};

const DEFAULTS: HelpPhotoDescriberSettings = {
  enabled: true,
  maxUsesPerUser: 5,
};

let cached: { at: number; value: HelpPhotoDescriberSettings } | null = null;
const CACHE_MS = 30_000;

/** Admin-tunable settings. Falls back to defaults when the table is missing. */
export async function loadHelpPhotoDescriberSettings(): Promise<HelpPhotoDescriberSettings> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.value;

  const { data, error } = await supabaseAdmin
    .from("help_photo_describer_settings")
    .select("enabled, max_uses_per_user")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    cached = { at: now, value: DEFAULTS };
    return DEFAULTS;
  }

  const value: HelpPhotoDescriberSettings = {
    enabled: data.enabled !== false,
    maxUsesPerUser:
      typeof data.max_uses_per_user === "number" && data.max_uses_per_user >= 0
        ? Math.min(500, Math.floor(data.max_uses_per_user))
        : DEFAULTS.maxUsesPerUser,
  };
  cached = { at: now, value };
  return value;
}

export function clearHelpPhotoDescriberSettingsCache(): void {
  cached = null;
}

export async function countHelpPhotoDescriberUses(userId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("help_photo_describer_uses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (error) {
    console.error("[HelpPhotoDescriber] Could not count uses:", error.message);
    return 0;
  }
  return count ?? 0;
}

export async function recordHelpPhotoDescriberUse(
  userId: string,
  category: string,
): Promise<void> {
  const { error } = await supabaseAdmin.from("help_photo_describer_uses").insert({
    user_id: userId,
    category: category.slice(0, 80),
  });
  if (error) {
    console.error("[HelpPhotoDescriber] Could not record use:", error.message);
  }
}
