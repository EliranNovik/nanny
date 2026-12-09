import { supabase } from "@/lib/supabase";

export async function fetchUserHasPostedListings(userId: string): Promise<boolean> {
  const [posts, jobs] = await Promise.all([
    supabase
      .from("profile_posts")
      .select("id", { count: "exact", head: true })
      .eq("author_id", userId)
      .limit(1),
    supabase
      .from("job_requests")
      .select("id", { count: "exact", head: true })
      .eq("client_id", userId)
      .limit(1),
  ]);
  return (posts.count ?? 0) > 0 || (jobs.count ?? 0) > 0;
}
