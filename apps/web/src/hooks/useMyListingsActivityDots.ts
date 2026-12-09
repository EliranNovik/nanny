import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  MY_LISTINGS_SEEN_EVENT,
  fetchMyListingsActivityDots,
  type MyListingsActivityDots,
} from "@/lib/myListingsActivity";

const EMPTY: MyListingsActivityDots = { requests: false, offers: false };

export function useMyListingsActivityDots() {
  const { user } = useAuth();
  const [dots, setDots] = useState<MyListingsActivityDots>(EMPTY);

  const refresh = useCallback(() => {
    if (!user?.id) {
      setDots(EMPTY);
      return;
    }
    void fetchMyListingsActivityDots(user.id)
      .then(setDots)
      .catch((error) => {
        console.warn("[useMyListingsActivityDots]", error);
      });
  }, [user?.id]);

  useEffect(() => {
    refresh();
    if (!user?.id) return;

    const onSeen = () => refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener(MY_LISTINGS_SEEN_EVENT, onSeen);
    document.addEventListener("visibilitychange", onVisible);

    const channel = supabase
      .channel(`my-listings-activity:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "job_confirmations" },
        () => refresh(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "job_request_comments" },
        () => refresh(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "profile_post_comments" },
        () => refresh(),
      )
      .subscribe();

    return () => {
      window.removeEventListener(MY_LISTINGS_SEEN_EVENT, onSeen);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [refresh, user?.id]);

  return dots;
}
