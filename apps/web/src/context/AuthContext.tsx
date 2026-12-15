import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { User, Session } from "@supabase/supabase-js";
import { getSupabaseSession, supabase } from "@/lib/supabase";
import { setSkipBrowserLocationPrompt } from "@/lib/location";
import { detectRegistrationDevice } from "@/lib/registrationDevice";

interface Profile {
  id: string;
  role: "client" | "freelancer" | "admin";
  is_admin?: boolean;
  full_name: string | null;
  city: string | null;
  city_place_id?: string | null;
  phone: string | null;
  photo_url: string | null;
  /** Set from profile / map onboarding (helpers search, jobs). */
  location_lat?: number | null;
  location_lng?: number | null;
  service_radius?: number | null;
  whatsapp_number_e164?: string | null;
  telegram_username?: string | null;
  share_whatsapp?: boolean;
  share_telegram?: boolean;
  /** Get Help: needed categories. Helper: services they offer. */
  categories?: string[];
  is_available_for_jobs?: boolean;
  /** New-request push alerts; null/undefined means on. */
  notify_new_requests?: boolean | null;
  average_rating?: number;
  total_ratings?: number;
  kyc_status?: string | null;
  kyc_session_id?: string | null;
  kyc_verified_at?: string | null;
  is_verified?: boolean | null;
  legal_terms_version?: string | null;
  legal_terms_accepted_at?: string | null;
  privacy_version?: string | null;
  privacy_accepted_at?: string | null;
  age_18_confirmed_at?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  /** True once we know whether the current session has a profile (or there is no user). */
  profileResolved: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Set profile immediately after signup (avoids waiting on a refetch). */
  applyProfile: (profile: Profile) => void;
}

const AUTH_CONTEXT_KEY = "__tebnuAuthContext";

function createAuthContext() {
  return createContext<AuthContextType | null>(null);
}

