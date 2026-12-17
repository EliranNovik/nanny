import { supabaseAdmin } from "../../../supabase";

export type RecipientTemplateParams = {
  name: string;
  first_name: string;
  full_name: string;
  email: string;
  city: string;
  role: string;
  categories: string;
};

function escapeHtmlValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRoleLabel(role: unknown): string {
  const normalized = String(role ?? "").trim().toLowerCase();
  if (normalized === "freelancer") return "Helper";
  if (normalized === "client") return "Help Seeker";
  return "";
}

/**
 * Loads user-specific template variables for an email recipient from `profiles` and auth email.
 */
export async function loadRecipientTemplateParams(
  userId: string,
  email: string,
): Promise<RecipientTemplateParams> {
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("full_name, city, role, categories")
    .eq("id", userId)
    .maybeSingle();

  const fullName = String(profile?.full_name ?? "").trim();
  const firstName = fullName ? fullName.split(/\s+/)[0] : "";
  const name = firstName || fullName || "there";
  const city = String(profile?.city ?? "").trim();
  const role = formatRoleLabel(profile?.role);
  const categories = Array.isArray(profile?.categories)
    ? profile.categories
        .map((c) => String(c ?? "").trim())
        .filter(Boolean)
        .join(", ")
    : "";

  return {
    name,
    first_name: name,
    full_name: fullName || name,
    email: String(email ?? "").trim(),
    city,
    role,
    categories,
  };
}

/**
 * Replaces `{{param}}` placeholders in an email subject, HTML body, or plain-text body.
 */
export function interpolateEmailParams(
  input: string,
  params: RecipientTemplateParams,
  opts?: { escapeHtml?: boolean },
): string {
  if (!input || !input.includes("{{")) return input;
  const record = params as Record<string, string>;
  return input.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    if (!(key in record)) return match;
    const val = record[key] ?? "";
    return opts?.escapeHtml ? escapeHtmlValue(val) : val;
  });
}
