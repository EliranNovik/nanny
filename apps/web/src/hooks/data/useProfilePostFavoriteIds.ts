import { useQuery } from "@tanstack/react-query";
import { fetchProfilePostFavoriteIds } from "@/lib/profilePostFavorites";
import { queryKeys } from "./keys";

export function useProfilePostFavoriteIds(userId?: string | null) {
  return useQuery({
    queryKey: queryKeys.profilePostSaves(userId ?? undefined),
    enabled: Boolean(userId),
    staleTime: 60 * 1000,
    queryFn: async () => fetchProfilePostFavoriteIds(userId!),
  });
}
