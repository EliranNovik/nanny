import { supabaseAdmin } from "../../supabase";

export async function applyEngagementUnsubscribe(opts: {
  userId: string;
  email: string;
  source?: string;
}): Promise<{ alreadyUnsubscribed: boolean }> {
  const email = opts.email.trim().toLowerCase();
  const userId = opts.userId;

  const { data: existing } = await supabaseAdmin
    .from("communication_suppressions")
    .select("id, reason")
    .ilike("email", email)
    .maybeSingle();

  const alreadyUnsubscribed = existing?.reason === "unsubscribe";

  if (existing) {
    await supabaseAdmin
      .from("communication_suppressions")
      .update({
        user_id: userId,
        reason: "unsubscribe",
        details: {
          source: opts.source || "email_footer",
          at: new Date().toISOString(),
          previous_reason: existing.reason,
        },
      })
      .eq("id", existing.id);
  } else {
    await supabaseAdmin.from("communication_suppressions").insert({
      user_id: userId,
      email,
      reason: "unsubscribe",
      details: {
        source: opts.source || "email_footer",
        at: new Date().toISOString(),
      },
    });
  }

  await supabaseAdmin.from("communication_preferences").upsert(
    {
      user_id: userId,
      product_email_opt_in: false,
      marketing_email_opt_in: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  await supabaseAdmin
    .from("engagement_enrollments")
    .update({
      status: "cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("status", "active");

  await supabaseAdmin
    .from("communication_jobs")
    .update({
      status: "cancelled",
      last_error: "unsubscribed",
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .in("status", ["pending", "postponed", "claimed"]);

  return { alreadyUnsubscribed };
}
