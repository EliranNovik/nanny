import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export function isUserEmailConfirmed(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.email_confirmed_at || user.confirmed_at) return true;
  const provider = user.app_metadata?.provider;
  if (provider === "google" || provider === "apple") return true;
  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.some((p) => p === "google" || p === "apple")) {
    return true;
  }
  return false;
}

export async function resendSignupConfirmation(email: string) {
  return supabase.auth.resend({ type: "signup", email: email.trim() });
}
