import { useEffect } from "react";
import { recordSessionStart } from "@/lib/sessionConversionAnalytics";
import {
  flushAnalyticsQueue,
  trackEngagementHeartbeat,
  trackEvent,
} from "@/lib/analytics";
import { useAuth } from "@/context/AuthContext";

/** Marks session start for time-to-first-action and engagement heartbeats. */
export function SessionAnalyticsInit() {
  const { user } = useAuth();

  useEffect(() => {
    recordSessionStart();
    trackEvent("session.start");
    trackEvent("app.open");
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    void trackEngagementHeartbeat();

    const onFocus = () => {
      void trackEngagementHeartbeat();
      trackEvent("app.focus");
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void trackEngagementHeartbeat();
      } else {
        void flushAnalyticsQueue();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(() => {
      void trackEngagementHeartbeat();
    }, 5 * 60_000);

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
      void flushAnalyticsQueue();
    };
  }, [user?.id]);

  return null;
}
