import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/data/keys";
import { fetchProfilePostCore } from "@/lib/fetchProfilePostById";
import { parseProfilePostShareId } from "@/lib/profilePostShare";

/** Start the post row before the detail page mounts, so the card is not waiting on navigation. */
export function warmProfilePostDetail(queryClient: QueryClient, postId: string) {
  const id = parseProfilePostShareId(postId) ?? postId.trim();
  if (!id) return;
  void queryClient.prefetchQuery({
    queryKey: queryKeys.profilePostCore(id),
    queryFn: () => fetchProfilePostCore(id),
    staleTime: 60_000,
  });
}
