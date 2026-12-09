import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { fetchRecentJobAddresses } from "@/lib/recentJobAddresses";
import { queryKeys } from "./keys";

export function useRecentJobAddresses(citiesOnly = false) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.recentJobAddresses(user?.id, citiesOnly),
    queryFn: () => fetchRecentJobAddresses({ citiesOnly }),
    enabled: Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
  });
}
