import { supabase } from "@/lib/supabase";

export async function fetchProfilePostFavoriteIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("profile_post_favorites")
    .select("post_id")
    .eq("user_id", userId);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.post_id as string));
}

export async function toggleProfilePostFavorite(
  userId: string,
  postId: string,
  currentlySaved: boolean,
): Promise<void> {
  if (currentlySaved) {
    const { error } = await supabase
      .from("profile_post_favorites")
      .delete()
      .eq("user_id", userId)
      .eq("post_id", postId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from("profile_post_favorites").insert({
    user_id: userId,
    post_id: postId,
  });
  if (error) throw error;
}
