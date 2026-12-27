import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  guestSiteHeaderChromeProps,
  LandingSiteHeader,
} from "@/components/LandingSiteHeader";
import { AppBootSplashLogo } from "@/components/AppBootSplash";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { GoogleIcon } from "@/components/BrandIcons";
import {
  commitPendingProfile,
  readPendingProfile,
} from "@/lib/pendingProfile";
import { needsKycVerification, roleHomePath } from "@/lib/kyc";
import { consumePendingGuestPostResume } from "@/lib/pendingGuestPostResume";
import {
  hasPendingLegalAcceptance,
  markPendingLegalAcceptance,
  recordLegalAcceptance,
} from "@/lib/legalAcceptance";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MAGIC_LINK_PASSWORD_PROMPT_KEY } from "@/components/MagicLinkPasswordPrompt";
import { usePageSeo } from "@/lib/seo";

export default function LoginPage({ oauthCallback = false }: { oauthCallback?: boolean }) {
  const { t } = useTranslation();
  usePageSeo({
    title: "Sign in",
    description: "Sign in or create your Tebnu account.",
    path: "/login",
    noindex: true,
  });
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
  const [magicLoading, setMagicLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [pendingProfileResolved, setPendingProfileResolved] = useState(false);
  const [pendingProfileCommitted, setPendingProfileCommitted] = useState(false);
  const {
    signIn,
    signUp,
    user,
    profile,
    loading: authLoading,
    profileResolved,
    refreshProfile,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Check if signup mode should be enabled or magic-link password prompt requested
  useEffect(() => {
    const signupParam = searchParams.get("signup");
    if (signupParam === "true" && !isSignUp) {
      setIsSignUp(true);
    }
    if (
      searchParams.get("reset_password") === "1" ||
      (typeof window !== "undefined" && window.location.hash.includes("type=magiclink"))
    ) {
      try {
        sessionStorage.setItem(MAGIC_LINK_PASSWORD_PROMPT_KEY, "1");
      } catch {
        // Ignore storage errors
      }
    }
  }, [searchParams, isSignUp]);

  useEffect(() => {
    if (!user) {
      setPendingProfileResolved(false);
      setPendingProfileCommitted(false);
    }
  }, [user]);

  // Commit pending profile after email confirmation (legacy /login redirect links)
  useEffect(() => {
    async function handlePendingProfile() {
      if (!user || profile || authLoading) return;

      const pending = readPendingProfile();
      if (!pending) {
        setPendingProfileResolved(true);
        return;
      }

      console.log("[LoginPage] Found pending profile, creating...", pending);
      const result = await commitPendingProfile(user.id);
      if (!result.ok) {
        console.error("[LoginPage] Error creating profile", result.error);
        setPendingProfileResolved(true);
        return;
      }

      await refreshProfile();
      setPendingProfileCommitted(true);
      setPendingProfileResolved(true);
    }

    if (user && !profile && !authLoading) {
      handlePendingProfile();
    }
  }, [user, profile, authLoading, refreshProfile]);

  useEffect(() => {
    if (!user || !profile || !hasPendingLegalAcceptance()) return;
    void recordLegalAcceptance(user.id).then((ok) => {
      if (ok) void refreshProfile();
    });
  }, [user, profile, refreshProfile]);

  // Redirect if already logged in (wait for auth + pending profile handling)
  useEffect(() => {
    console.log("[LoginPage] useEffect triggered", {
      authLoading,
      hasUser: !!user,
      profile,
      pendingProfileResolved,
    });

    if (!authLoading && user && profileResolved && (profile || pendingProfileResolved)) {
      console.log("[LoginPage] Ready to redirect", { profile });
      if (pendingProfileCommitted) {
        const afterSignup = needsKycVerification(profile)
          ? "/onboarding/verify"
          : consumePendingGuestPostResume() ??
            (profile ? roleHomePath(profile.role) : "/client/home");
        console.log("[LoginPage] Redirecting after pending profile commit", afterSignup);
        navigate(afterSignup, { replace: true });
        return;
      }

      const redirectParam = searchParams.get("redirect");
      const roleParam = searchParams.get("role");

      if (redirectParam) {
        const redirectUrl = roleParam
          ? `${redirectParam}?role=${roleParam}`
          : redirectParam;
        console.log("[LoginPage] Redirecting to", redirectUrl);
        navigate(redirectUrl, { replace: true });
        } else if (profile) {
          const resumeTarget = consumePendingGuestPostResume();
          if (resumeTarget) {
            navigate(resumeTarget, { replace: true });
            return;
          }
          if (profile.role === "client") {
            console.log("[LoginPage] Redirecting to /client/home (client)");
            navigate("/client/home", { replace: true });
          } else {
            console.log("[LoginPage] Redirecting to /freelancer/home");
            navigate("/freelancer/home", { replace: true });
          }
        } else {
        console.log("[LoginPage] Redirecting to /onboarding (no profile)");
        const redirectUrl = roleParam
          ? `/onboarding?role=${roleParam}`
          : "/onboarding";
        navigate(redirectUrl, { replace: true });
      }
    }
  }, [
    user,
    profile,
    authLoading,
    profileResolved,
    pendingProfileResolved,
    pendingProfileCommitted,
    navigate,
    searchParams,
  ]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isSignUp && !agreeTerms) {
      setError(t("legalAcceptance.required"));
      return;
    }
    if (isSignUp && password !== confirmPassword) {
      setError(t("onboarding.errors.passwordMismatch", { defaultValue: "Passwords don't match" }));
      return;
    }
    setLoading(true);
    console.log("[LoginPage] handleSubmit called", { isSignUp, email });

    if (isSignUp) markPendingLegalAcceptance();
    const { error } = isSignUp
      ? await signUp(email, password)
      : await signIn(email, password);

    console.log("[LoginPage] Auth result", {
      error: error?.message,
      hasError: !!error,
    });

    if (error) {
      // Check for CORS/network errors
      const errorMessage = error.message || String(error);
      if (
        errorMessage.includes("NetworkError") ||
        errorMessage.includes("CORS") ||
        errorMessage.includes("fetch") ||
        errorMessage.includes("Failed to fetch")
      ) {
        setError(
          "Cannot connect to Supabase. This usually means:\n\n" +
            "1. Your Supabase project is paused (free tier pauses after 7 days)\n" +
            "   → Go to https://supabase.com/dashboard and restore your project\n\n" +
            "2. Network connectivity issues\n" +
            "   → Check your internet connection\n\n" +
            "3. Browser extension blocking requests\n" +
            "   → Try disabling ad blockers or privacy extensions",
        );
      } else {
        setError(errorMessage);
      }
      setLoading(false);
      return;
    }

    console.log("[LoginPage] Auth successful, waiting for profile to load...");
    // Wait a moment for auth state to update, then redirect will happen via useEffect
    // Don't navigate here - let the useEffect handle it based on profile state
    setLoading(false);
  }

  async function handleSendMagicLink() {
    const targetEmail = email.trim();
    setError("");
    setMagicLinkSentTo(null);
    if (!targetEmail) {
      setError(
        t("login.forgotPasswordEnterEmail", {
          defaultValue: "Enter your email address above first, then click Forgot password.",
        }),
      );
      return;
    }
    setMagicLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?reset_password=1`,
          shouldCreateUser: false,
        },
      });
      if (otpError) {
        setError(otpError.message);
      } else {
        setMagicLinkSentTo(targetEmail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send magic link.");
    } finally {
      setMagicLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError("");
    if (isSignUp && !agreeTerms) {
      setError(t("legalAcceptance.required"));
      return;
    }
    if (isSignUp) markPendingLegalAcceptance();
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  // OAuth / email-link return: wait for Supabase to read tokens from the URL hash.
  if (oauthCallback || window.location.hash.includes("access_token=")) {
    if (authLoading || !user) {
      return (
        <div className="min-h-screen bg-slate-50/50 dark:bg-background flex flex-col">
          <LandingSiteHeader {...guestSiteHeaderChromeProps} hideSignInCta hideContactAndLegal />
          <main className="flex flex-1 items-center justify-center">
            <AppBootSplashLogo />
          </main>
        </div>
      );
    }
  }

  // Show loading if auth is loading, or finishing post-email signup
  if (
    authLoading ||
    (user && !profileResolved) ||
    (user && !profile && !pendingProfileResolved && readPendingProfile())
  ) {
    console.log("[LoginPage] Showing loading spinner", {
      authLoading,
      hasUser: !!user,
      profile,
    });
    return (
      <div className="min-h-screen bg-slate-50/50 dark:bg-background flex flex-col">
        <LandingSiteHeader {...guestSiteHeaderChromeProps} hideSignInCta hideContactAndLegal />
        <main className="flex flex-1 items-center justify-center">
          <AppBootSplashLogo />
        </main>
      </div>
    );
  }

  // Don't show login page if already logged in (redirect will happen)
  if (user) {
    return (
      <div className="min-h-screen bg-slate-50/50 dark:bg-background flex flex-col">
        <LandingSiteHeader {...guestSiteHeaderChromeProps} hideSignInCta hideContactAndLegal />
        <main className="flex flex-1 items-center justify-center">
          <AppBootSplashLogo />
        </main>
      </div>
    );
  }

  console.log("[LoginPage] Rendering login form");

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white dark:bg-background lg:h-[100dvh] lg:overflow-hidden">
      <LandingSiteHeader {...guestSiteHeaderChromeProps} hideSignInCta hideContactAndLegal />
      <div className="flex min-h-0 flex-1">
      {/* LEFT COLUMN - Visual Experience (Desktop Only) */}
      <div className="hidden min-h-0 shrink-0 p-4 lg:flex lg:h-full lg:w-1/2 xl:p-6">
        <div className="group relative h-full w-full overflow-hidden rounded-[2rem] bg-zinc-900 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.55)] ring-1 ring-black/[0.08] dark:ring-white/10">
          <img
            src="/images/login-hero.jpg"
            alt="Neighbors and trusted helpers connecting locally on Tebnu"
            className="h-full w-full object-cover object-[center_28%] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
          />
        </div>
      </div>

      {/* RIGHT COLUMN - Auth Form */}
      <div className="flex flex-col flex-1 relative min-w-0">
        <main className="flex-1 flex flex-col items-center justify-center p-6 pt-8 pb-12 overflow-y-auto">
          <div className="w-full max-w-[380px] animate-fade-in relative z-10 mx-auto">
            <div className="mb-8">
              <h2 className="text-[1.75rem] font-black tracking-tight text-slate-950 dark:text-white">
                {isSignUp ? "Create an account" : "Welcome back"}
              </h2>
              <p className="text-[0.95rem] font-medium text-slate-500 dark:text-slate-400 mt-2">
                {isSignUp
                  ? "Enter your details below to get started"
                  : "Sign in with your email or social account"}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              className="mb-7 h-12 w-full rounded-full border-zinc-200 bg-zinc-100 text-[0.95rem] font-semibold shadow-none transition-all hover:bg-zinc-200 dark:border-white/10 dark:bg-zinc-800 dark:hover:bg-zinc-700"
              onClick={handleGoogleLogin}
              disabled={loading}
            >
              <GoogleIcon className="mr-3 w-5 h-5" />
              Continue with Google
            </Button>

            <div className="relative mb-7">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200 dark:border-white/10" />
              </div>
              <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                <span className="bg-white dark:bg-background px-3">
                  Or continue with email
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {magicLinkSentTo && (
                <div className="p-3.5 rounded-xl bg-emerald-50 text-emerald-700 text-[0.9rem] font-medium leading-snug border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50 animate-in fade-in slide-in-from-top-1">
                  {t("login.magicLinkSent", {
                    email: magicLinkSentTo,
                    defaultValue: `Check your inbox — a link was sent to ${magicLinkSentTo} to confirm your identity and sign you in.`,
                  })}
                </div>
              )}
              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 text-red-600 text-[0.9rem] font-medium leading-snug border border-red-100 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/40 whitespace-pre-line animate-in fade-in slide-in-from-top-1">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="font-semibold text-slate-700 dark:text-slate-300">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-12 rounded-xl border-slate-200 shadow-sm focus-visible:ring-offset-0 focus-visible:ring-primary/50 text-base dark:border-white/15 dark:bg-zinc-800/80"
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password" className="font-semibold text-slate-700 dark:text-slate-300">
                    Password
                  </Label>
                  {!isSignUp ? (
                    <button
                      type="button"
                      onClick={() => void handleSendMagicLink()}
                      disabled={loading || magicLoading}
                      className="text-xs font-semibold text-orange-600 transition-colors hover:text-orange-700 disabled:opacity-50 dark:text-orange-400 dark:hover:text-orange-300"
                    >
                      {magicLoading
                        ? t("login.sendingMagicLink", { defaultValue: "Sending link..." })
                        : t("login.forgotPassword", { defaultValue: "Forgot password?" })}
                    </button>
                  ) : null}
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="h-12 rounded-xl border-slate-200 pe-12 shadow-sm focus-visible:ring-offset-0 focus-visible:ring-primary/50 text-base dark:border-white/15 dark:bg-zinc-800/80"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    aria-label={showPassword ? t("onboarding.hidePassword") : t("onboarding.showPassword")}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {isSignUp ? (
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword" className="font-semibold text-slate-700 dark:text-slate-300">
                    {t("onboarding.confirmPassword", { defaultValue: "Confirm password" })}
                  </Label>
                  <Input
                    id="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    className="h-12 rounded-xl border-slate-200 shadow-sm focus-visible:ring-offset-0 focus-visible:ring-primary/50 text-base dark:border-white/15 dark:bg-zinc-800/80"
                    disabled={loading}
                  />
                </div>
              ) : null}

              {isSignUp ? (
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-orange-600"
                    checked={agreeTerms}
                    onChange={(event) => setAgreeTerms(event.target.checked)}
                  />
                  <span>
                    {t("legalAcceptance.oneCheckbox", { defaultValue: "I am 18+ and agree to the" })}{" "}
                    <Link to="/terms" target="_blank" className="font-bold text-primary underline">
                      {t("legalHub.documents.terms")}
                    </Link>{" "}
                    {t("legalAcceptance.and")}{" "}
                    <Link to="/privacy" target="_blank" className="font-bold text-primary underline">
                      {t("legalHub.documents.privacy")}
                    </Link>
                    .
                  </span>
                </label>
              ) : null}

              <div className="pt-2">
                <Button
                  type="submit"
                  className="w-full h-12 rounded-xl text-base font-bold shadow-md hover:shadow-lg transition-all"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Please wait...
                    </>
                  ) : isSignUp ? (
                    "Create Account"
                  ) : (
                    "Sign In"
                  )}
                </Button>
              </div>
            </form>

            <div className="mt-8 text-center">
              <button
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors"
                disabled={loading}
              >
                {isSignUp ? (
                  <>Already have an account? <span className="text-primary hover:underline underline-offset-4">Sign in</span></>
                ) : (
                  <>Don't have an account? <span className="text-primary hover:underline underline-offset-4">Sign up</span></>
                )}
              </button>
            </div>
            
          </div>
        </main>
      </div>
      </div>
    </div>
  );
}