/** Keep a single context identity across Vite Fast Refresh so useAuth does not throw. */
const AuthContext =
  (typeof globalThis !== "undefined" &&
    ((globalThis as typeof globalThis & {
      [AUTH_CONTEXT_KEY]?: React.Context<AuthContextType | null>;
    })[AUTH_CONTEXT_KEY] ??= createAuthContext())) ||
  createAuthContext();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileResolved, setProfileResolved] = useState(false);
  const fetchingProfileRef = React.useRef<string | null>(null);
  const profileUserIdRef = React.useRef<string | null>(null);
  const profileDataRef = React.useRef<Profile | null>(null);

  // Keep profileDataRef in sync with profile state so closures can read current value
  // Keep profileDataRef in sync with profile state so closures can read current value
  const setProfileWithRef = (p: Profile | null) => {
    // SECURITY: Never overwrite a profile that has specialized fields (whatsapp, telegram, categories)
    // with one that doesn't, unless the new object is null (signing out).
    if (p && profileDataRef.current && profileDataRef.current.id === p.id) {
      const currentIsFull =
        !!profileDataRef.current.whatsapp_number_e164 ||
        !!profileDataRef.current.telegram_username ||
        (profileDataRef.current.categories?.length || 0) > 0;
      const newIsFull =
        !!p.whatsapp_number_e164 ||
        !!p.telegram_username ||
        (p.categories?.length || 0) > 0;

      if (currentIsFull && !newIsFull) {
        console.warn(
          "[AuthContext] ⚠️ BLOCKING PROFILE DOWNGRADE: Attempted to overwrite full profile with partial data. Ignoring.",
        );
        return;
      }
    }

    profileDataRef.current = p;
    setProfile(p);
    setSkipBrowserLocationPrompt(Boolean(p?.is_admin));
  };

  async function fetchProfile(
    userId: string,
    forceRefresh: boolean = false,
  ): Promise<void> {
    // Prevent multiple simultaneous fetches for the same user
    if (fetchingProfileRef.current === userId) {
      console.log(
        "[AuthContext] Profile fetch already in progress for user",
        userId,
      );
      return;
    }
    // If profile for this user is already loaded, skip fetching (unless forced)
    if (
      !forceRefresh &&
      profileUserIdRef.current === userId &&
      profile !== null
    ) {
      console.log("[AuthContext] Profile already loaded for user", userId);
      setProfileResolved(true);
      return;
    }

    // Check if tab is visible - don't fetch if tab is hidden (user switched away)
    if (typeof document !== "undefined" && document.hidden) {
      console.log(
        "[AuthContext] Tab is hidden, deferring profile fetch until tab becomes visible",
      );
      return;
    }

    let lookupFinished = false;

    // Try to load from localStorage first as fallback
    const cachedProfileKey = `profile_${userId}`;
    const cachedProfile = localStorage.getItem(cachedProfileKey);
    if (cachedProfile) {
      try {
        const parsed = JSON.parse(cachedProfile);
        const hasRequiredFields =
          parsed.data &&
          "whatsapp_number_e164" in parsed.data &&
          "telegram_username" in parsed.data &&
          "categories" in parsed.data;

        // If it's valid, not too old, and has all fields, we can serve it and do background refresh
        if (
          parsed.timestamp &&
          Date.now() - parsed.timestamp < 5 * 60 * 1000 &&
          hasRequiredFields
        ) {
          console.log(
            "[AuthContext] Using cached profile (age:",
            Math.round((Date.now() - parsed.timestamp) / 1000),
            "s)",
          );
          setProfileWithRef(parsed.data);
          profileUserIdRef.current = userId;

          // Still try to fetch fresh data in background, but don't block
          fetchingProfileRef.current = userId;
          (async () => {
            try {
              const { data: freshData, error } = await supabase
                .from("profiles")
                .select("*")
                .eq("id", userId)
                .maybeSingle();

              if (
                !error &&
                freshData &&
                fetchingProfileRef.current === userId
              ) {
                console.log("[AuthContext] Background refresh successful", {
                  whatsapp: freshData.whatsapp_number_e164,
                  telegram: freshData.telegram_username,
                  categories: freshData.categories?.length || 0,
                });
                setProfileWithRef(freshData);
                localStorage.setItem(
                  cachedProfileKey,
                  JSON.stringify({
                    data: freshData,
                    timestamp: Date.now(),
                  }),
                );
              }
            } catch (err) {
              console.warn("[AuthContext] Background refresh failed:", err);
            } finally {
              fetchingProfileRef.current = null;
            }
          })();
          lookupFinished = true;
          setProfileResolved(true);
          return; // Return early, served from cache
        } else {
          // Cache is either too old or missing fields.
          // Serve it as a temporary placeholder if it exists, but don't return early.
          // This ensures the UI has something while the main query runs.
          console.log(
            "[AuthContext] Cache is " +
              (!hasRequiredFields ? "outdated" : "old") +
              ", using as placeholder while fetching...",
          );
          setProfileWithRef(parsed.data);
          profileUserIdRef.current = userId;
          // Continue to synchronous fetch below...
        }
      } catch (e) {
        console.warn("[AuthContext] Failed to parse cached profile", e);
      }
    }

    fetchingProfileRef.current = userId;
    lookupFinished = true;
    console.log("[AuthContext] fetchProfile called", { userId });

    const startTime = Date.now();
    try {
      console.log("[AuthContext] Starting profile query...");
      console.log(
        "[AuthContext] Supabase URL:",
        import.meta.env.VITE_SUPABASE_URL?.substring(0, 30) + "...",
      );
      console.log("[AuthContext] User ID:", userId);

      // Verify Supabase client is configured
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      if (
        !supabaseUrl ||
        supabaseUrl.includes("your-project-id") ||
        supabaseUrl.includes("placeholder")
      ) {
        console.error("[AuthContext] Supabase not properly configured!");
        setProfileWithRef(null);
        return;
      }

      // Verify we have a valid session before querying
      // Add timeout to getSession call as it can hang
      console.log("[AuthContext] Getting session...");
      let currentSession = null;
      let sessionError = null;

      try {
        const sessionPromise = getSupabaseSession().catch((error) => ({
          data: { session: null },
          error,
        }));
        const sessionTimeout = new Promise<{
          data: { session: null };
          error: { message: string; code: string };
        }>((resolve) => {
          setTimeout(() => {
            resolve({
              data: { session: null },
              error: {
                message: "getSession timeout after 3 seconds",
                code: "TIMEOUT",
              },
            });
          }, 3000); // Increased to 3 seconds
        });

        const sessionResult = (await Promise.race([
          sessionPromise,
          sessionTimeout,
        ])) as any;
        currentSession = sessionResult?.data?.session;
        sessionError = sessionResult?.error;

        if (sessionError?.code === "TIMEOUT") {
          console.warn(
            "[AuthContext] ⚠️ getSession timed out - using cached session if available",
          );
          // Try to get session from localStorage directly
          try {
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
            if (supabaseUrl) {
              const projectRef = supabaseUrl.split("//")[1]?.split(".")[0];
              if (projectRef) {
                const storedSession = localStorage.getItem(
                  `sb-${projectRef}-auth-token`,
                );
                if (storedSession) {
                  const parsed = JSON.parse(storedSession);
                  if (parsed?.currentSession?.user?.id === userId) {
                    currentSession = parsed.currentSession;
                    console.log(
                      "[AuthContext] Using cached session from localStorage",
                    );
                    sessionError = null; // Clear error since we have cached session
                  }
                }
              }
            }
          } catch (e) {
            console.warn("[AuthContext] Failed to parse cached session", e);
          }
        }
      } catch (err: any) {
        console.error("[AuthContext] Exception getting session:", err);
        sessionError = err;
      }

      if (sessionError && !currentSession) {
        console.warn(
          "[AuthContext] Error getting session (but continuing with cached data if available):",
          sessionError.message || sessionError,
        );
        // Try to use cached profile instead
        const cachedProfileKey = `profile_${userId}`;
        const cachedProfile = localStorage.getItem(cachedProfileKey);
        if (cachedProfile) {
          try {
            const parsed = JSON.parse(cachedProfile);
            console.log(
              "[AuthContext] Using cached profile due to session error",
            );
            setProfileWithRef(parsed.data);
            profileUserIdRef.current = userId;
            return;
          } catch (e) {
            console.warn("[AuthContext] Failed to parse cached profile", e);
          }
        }
        // Don't set profile to null if we have a cached one - let it stay
        // Only return if we truly have no session and no cache
        if (!cachedProfile) {
          setProfileWithRef(null);
          return;
        }
      }

      if (!currentSession || !currentSession.user) {
        console.error(
          "[AuthContext] No valid session found, cannot fetch profile",
        );
        // Try cache
        const cachedProfileKey = `profile_${userId}`;
        const cachedProfile = localStorage.getItem(cachedProfileKey);
        if (cachedProfile) {
          try {
            const parsed = JSON.parse(cachedProfile);
            console.log("[AuthContext] Using cached profile - no session");
            setProfileWithRef(parsed.data);
            profileUserIdRef.current = userId;
            return;
          } catch (e) {
            console.warn("[AuthContext] Failed to parse cached profile", e);
          }
        }
        setProfileWithRef(null);
        return;
      }

      if (currentSession.user.id !== userId) {
        console.error(
          "[AuthContext] Session user ID doesn't match requested user ID",
        );
        setProfileWithRef(null);
        return;
      }

      // Verify access token is present
      if (!currentSession.access_token) {
        console.error("[AuthContext] No access token in session");
        setProfileWithRef(null);
        return;
      }

      console.log("[AuthContext] Session verified:", {
        userId: currentSession.user.id,
        hasAccessToken: !!currentSession.access_token,
        expiresAt: currentSession.expires_at,
      });

      // Add explicit timeout wrapper to prevent hanging queries
      // Use a shorter timeout (3 seconds) and simpler query first
      let queryAborted = false;
      let queryTimeoutId: ReturnType<typeof setTimeout> | null = null;

      console.log("[AuthContext] Creating query promise...");

      // Create timeout promise first (will resolve after 3 seconds)
      const timeoutPromise = new Promise<{
        data: null;
        error: { message: string; code: string };
      }>((resolve) => {
        queryTimeoutId = setTimeout(() => {
          console.error(
            "[AuthContext] ⚠️ TIMEOUT: Query timeout after 3 seconds - request is hanging",
          );
          console.error("[AuthContext] This usually indicates:");
          console.error("  1. Network connectivity issues");
          console.error("  2. Supabase project is paused or inactive");
          console.error("  3. RLS policies are blocking the query");
          console.error("  4. Database connection issues");
          console.error("[AuthContext] Current session:", {
            hasSession: !!currentSession,
            userId: currentSession?.user?.id,
            expiresAt: currentSession?.expires_at,
            accessToken: currentSession?.access_token ? "present" : "missing",
            tokenExpiry: currentSession?.expires_at
              ? new Date(currentSession.expires_at * 1000).toISOString()
              : "N/A",
          });
          queryAborted = true;
          resolve({
            data: null,
            error: {
              message: "Profile query timeout after 3 seconds",
              code: "TIMEOUT",
            },
          });
        }, 3000);
      });

      const queryPromise = (async () => {
        try {
          console.log("[AuthContext] Executing Supabase query...");
          const result = await supabase
            .from("profiles")
            .select("*")
            .eq("id", userId)
            .maybeSingle();

          console.log("[AuthContext] Query returned:", {
            hasData: !!result.data,
            hasError: !!result.error,
            errorCode: result.error?.code,
          });

          if (queryAborted) {
            console.log(
              "[AuthContext] Query was aborted, returning abort error",
            );
            return {
              data: null,
              error: { message: "Query aborted", code: "ABORTED" },
            };
          }
          return result;
        } catch (err: any) {
          console.error("[AuthContext] Query threw exception:", err);
          if (queryAborted) {
            return {
              data: null,
              error: { message: "Query aborted", code: "ABORTED" },
            };
          }
          throw err;
        }
      })();

      console.log("[AuthContext] Racing query and timeout promises...");
      const result = (await Promise.race([
        queryPromise,
        timeoutPromise,
      ])) as any;
      if (queryTimeoutId) clearTimeout(queryTimeoutId);
      const { data, error } = result;

      const duration = Date.now() - startTime;
      console.log("[AuthContext] Profile query completed in", duration, "ms");

      console.log("[AuthContext] fetchProfile result", {
        hasData: !!data,
        data,
        hasError: !!error,
        errorCode: error?.code,
        errorMessage: error?.message,
        errorDetails: error,
        duration,
        wasAborted: queryAborted,
      });

      // If query was aborted due to timeout, try to use cache
      if (
        queryAborted &&
        (error?.code === "TIMEOUT" || error?.code === "ABORTED")
      ) {
        console.warn(
          "[AuthContext] Query was aborted due to timeout, checking cache...",
        );
        const cachedProfileKey = `profile_${userId}`;
        const cachedProfile = localStorage.getItem(cachedProfileKey);
        if (cachedProfile) {
          try {
            const parsed = JSON.parse(cachedProfile);
            // Use cache even if old, better than nothing
            console.log("[AuthContext] ✅ Using cached profile due to timeout");
            setProfileWithRef(parsed.data);
            profileUserIdRef.current = userId;
            return;
          } catch (e) {
            console.warn("[AuthContext] Failed to parse cached profile", e);
          }
        } else {
          console.warn("[AuthContext] No cached profile available");
        }
      }

      if (error) {
        console.error("[AuthContext] Error fetching profile:", error);
        // If it's a timeout, try to use cached profile if available
        if (
          error.code === "TIMEOUT" ||
          error.code === "ABORTED" ||
          error.message?.includes("timeout")
        ) {
          console.error("[AuthContext] Query timed out - checking cache...");
          const cachedProfileKey = `profile_${userId}`;
          const cachedProfile = localStorage.getItem(cachedProfileKey);
          if (cachedProfile) {
            try {
              const parsed = JSON.parse(cachedProfile);
              // Use cache even if old, better than nothing
              console.log(
                "[AuthContext] ✅ Using stale cached profile due to timeout",
              );
              setProfileWithRef(parsed.data);
              profileUserIdRef.current = userId;
              return;
            } catch (e) {
              console.warn("[AuthContext] Failed to parse cached profile", e);
            }
          } else {
            console.warn(
              "[AuthContext] No cached profile available for timeout fallback",
            );
          }
        }
        // If it's a permission error, log it clearly
        if (
          error.code === "PGRST301" ||
          error.message?.includes("permission") ||
          error.message?.includes("policy")
        ) {
          console.error(
            "[AuthContext] RLS POLICY ERROR - Check your Supabase RLS policies for the profiles table!",
          );
          console.error("[AuthContext] Current auth state:", {
            hasSession: !!currentSession,
            userId: currentSession?.user?.id,
            authUid: currentSession?.user?.id,
          });
          // Try to use cached profile even on RLS error
          const cachedProfileKey = `profile_${userId}`;
          const cachedProfile = localStorage.getItem(cachedProfileKey);
          if (cachedProfile) {
            try {
              const parsed = JSON.parse(cachedProfile);
              console.log(
                "[AuthContext] Using cached profile due to RLS error",
              );
              setProfileWithRef(parsed.data);
              profileUserIdRef.current = userId;
              return;
            } catch (e) {
              console.warn("[AuthContext] Failed to parse cached profile", e);
            }
          }
        }
        setProfileWithRef(null);
        return;
      }

      // maybeSingle() returns { data: null, error: null } when no rows found
      if (!data) {
        console.log("[AuthContext] No profile found (new user)");
        profileUserIdRef.current = userId;
        setProfileWithRef(null);
        return;
      }

      setProfileWithRef(data);
      profileUserIdRef.current = userId; // Track which user's profile we have

      // Cache profile in localStorage
      try {
        localStorage.setItem(
          cachedProfileKey,
          JSON.stringify({
            data,
            timestamp: Date.now(),
          }),
        );
      } catch (e) {
        console.warn("[AuthContext] Failed to cache profile", e);
      }
    } catch (err: any) {
      const duration = Date.now() - startTime;
      console.error(
        "[AuthContext] Exception in fetchProfile after",
        duration,
        "ms",
        err,
      );
      console.error("[AuthContext] Exception details:", {
        message: err?.message,
        stack: err?.stack,
        name: err?.name,
      });

      // If it's a timeout, log network issue but don't fail completely
      if (err?.message?.includes("timeout")) {
        console.error(
          "[AuthContext] NETWORK TIMEOUT - The query is hanging. Check:",
        );
        console.error("  1. Browser Network tab - is the request being sent?");
        console.error("  2. Supabase dashboard - is the project active?");
        console.error("  3. RLS policies - are they blocking the query?");
        // Try one more time with a simpler query and verify session
        console.log("[AuthContext] Retrying with simpler query...");
        try {
          // Verify session is still valid
          const {
            data: { session: retrySession },
          } = await getSupabaseSession();
          if (
            !retrySession ||
            !retrySession.user ||
            retrySession.user.id !== userId
          ) {
            console.error("[AuthContext] Session invalid during retry");
            throw new Error("Invalid session");
          }

          const retryTimeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error("Retry timeout")), 3000);
          });

          // Try with full fields so we don't lose whatsapp/telegram/categories
          const retryQueryPromise = supabase
            .from("profiles")
            .select("*")
            .eq("id", userId)
            .maybeSingle();

          const { data: retryData, error: retryError } = await Promise.race([
            retryQueryPromise,
            retryTimeoutPromise,
          ]);

          if (!retryError && retryData) {
            console.log(
              "[AuthContext] Retry successful, got full profile data",
            );
            // Only overwrite if we don't already have a more complete profile loaded
            const alreadyHasFullProfile =
              profileDataRef.current &&
              profileDataRef.current.id === userId &&
              "whatsapp_number_e164" in profileDataRef.current;
            if (!alreadyHasFullProfile) {
              setProfileWithRef(retryData as any);
              profileUserIdRef.current = userId;
              // Cache the full profile
              try {
                localStorage.setItem(
                  cachedProfileKey,
                  JSON.stringify({
                    data: retryData,
                    timestamp: Date.now(),
                  }),
                );
              } catch (e) {
                console.warn("[AuthContext] Failed to cache retry profile", e);
              }
            } else {
              console.log(
                "[AuthContext] Full profile already set by concurrent fetch, skipping retry overwrite",
              );
            }
            return;
          } else if (retryError) {
            console.error("[AuthContext] Retry query error:", retryError);
          }
        } catch (retryErr) {
          console.error("[AuthContext] Retry also failed:", retryErr);
        }
        // Set profile to null so user can proceed to onboarding
        setProfileWithRef(null);
        profileUserIdRef.current = null;
      } else {
        setProfileWithRef(null);
        profileUserIdRef.current = null;
      }
    } finally {
      fetchingProfileRef.current = null;
      if (lookupFinished) {
        setProfileResolved(true);
      }
    }
  }

  async function refreshProfile() {
    if (user) {
      await fetchProfile(user.id, true); // Force refresh when explicitly called
    }
  }

  function applyProfile(next: Profile) {
    fetchingProfileRef.current = null;
    setProfileWithRef(next);
    profileUserIdRef.current = next.id;
    setProfileResolved(true);
    try {
      localStorage.setItem(
        `profile_${next.id}`,
        JSON.stringify({ data: next, timestamp: Date.now() }),
      );
    } catch {
      // quota / private mode
    }
  }

  useEffect(() => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    if (!supabaseUrl || supabaseUrl.includes("your-project-id")) {
      console.error("⚠️ Supabase not configured. Please update apps/web/.env");
      setLoading(false);
      return;
    }

    let mounted = true;
    let timeoutId: NodeJS.Timeout | null = null;
    let isTabVisible = true;
    let lastProfileFetchTime = 0;
    let lastAuthEventTime = 0;
    let tabJustBecameVisible = false;
    let tabVisibilityChangeTime = 0;
    const MIN_PROFILE_FETCH_INTERVAL = 30000; // Don't fetch profile more than once per 30 seconds
    const MIN_AUTH_EVENT_INTERVAL = 5000; // Ignore auth events within 5 seconds of each other
    const TAB_VISIBILITY_GRACE_PERIOD = 10000; // Ignore auth events for 10 seconds after tab becomes visible

    // Handle page visibility changes (tab switching)
    const handleVisibilityChange = () => {
      const wasVisible = isTabVisible;
      isTabVisible = !document.hidden;

      if (!wasVisible && isTabVisible) {
        // Tab just became visible - set flag to prevent unnecessary refetches
        tabJustBecameVisible = true;
        tabVisibilityChangeTime = Date.now();
        console.log("[AuthContext] Tab became visible, setting grace period");

        // Clear the flag after grace period
        setTimeout(() => {
          tabJustBecameVisible = false;
        }, TAB_VISIBILITY_GRACE_PERIOD);
      } else if (wasVisible && !isTabVisible) {
        // Tab became hidden - clear the flag
        tabJustBecameVisible = false;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Safety timeout - always stop loading after 8 seconds max (matching query timeout)
    // This ensures UI doesn't hang if profile fetch fails
    const setSafetyTimeout = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        if (mounted) {
          console.warn(
            "[AuthContext] Safety timeout - forcing loading to false after 8 seconds",
          );
          console.warn(
            "[AuthContext] If profile fetch is still pending, user can proceed to onboarding",
          );
          setLoading(false);
          setProfileResolved(true);
          // If profile is still null after timeout, that's okay - user can go to onboarding
        }
      }, 8000);
    };

    setSafetyTimeout();

    async function initializeAuth() {
      console.log("[AuthContext] Initializing, getting session...");

      try {
        const {
          data: { session },
          error,
        } = await getSupabaseSession();

        console.log("[AuthContext] getSession result", {
          hasSession: !!session,
          hasUser: !!session?.user,
          userId: session?.user?.id,
          hasError: !!error,
        });

        if (!mounted) return;

        if (error) {
          console.error("[AuthContext] Error getting session:", error);
          if (mounted) {
            if (timeoutId) clearTimeout(timeoutId);
            setProfileResolved(true);
            setLoading(false);
          }
          return;
        }

        setSession(session);
        setUser(session?.user ?? null);

        try {
          if (session?.user) {
            // Check if we already have a cached profile for this user
            const cachedProfileKey = `profile_${session.user.id}`;
            const cachedProfile = localStorage.getItem(cachedProfileKey);
            if (cachedProfile) {
              try {
                const parsed = JSON.parse(cachedProfile);
                // Check if cache is less than 5 minutes old
                if (
                  parsed.timestamp &&
                  Date.now() - parsed.timestamp < 5 * 60 * 1000
                ) {
                  console.log(
                    "[AuthContext] Using cached profile on init (age:",
                    Math.round((Date.now() - parsed.timestamp) / 1000),
                    "s)",
                  );
                  setProfileWithRef(parsed.data);
                  profileUserIdRef.current = session.user.id;
                  setProfileResolved(true);
                  lastProfileFetchTime = Date.now();
                  // Still try to fetch fresh data in background, but don't block
                  fetchProfile(session.user.id).catch((err) => {
                    console.warn(
                      "[AuthContext] Background profile refresh failed:",
                      err,
                    );
                  });
                } else {
                  console.log("[AuthContext] User found, fetching profile...");
                  await fetchProfile(session.user.id);
                }
              } catch (e) {
                console.warn(
                  "[AuthContext] Failed to parse cached profile, fetching fresh:",
                  e,
                );
                await fetchProfile(session.user.id);
              }
            } else {
              console.log("[AuthContext] User found, fetching profile...");
              await fetchProfile(session.user.id);
            }
          } else {
            console.log("[AuthContext] No user in session");
            setProfileWithRef(null);
            profileUserIdRef.current = null;
            setProfileResolved(true);
          }
        } catch (err) {
          console.error("[AuthContext] Error in initializeAuth:", err);
          setProfileWithRef(null);
          setProfileResolved(true);
        } finally {
          if (mounted) {
            if (timeoutId) clearTimeout(timeoutId);
            setLoading(false);
            console.log(
              "[AuthContext] Initialization complete, loading set to false",
            );
          }
        }
      } catch (err) {
        console.error("[AuthContext] Failed to get session:", err);
        if (mounted) {
          if (timeoutId) clearTimeout(timeoutId);
          setProfileResolved(true);
          setLoading(false);
        }
      }
    }

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Skip INITIAL_SESSION - already handled by getSession()
      if (event === "INITIAL_SESSION") {
        console.log("[AuthContext] Skipping INITIAL_SESSION event");
        return;
      }

      // Rate limit auth events - ignore if too frequent (prevents spam when switching tabs)
      const timeSinceLastAuthEvent = Date.now() - lastAuthEventTime;
      if (
        timeSinceLastAuthEvent < MIN_AUTH_EVENT_INTERVAL &&
        event !== "SIGNED_OUT"
      ) {
        console.log("[AuthContext] Auth event too frequent, ignoring:", event);
        return;
      }

      // If tab just became visible and we have a profile, ignore SIGNED_IN events (they're just from tab visibility)
      if (
        tabJustBecameVisible &&
        event === "SIGNED_IN" &&
        session?.user &&
        profileUserIdRef.current === session.user.id
      ) {
        const timeSinceTabVisible = Date.now() - tabVisibilityChangeTime;
        if (timeSinceTabVisible < TAB_VISIBILITY_GRACE_PERIOD) {
          console.log(
            "[AuthContext] Tab just became visible, ignoring SIGNED_IN event (likely from visibility change)",
          );
          if (mounted) {
            setSession(session);
            setUser(session.user);
          }
          return;
        }
      }

      lastAuthEventTime = Date.now();

      // Skip TOKEN_REFRESHED events if profile is already loaded - these happen frequently
      // and don't require re-fetching the profile
      if (event === "TOKEN_REFRESHED") {
        console.log("[AuthContext] Token refreshed, keeping existing profile");
        if (mounted) {
          setSession(session);
          setUser(session?.user ?? null);
          // Don't set loading or refetch profile for token refresh
        }
        return;
      }

      // Skip SIGNED_IN events if we already resolved this user, including a new account with no profile yet.
      // This prevents refetching when the tab becomes visible again.
      if (
        event === "SIGNED_IN" &&
        session?.user &&
        profileUserIdRef.current === session.user.id &&
        (!profile || profile.id === session.user.id)
      ) {
        const timeSinceLastFetch = Date.now() - lastProfileFetchTime;
        // Only skip if profile was fetched recently (within last 30 seconds)
        if (timeSinceLastFetch < MIN_PROFILE_FETCH_INTERVAL) {
          console.log(
            "[AuthContext] Already signed in with same user and recent profile, skipping refetch",
          );
          if (mounted) {
            setSession(session);
            setUser(session.user);
            // Don't set loading or refetch profile
          }
          return;
        }
      }

      // Don't process auth events if tab is hidden (user switched away)
      if (
        typeof document !== "undefined" &&
        document.hidden &&
        event !== "SIGNED_OUT"
      ) {
        console.log(
          "[AuthContext] Tab is hidden, deferring auth event:",
          event,
        );
        if (mounted) {
          // Still update session/user but don't fetch profile
          setSession(session);
          setUser(session?.user ?? null);
        }
        return;
      }

      console.log("[AuthContext] Auth state changed", {
        event,
        hasSession: !!session,
        hasUser: !!session?.user,
        userId: session?.user?.id,
        isTabVisible: !document.hidden,
      });

      if (!mounted) return;

      // Check if we recently fetched profile - prevent rapid refetches
      const timeSinceLastFetch = Date.now() - lastProfileFetchTime;
      const shouldSkipFetch =
        timeSinceLastFetch < MIN_PROFILE_FETCH_INTERVAL &&
        profile &&
        session?.user &&
        profile.id === session.user.id &&
        profileUserIdRef.current === session.user.id;

      // Also skip if tab just became visible (grace period)
      const shouldSkipDueToVisibility =
        tabJustBecameVisible &&
        profile &&
        session?.user &&
        profile.id === session.user.id &&
        Date.now() - tabVisibilityChangeTime < TAB_VISIBILITY_GRACE_PERIOD;

      if (
        (shouldSkipFetch || shouldSkipDueToVisibility) &&
        event !== "SIGNED_OUT"
      ) {
        console.log(
          "[AuthContext] Skipping refetch - profile recently fetched or tab just became visible. Event:",
          event,
        );
        if (mounted) {
          setSession(session);
          setUser(session?.user ?? null);
        }
        return;
      }

      const profileResolvedForSession =
        !!session?.user &&
        profileUserIdRef.current === session.user.id &&
        (!profile || profile.id === session.user.id);

      // Only set loading if we actually need to fetch profile
      const needsProfileFetch = !!session?.user && !profileResolvedForSession;

      if (needsProfileFetch && !shouldSkipFetch && !shouldSkipDueToVisibility) {
        setLoading(true);
        setProfileResolved(false);
      }

      setSession(session);
      setUser(session?.user ?? null);

      try {
        if (session?.user) {
          // Only fetch profile if we don't already have it for this user
          // AND if we're not already fetching it
          // AND if tab is visible
          // AND if we're not in the visibility grace period
          if (
            !shouldSkipFetch &&
            !shouldSkipDueToVisibility &&
            session?.user &&
            !profileResolvedForSession
          ) {
            // Check if fetch is already in progress
            if (fetchingProfileRef.current !== session.user.id) {
              const hasProfileForSession =
                profile &&
                profile.id === session.user.id &&
                profileUserIdRef.current === session.user.id;
              const blockedByHiddenTab =
                typeof document !== "undefined" && document.hidden;
              // Grace period only defers refetch when we already have this user's profile.
              const blockedByVisibilityGrace =
                tabJustBecameVisible && hasProfileForSession;

              if (!blockedByHiddenTab && !blockedByVisibilityGrace) {
                console.log(
                  "[AuthContext] User in new session, fetching profile...",
                );
                lastProfileFetchTime = Date.now();
                await fetchProfile(session.user.id);
              } else if (blockedByHiddenTab) {
                console.log(
                  "[AuthContext] Tab is hidden, deferring profile fetch",
                );
              } else {
                console.log(
                  "[AuthContext] Tab visibility grace period, skipping profile refetch",
                );
              }
            } else {
              console.log(
                "[AuthContext] Profile fetch already in progress, skipping",
              );
            }
          } else {
            console.log(
              "[AuthContext] Profile already loaded for this user, skipping fetch",
            );
          }
        } else {
          console.log("[AuthContext] No user in new session, clearing profile");
          setProfileWithRef(null);
          profileUserIdRef.current = null;
          setProfileResolved(true);
        }
      } catch (err) {
        console.error("[AuthContext] Error in onAuthStateChange handler:", err);
        setProfileWithRef(null);
        profileUserIdRef.current = null;
      } finally {
        // Only set loading to false if we set it to true
        if (
          mounted &&
          needsProfileFetch &&
          !shouldSkipFetch &&
          !shouldSkipDueToVisibility
        ) {
          if (timeoutId) clearTimeout(timeoutId);
          setLoading(false);
          console.log(
            "[AuthContext] Auth state change handler complete, loading set to false",
          );
        }
      }
    });

    return () => {
      mounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string) {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      return { error: error as Error | null };
    } catch (err) {
      return { error: err as Error };
    }
  }

  async function signUp(email: string, password: string) {
    try {
      const redirect =
        typeof window !== "undefined"
          ? `${window.location.origin}/login`
          : undefined;
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: redirect ? { emailRedirectTo: redirect } : undefined,
      });
      return { error: error as Error | null };
    } catch (err) {
      return { error: err as Error };
    }
  }

  async function signOut() {
    console.log("[AuthContext] Signing out...");
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("[AuthContext] Supabase signOut error (ignoring):", err);
    }
    
    // Manually clear all state immediately to prevent race conditions or loops
    setUser(null);
    setSession(null);
    setProfileWithRef(null);
    profileUserIdRef.current = null;
    setProfileResolved(true);
    
    // Clear all profile cache from localStorage
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith("profile_")) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
      console.log("[AuthContext] Local profile cache cleared");
    } catch (e) {
      console.warn("[AuthContext] Failed to clear localStorage during sign out", e);
    }
  }

  const lastSyncedDeviceRef = React.useRef<string>("");

  useEffect(() => {
    if (!user?.id) {
      lastSyncedDeviceRef.current = "";
      return;
    }
    const device = detectRegistrationDevice();
    const syncKey = `${user.id}:${device}`;
    if (lastSyncedDeviceRef.current === syncKey) return;
    lastSyncedDeviceRef.current = syncKey;
    if (user.user_metadata?.last_active_device === device) return;
    void supabase.auth
      .updateUser({ data: { last_active_device: device } })
      .catch(() => {});
  }, [user?.id, user?.user_metadata?.last_active_device]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        profileResolved,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        applyProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
