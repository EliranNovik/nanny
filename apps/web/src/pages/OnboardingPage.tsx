import { useState, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { applyPageSeo } from "@/lib/seo";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { FloatingLabelInput } from "@/components/ui/FloatingLabelInput";
import { ArrowRight, Check, Eye, EyeOff } from "lucide-react";
import {
  isRtlLocale,
  normalizeAppLocale,
} from "@/i18n";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AppBootSplash, AppBootSplashLogo } from "@/components/AppBootSplash";
import { CreateJobCityAutocomplete } from "@/components/CreateJobCityAutocomplete";
import { cn } from "@/lib/utils";
import { GoogleIcon } from "@/components/BrandIcons";
import type { CityPlaceSelection } from "@/lib/cityPlace";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  clearPendingProfile,
  commitPendingProfile,
  readPendingProfile,
} from "@/lib/pendingProfile";
import { needsKycVerification, roleHomePath } from "@/lib/kyc";
import { detectRegistrationDevice } from "@/lib/registrationDevice";
import { trackEvent } from "@/lib/analytics";
import { writeDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import { apiPost } from "@/lib/api";
import {
  AI_FEATURES_POPUP_ID,
  closeAnnouncement,
  closeCommunityWelcome,
} from "@/lib/featureAnnouncements";
import { saveOnboardingNeed } from "@/lib/onboardingNeed";
import { consumePendingGuestPostResume } from "@/lib/pendingGuestPostResume";
import { isOtherRequestSubcategory } from "@/lib/requestHelpSuggestionCatalog";
import {
  hasPendingLegalAcceptance,
  legalAcceptanceWriteFields,
  markPendingLegalAcceptance,
  recordLegalAcceptance,
} from "@/lib/legalAcceptance";

type Role = "client" | "freelancer";
type FlowStep = "account" | "role" | "categories" | "details" | "need";

function homeAfterOnboarding(role: string | null | undefined): string {
  const isHelper = role === "freelancer";
  writeDiscoverHomeIntent(isHelper ? "work" : "hire");
  const resumeTarget = consumePendingGuestPostResume();
  if (resumeTarget) return resumeTarget;
  return isHelper ? "/freelancer/home?home=work" : "/client/home?home=hire";
}

const ONBOARDING_CATEGORY_OPTIONS = [
  ...SERVICE_CATEGORIES.filter((cat) => cat.id !== "other_help").map((cat) => ({
    id: cat.id,
    label: cat.label,
    isSub: false,
  })),
  ...OTHER_HELP_SUBCATEGORIES.map((sub) => ({
    id: sub.id,
    label: sub.label,
    isSub: true,
  })),
];

function OnboardingTopBar() {
  return (
    <div className="flex shrink-0 items-center justify-end px-4 pt-4 sm:px-6 md:px-10 lg:px-12">
      <LanguageSwitcher variant="compact" triggerClassName="text-foreground" />
    </div>
  );
}

export default function OnboardingPage({
  embedded = false,
  hideAppPreview = false,
  flush = false,
  idPrefix = "",
}: {
  embedded?: boolean;
  hideAppPreview?: boolean;
  /** Drop the inner card chrome so the form can sit inside another surface. */
  flush?: boolean;
  /** Prefix input ids when more than one onboarding form is on the page. */
  idPrefix?: string;
}) {
  const { user, profile, loading: authLoading, profileResolved, refreshProfile, applyProfile } = useAuth();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (embedded) return;
    const isRegister = location.pathname.replace(/\/+$/, "") === "/register";
    if (isRegister) {
      applyPageSeo({
        title: "Register on Tebnu · Create Your Free Account",
        description:
          "Create your free Tebnu account in 3 quick steps to find trusted local helpers or offer your skills nearby.",
        path: "/register",
      });
    } else {
      applyPageSeo({
        title: "Onboarding",
        description: "Complete your Tebnu account setup.",
        path: "/onboarding",
        noindex: true,
      });
    }
  }, [embedded, location.pathname]);
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState<FlowStep>("account");
  useEffect(() => {
    trackEvent("onboarding.step_viewed", { step });
  }, [step]);
  const appLocale = normalizeAppLocale(i18n.language ?? "en");
  /** Default: family / hire flow. Use `?role=freelancer` for helpers. */
  const roleParam = searchParams.get("role");
  const roleLocked = roleParam === "client" || roleParam === "freelancer";
  const [role, setRole] = useState<Role>(roleParam === "freelancer" ? "freelancer" : "client");
  const [fullName, setFullName] = useState("");
  const [citySelection, setCitySelection] = useState<CityPlaceSelection | null>(
    null,
  );
  const [cityDraft, setCityDraft] = useState("");
  const cityConfirmed = citySelection !== null;
  const hasCity = cityConfirmed;
  const [categories, setCategories] = useState<string[]>([]);
  const [otherHelpSubs, setOtherHelpSubs] = useState<string[]>([]);
  const [needCategories, setNeedCategories] = useState<string[]>([]);
  const [needNote, setNeedNote] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountMode, setAccountMode] = useState<"signup" | "signin">("signup");
  const [alreadyRegisteredError, setAlreadyRegisteredError] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);
  const [completingSignup, setCompletingSignup] = useState(false);
  const [setupPhase, setSetupPhase] = useState(0);
  const checkInitiatedRef = useRef(false);
  const creatingProfileRef = useRef(false);
  const justSignedUpRef = useRef(false);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const cityInputRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function focusRegisterField(el: HTMLInputElement | null) {
    if (!el) return;
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    });
  }

  function goToRegisterStep(next: FlowStep) {
    flushSync(() => {
      setStep(next);
    });
    if (next === "account") {
      focusRegisterField(emailRef.current);
      return;
    }
    if (next === "details") {
      focusRegisterField(fullNameRef.current);
    }
  }

  function flowSteps(): FlowStep[] {
    const helper = role === "freelancer";
    if (roleLocked) {
      return helper ? ["account", "details", "categories"] : ["account", "details", "need"];
    }
    return helper
      ? ["account", "role", "details", "categories"]
      : ["account", "role", "details", "need"];
  }

  function stepAfterAccount(): FlowStep {
    return flowSteps()[1] ?? "details";
  }

  function stepBefore(current: FlowStep): FlowStep {
    const steps = flowSteps();
    const index = steps.indexOf(current);
    return steps[Math.max(0, index - 1)] ?? "account";
  }

  // Optional: `?role=freelancer` for helper signup (links from marketing)
  useEffect(() => {
    const roleParam = searchParams.get("role");
    if (roleParam === "client" || roleParam === "freelancer") {
      setRole(roleParam);
    }
  }, [searchParams]);

  useEffect(() => {
    // The landing page embeds this form below the fold on a phone. Focusing
    // the email field on mount scrolls the visitor straight to it.
    if (embedded) return;
    if (authLoading || completingSignup || checkingProfile) return;
    const target =
      step === "account"
        ? emailRef.current
        : step === "details"
          ? fullNameRef.current
          : null;
    if (!target) return;
    const id = window.setTimeout(() => {
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        active !== document.documentElement &&
        active !== target
      ) {
        return;
      }
      focusRegisterField(target);
    }, 80);
    return () => window.clearTimeout(id);
  }, [authLoading, completingSignup, checkingProfile, embedded, step]);

  useEffect(() => {
    if (!user) {
      checkInitiatedRef.current = false;
      setProfileChecked(false);
      setCompletingSignup(false);
      setCheckingProfile(false);
    }
  }, [user]);

  // Check if profile already exists in database (even if context hasn't loaded it)
  // This should run FIRST before checking for pending profile
  useEffect(() => {
    async function checkExistingProfile() {
      // Prevent multiple simultaneous checks
      if (
        !user ||
        profile ||
        authLoading ||
        checkingProfile ||
        profileChecked ||
        checkInitiatedRef.current
      ) {
        return;
      }

      checkInitiatedRef.current = true;
      setCheckingProfile(true);
      console.log("[OnboardingPage] Checking for existing profile...");

      try {
        // First check if profile exists in database directly
        const { data: existingProfile, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (error && error.code !== "PGRST116") {
          console.error("[OnboardingPage] Error checking profile", error);
          setCheckingProfile(false);
          return;
        }

        if (existingProfile) {
          applyProfile(existingProfile);
          setProfileChecked(true);
          setCheckingProfile(false);
          clearPendingProfile();
          if (embedded) return;

          const target = needsKycVerification(existingProfile)
            ? "/onboarding/verify"
            : consumePendingGuestPostResume() ?? roleHomePath(existingProfile.role);
          navigate(target, { replace: true });

          refreshProfile().catch(() => {});
          return;
        }

        const pending = readPendingProfile();
        if (pending) {
          console.log(
            "[OnboardingPage] Found pending profile, creating...",
            pending,
          );
          setRole(pending.role);
          setFullName(pending.fullName);
          if (pending.city_place_id) {
            setCitySelection({
              label: pending.city,
              placeId: pending.city_place_id,
              lat: pending.location_lat ?? null,
              lng: pending.location_lng ?? null,
            });
          } else if (pending.city) {
            setCityDraft(pending.city);
          }
          if (pending.email) setEmail(pending.email);

          setCompletingSignup(true);
          try {
            const result = await commitPendingProfile(user.id);
            if (!result.ok) {
              setError(result.error);
              setCompletingSignup(false);
              setCheckingProfile(false);
              checkInitiatedRef.current = false;
              return;
            }
            const { data: createdProfile } = await supabase
              .from("profiles")
              .select("*")
              .eq("id", user.id)
              .maybeSingle();
            if (createdProfile) {
              applyProfile(createdProfile);
            }
            setProfileChecked(true);
            setCheckingProfile(false);
            setCompletingSignup(false);
            const createdTarget =
              createdProfile && needsKycVerification(createdProfile)
                ? "/onboarding/verify"
                : homeAfterOnboarding(createdProfile?.role ?? pending.role);
            navigate(createdTarget, { replace: true });
            void refreshProfile();
          } catch (createError) {
            console.error("[OnboardingPage] Error committing pending profile", createError);
            setError("Failed to create profile. Please try again.");
            setCompletingSignup(false);
            setCheckingProfile(false);
            checkInitiatedRef.current = false;
          }
          return;
        }

        setProfileChecked(true);
        setCheckingProfile(false);
      } catch (err) {
        console.error("[OnboardingPage] Error in checkExistingProfile", err);
        setCheckingProfile(false);
      }
    }

    // Only run if we have a user, no profile in context, not loading, and haven't checked yet
    if (
      user &&
      !profile &&
      !authLoading &&
      !checkingProfile &&
      !profileChecked
    ) {
      checkExistingProfile();
    }
  }, [
    user,
    profile,
    authLoading,
    checkingProfile,
    profileChecked,
    navigate,
    refreshProfile,
    applyProfile,
  ]);

  useEffect(() => {
    if (
      !user ||
      profile ||
      authLoading ||
      checkingProfile ||
      !profileChecked ||
      step !== "account"
    ) {
      return;
    }
    setStep(stepAfterAccount());
  }, [user, profile, authLoading, checkingProfile, profileChecked, step, roleLocked, role]);

  const hasPendingSignup =
    Boolean(user && !profile && readPendingProfile()) && !error;
  const oauthReturnPending =
    typeof window !== "undefined" &&
    (window.location.hash.includes("access_token=") ||
      new URLSearchParams(window.location.search).has("code"));
  const waitingForExistingAccount =
    Boolean(user && !profile && (!profileResolved || !profileChecked || checkingProfile)) &&
    !hasPendingSignup &&
    !completingSignup &&
    !justSignedUpRef.current &&
    step === "account";

  useEffect(() => {
    if (!(authLoading || completingSignup || checkingProfile || hasPendingSignup)) {
      setSetupPhase(0);
      return;
    }
    setSetupPhase(0);
    const a = window.setTimeout(() => setSetupPhase(1), 600);
    const b = window.setTimeout(() => setSetupPhase(2), 1400);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [authLoading, completingSignup, checkingProfile, hasPendingSignup]);

  if (profile && !embedded) {
    const target = needsKycVerification(profile)
      ? "/onboarding/verify"
      : roleHomePath(profile.role);
    return <Navigate to={target} replace />;
  }

  // Keep the boot splash up for existing-account sign-in so the onboarding
  // form never paints before we know this user already has a profile.
  const holdEmbeddedForKnownAccount =
    waitingForExistingAccount ||
    (oauthReturnPending && (!user || !profileResolved));
  if ((!embedded && authLoading) || holdEmbeddedForKnownAccount) {
    return embedded ? (
      <div className="flex min-h-full items-center justify-center bg-[#FAF6EF] dark:bg-[#09090b]">
        <AppBootSplashLogo />
      </div>
    ) : (
      <AppBootSplash />
    );
  }

  // Show loading while finishing post-email signup
  if (completingSignup || hasPendingSignup || (checkingProfile && !justSignedUpRef.current && step === "account")) {
    if (setupPhase === 0) {
      return embedded ? (
        <div className="flex min-h-full items-center justify-center bg-[#FAF6EF] dark:bg-[#09090b]">
          <AppBootSplashLogo />
        </div>
      ) : (
        <AppBootSplash />
      );
    }
    return (
      <div className={cn("flex flex-col", embedded ? "min-h-full bg-transparent" : "min-h-screen bg-slate-50/50 bg-white dark:bg-background")}>
        {embedded ? null : <OnboardingTopBar />}
        <main className="flex flex-1 items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <AppBootSplashLogo />
            <div className="flex w-40 flex-col items-center gap-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${Math.min(100, (setupPhase + 1) * 34)}%` }}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                {setupPhase === 1
                  ? t("onboarding.settingUpSaving", { defaultValue: "Saving your profile…" })
                  : t("onboarding.settingUpReady", { defaultValue: "Almost ready…" })}
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (embedded && profile) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#FAF6EF] px-8 text-center dark:bg-[#09090b]">
        <p className="text-lg font-semibold text-foreground">{t("onboarding.alreadySignedIn")}</p>
        <Button
          type="button"
          onClick={() =>
            navigate(
              needsKycVerification(profile) ? "/onboarding/verify" : roleHomePath(profile.role),
            )
          }
          className="rounded-full px-6"
        >
          {t("onboarding.goToApp")}
        </Button>
      </div>
    );
  }

  // Allow page to render even without user - they'll need to login when submitting

  console.log("[OnboardingPage] Render", {
    hasUser: !!user,
    userId: user?.id,
    profileState:
      profile === undefined
        ? "undefined"
        : profile === null
          ? "null"
          : "exists",
    profile,
    authLoading,
    step,
  });

  function pendingCityFields() {
    if (!citySelection) return null;
    return {
      city: citySelection.label.trim(),
      city_place_id: citySelection.placeId || null,
      location_lat: citySelection.lat ?? null,
      location_lng: citySelection.lng ?? null,
    };
  }

  async function handleNameCitySubmit() {
    if (!fullName.trim() || !hasCity) {
      setError(
        !fullName.trim()
          ? t("onboarding.errors.nameCityRequired")
          : t("onboarding.errors.cityRequired"),
      );
      return;
    }
    setError("");
    if (role === "client") {
      goToRegisterStep("need");
      return;
    }
    if (helperCategories().length > 0) {
      await createProfile();
      return;
    }
    goToRegisterStep("categories");
  }

  async function handleNeedContinue(skip = false) {
    if (!skip && (needCategories.length > 0 || needNote.trim())) {
      saveOnboardingNeed({
        category: needCategories[0] ?? null,
        note: needNote.trim() || null,
      });
    } else if (skip) {
      saveOnboardingNeed({});
    }
    setError("");
    await createProfile();
  }

  function helperCategories() {
    return Array.from(
      new Set([
        ...categories,
        ...otherHelpSubs,
        ...(otherHelpSubs.length > 0 ? ["other_help"] : []),
      ]),
    );
  }

  function clientHelpCategories() {
    if (needCategories.length === 0) return [];
    const mains: string[] = [];
    const subs: string[] = [];
    for (const id of needCategories) {
      if (isOtherRequestSubcategory(id)) subs.push(id);
      else mains.push(id);
    }
    return Array.from(
      new Set([
        ...mains,
        ...subs,
        ...(subs.length > 0 ? ["other_help"] : []),
      ]),
    );
  }

  async function handleCategoriesContinue() {
    if (categories.length === 0 && otherHelpSubs.length === 0) {
      setError(t("onboarding.errors.categoriesRequired"));
      return;
    }
    setError("");
    if (fullName.trim() && hasCity) {
      await createProfile();
      return;
    }
    goToRegisterStep("details");
  }

  async function handleGoogleSignUp() {
    if (!agreeTerms) {
      setError(t("onboarding.errors.agreeTerms"));
      return;
    }
    setLoading(true);
    setError("");
    markPendingLegalAcceptance();
    const redirect = roleLocked
      ? `${window.location.origin}/onboarding?role=${role}`
      : `${window.location.origin}/onboarding`;
    const { error: oAuthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirect },
    });
    if (oAuthError) {
      setError(oAuthError.message || "Failed to connect to Google.");
      setLoading(false);
    }
  }

  async function handleRegister() {
    if (!email.trim() || !password.trim()) {
      setError(t("onboarding.errors.emailPasswordRequired"));
      return;
    }
    if (password.length < 6) {
      setError(t("onboarding.errors.passwordShort"));
      return;
    }
    if (!user && !agreeTerms) {
      setError(t("onboarding.errors.agreeTerms"));
      return;
    }
    if (user) {
      goToRegisterStep(stepAfterAccount());
      return;
    }

    setLoading(true);
    setError("");
    setAlreadyRegisteredError(false);

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password: password,
      options: {
        data: {
          registration_device: detectRegistrationDevice(),
        },
      },
    });

    if (signUpError) {
      console.error("[OnboardingPage] Sign up error", signUpError);
      const msg = signUpError.message || t("onboarding.errors.signUpFailed");
      setError(msg);
      setAlreadyRegisteredError(/already\s*registered|already\s*exists/i.test(msg));
      setLoading(false);
      return;
    }

    if (!signUpData.user) {
      setError(t("onboarding.errors.signUpFailed"));
      setLoading(false);
      return;
    }

    if (!signUpData.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password,
      });
      if (signInError) {
        setError(t("onboarding.errors.signInAfterSignUpFailed"));
        setLoading(false);
        return;
      }
    }

    markPendingLegalAcceptance();
    justSignedUpRef.current = true;
    setLoading(false);
    goToRegisterStep(stepAfterAccount());
  }

  async function handleSignIn() {
    if (!email.trim() || !password.trim()) {
      setError(t("onboarding.errors.emailPasswordRequired"));
      return;
    }

    setLoading(true);
    setError("");
    setAlreadyRegisteredError(false);

    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError || !signInData.user) {
      setError(signInError?.message || t("onboarding.errors.signInFailed", { defaultValue: "Could not sign in. Check your email and password." }));
      setLoading(false);
      return;
    }

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("role, kyc_status")
      .eq("id", signInData.user.id)
      .maybeSingle();

    await refreshProfile().catch(() => {});
    setLoading(false);

    if (existingProfile) {
      if (!(embedded && flush)) {
        const target = needsKycVerification(existingProfile)
          ? "/onboarding/verify"
          : consumePendingGuestPostResume() ?? roleHomePath(existingProfile.role);
        navigate(target, { replace: true });
      }
      return;
    }

    justSignedUpRef.current = true;
    goToRegisterStep(stepAfterAccount());
  }

  async function createProfile() {
    const cityFields = pendingCityFields();
    console.log("[OnboardingPage] createProfile START", {
      role,
      fullName,
      citySelection,
    });

    if (creatingProfileRef.current) {
      console.log("[OnboardingPage] createProfile already in progress");
      return;
    }

    creatingProfileRef.current = true;
    setCompletingSignup(true);
    setLoading(true);
    setError("");

    let currentUser = user;
    if (!currentUser) {
      const {
        data: { user: fetchedUser },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) {
        console.error("[OnboardingPage] Error getting user", userError);
        setError(t("onboarding.errors.userMissing"));
        setLoading(false);
        setCompletingSignup(false);
        creatingProfileRef.current = false;
        return;
      }
      currentUser = fetchedUser;
    }
    if (!currentUser) {
      console.error("[OnboardingPage] No current user");
      setError(t("onboarding.errors.userMissing"));
      setLoading(false);
      setCompletingSignup(false);
      creatingProfileRef.current = false;
      return;
    }

    // Validate required fields
    if (!fullName.trim() || !cityFields) {
      console.error("[OnboardingPage] Validation failed", {
        role,
        fullName,
        citySelection,
      });
      setError(t("onboarding.errors.missingProfile"));
      setLoading(false);
      setCompletingSignup(false);
      creatingProfileRef.current = false;
      return;
    }
    console.log("[OnboardingPage] Validation passed");

    const existingProfile = profile ?? null;
    if (existingProfile) {
      console.log(
        "[OnboardingPage] Profile already exists, skipping creation",
        existingProfile,
      );
      if (hasPendingLegalAcceptance() || agreeTerms) {
        await recordLegalAcceptance(currentUser.id);
      }
      clearPendingProfile();
      setProfileChecked(true);
      setLoading(false);
      setCompletingSignup(false);
      creatingProfileRef.current = false;

      const target = needsKycVerification(existingProfile)
        ? "/onboarding/verify"
        : homeAfterOnboarding(existingProfile.role || role);
      navigate(target, { replace: true });
      void refreshProfile();
      return;
    }

    console.log("[OnboardingPage] Upserting profile...", {
      userId: currentUser.id,
      role,
      full_name: fullName.trim(),
      city: cityFields.city,
      city_place_id: cityFields.city_place_id,
    });

    if (!currentUser.user_metadata?.registration_device) {
      await supabase.auth.updateUser({
        data: { registration_device: detectRegistrationDevice() },
      }).catch(() => {});
    }

    // Upsert profile
    console.log("[OnboardingPage] Upserting profile to database...", {
      id: currentUser.id,
      role,
      full_name: fullName.trim(),
      city: cityFields.city,
    });

    const profileCategories =
      role === "freelancer" ? helperCategories() : clientHelpCategories();
    const acceptLegal = hasPendingLegalAcceptance() || agreeTerms;

    const { error: profileError, data: profileData } = await supabase
      .from("profiles")
      .upsert({
        id: currentUser.id,
        role,
        full_name: fullName.trim(),
        city: cityFields.city,
        city_place_id: cityFields.city_place_id,
        location_lat: cityFields.location_lat,
        location_lng: cityFields.location_lng,
        kyc_status: "not_started",
        app_locale: appLocale,
        ...(acceptLegal ? legalAcceptanceWriteFields() : {}),
        ...(profileCategories.length ? { categories: profileCategories } : {}),
      })
      .select();

    console.log("[OnboardingPage] Profile upsert result", {
      hasError: !!profileError,
      error: profileError,
      hasData: !!profileData,
      data: profileData,
    });

    if (profileError) {
      console.error("[OnboardingPage] Profile creation FAILED", profileError);
      setError(profileError.message);
      setLoading(false);
      setCompletingSignup(false);
      setCheckingProfile(false);
      creatingProfileRef.current = false;
      return;
    }

    if (!profileData || profileData.length === 0) {
      console.error("[OnboardingPage] Profile created but no data returned");
      setError(t("onboarding.errors.profileUnverified"));
      setLoading(false);
      setCompletingSignup(false);
      setCheckingProfile(false);
      creatingProfileRef.current = false;
      return;
    }

    console.log(
      "[OnboardingPage] Profile created successfully!",
      profileData[0],
    );
    trackEvent("onboarding.completed", { role });

    void apiPost("/api/engagement/enroll-onboarding", {}).catch((enrollErr) => {
      console.warn("[OnboardingPage] Engagement enroll skipped:", enrollErr);
    });

    // If freelancer, also create freelancer_profiles entry
    if (role === "freelancer") {
      console.log("[OnboardingPage] Creating freelancer profile...");
      const { error: freelancerError } = await supabase
        .from("freelancer_profiles")
        .upsert({
          user_id: currentUser.id,
        });
      console.log("[OnboardingPage] Freelancer profile result", {
        freelancerError,
      });
      if (freelancerError) {
        console.error(
          "[OnboardingPage] Freelancer profile error",
          freelancerError,
        );
        // Don't fail the whole process if freelancer profile fails
      }
    }

    if (acceptLegal) {
      await recordLegalAcceptance(currentUser.id);
    }

    clearPendingProfile();
    setProfileChecked(true);
    setCheckingProfile(false);
    setLoading(false);
    setCompletingSignup(false);
    creatingProfileRef.current = false;

    closeCommunityWelcome(currentUser.id);
    closeAnnouncement(currentUser.id, AI_FEATURES_POPUP_ID);

    applyProfile({
      ...profileData[0],
      ...(acceptLegal ? legalAcceptanceWriteFields() : {}),
    });
    if (!(embedded && flush)) {
      const createdTarget = destinationAfterProfile(profileData[0]);
      navigate(createdTarget, { replace: true });
    }
    void refreshProfile();
  }

  function destinationAfterProfile(created: { role?: string | null }) {
    if (needsKycVerification(created as { kyc_status?: string | null })) {
      return "/onboarding/verify";
    }
    return homeAfterOnboarding(created.role || role);
  }

  console.log("[OnboardingPage] Rendering onboarding form");

  const isHelper = role === "freelancer";
  const isRtl = isRtlLocale(appLocale);
  const steps = flowSteps();
  const totalSteps = steps.length;
  const progressStep = Math.max(1, steps.indexOf(step) + 1);
  const stepLabels = steps.map((item) =>
    item === "account"
      ? t("onboarding.stepAccount")
      : item === "role"
        ? t("onboarding.stepRole")
        : item === "categories"
          ? t("onboarding.stepCategories")
          : item === "need"
            ? t("onboarding.stepNeed", { defaultValue: "Help" })
            : t("onboarding.stepDetails"),
  );
  const primaryBtnClass = isHelper
    ? "rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
    : "rounded-full";
  const backBtnClass = isHelper
    ? "border border-transparent bg-transparent text-emerald-700 shadow-none hover:border-emerald-600 hover:bg-transparent hover:text-emerald-700 dark:text-emerald-400 dark:hover:border-emerald-500 dark:hover:bg-transparent dark:hover:text-emerald-400"
    : "border border-transparent bg-transparent text-foreground shadow-none hover:border-border hover:bg-transparent hover:text-foreground";
  const accentFillClass = isHelper
    ? "bg-emerald-600 text-white"
    : "bg-primary text-primary-foreground";
  const accentActiveClass = isHelper
    ? "bg-emerald-600 text-white ring-4 ring-emerald-600/20"
    : "bg-primary text-primary-foreground ring-4 ring-primary/20";
  const accentTextClass = isHelper ? "text-emerald-600" : "text-primary";
  const accentBarClass = isHelper ? "bg-emerald-600" : "bg-primary";

  return (
    <div className={cn("flex flex-col", embedded ? (flush ? "min-h-0 bg-transparent" : "min-h-full bg-transparent") : "h-[100dvh] max-h-[100dvh] overflow-hidden bg-white dark:bg-background")}>
      <div className={cn("flex min-h-0", embedded ? "flex-none overflow-visible" : "flex-1 overflow-hidden")}>
      {embedded ? null : (
      <div
        className="relative hidden h-full min-h-0 shrink-0 lg:block lg:w-[45%]"
      >
        <div
          className={cn(
            "absolute inset-x-0 bottom-5 top-5 overflow-hidden bg-[#f5efe6] shadow-2xl ring-1 ring-black/[0.06] dark:bg-zinc-900 dark:ring-white/[0.08]",
            isRtl ? "rounded-s-[2rem]" : "rounded-[2rem]",
          )}
        >
        <img
          src="/images/onboarding-hero-together.jpg"
          alt="Life is easier together. Find a helping hand or be one."
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/25 to-transparent"
        />
        <div className="pointer-events-none absolute bottom-6 start-6 z-10 inline-flex items-center gap-2.5 rounded-2xl bg-[#d1684b] px-4 py-2.5 shadow-xl shadow-black/20">
          <img
            src={BRAND_LOGO_SRC}
            alt=""
            className="h-7 w-7 rounded-lg object-cover"
          />
          <span className="text-lg font-black tracking-tight text-white">
            tebnu
          </span>
        </div>
        </div>
      </div>
      )}

      {/* RIGHT COLUMN - Auth Form */}
      <div
        className={cn(
          "relative flex min-h-0 min-w-0 flex-col",
          embedded
            ? flush
              ? "w-full flex-none overflow-visible self-start"
              : "w-full flex-none overflow-hidden self-start"
            : "h-full flex-1 overflow-hidden",
        )}
      >
        {embedded ? null : <OnboardingTopBar />}
        {embedded && step === "account" ? null : (
        <div
          className={cn(
            "shrink-0 pb-3",
            embedded
              ? flush
                ? "bg-transparent px-1 pt-2"
                : "bg-transparent px-5 pt-28 md:px-10 lg:px-12"
              : "bg-white px-6 pt-4 dark:bg-background md:px-10 lg:px-12",
          )}
        >
          <div className="mx-auto w-full max-w-[460px]">
            <div className="flex items-center">
              {Array.from({ length: totalSteps }, (_, i) => i + 1).map((s) => (
                <div key={s} className="flex flex-1 items-center last:flex-none">
                  <div
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all",
                      progressStep > s
                        ? accentFillClass
                        : progressStep === s
                          ? accentActiveClass
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {progressStep > s ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      s
                    )}
                  </div>
                  {s < totalSteps ? (
                    <div
                      className={cn(
                        "mx-2 h-0.5 flex-1 rounded-full transition-all",
                        progressStep > s ? accentBarClass : "bg-muted",
                      )}
                    />
                  ) : null}
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between">
              {stepLabels.map((label, index) => (
                <span
                  key={`${label}-${index}`}
                  className={cn(
                    "text-[11px] font-medium",
                    progressStep >= index + 1 ? accentTextClass : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
        )}

        <main
          className={cn(
            "min-h-0 flex-1",
            embedded && flush
              ? "overflow-visible bg-transparent px-0 pb-2 pt-0"
              : embedded
                ? cn(
                    "overflow-y-auto overflow-x-hidden overscroll-contain bg-transparent",
                    hideAppPreview ? "px-0 pb-0 pt-0" : "px-5 pb-6",
                    !hideAppPreview && step === "account" && "pt-[5.25rem]",
                  )
                : "overflow-y-auto overflow-x-hidden overscroll-contain px-6 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:px-10 md:pt-6",
          )}
        >
          <div
            className={cn(
              "mx-auto w-full animate-fade-in",
              step === "categories"
                ? "max-w-[680px]"
                : step === "role" || step === "need"
                  ? "max-w-[540px]"
                  : "max-w-[460px]",
              embedded &&
                step === "account" &&
                !flush &&
                "rounded-[1.6rem] border border-zinc-200/80 bg-white/90 p-5 shadow-[0_24px_48px_-24px_rgba(24,24,27,0.16)] backdrop-blur-xl dark:border-white/12 dark:bg-zinc-800/65 md:px-6 md:py-7",
            )}
          >
          {flush && step === "account" ? null : (
          <div className={cn("text-center", step === "account" ? (embedded ? "mb-4 md:mb-6" : "mb-6") : "mb-8 md:mb-10")}>
            <h1
              className={cn(
                "tracking-tight text-foreground",
                embedded && step === "account"
                  ? "text-[1.35rem] font-extrabold text-zinc-950 dark:text-zinc-50"
                  : "text-2xl font-semibold",
              )}
            >
              {step === "account"
                ? t("onboarding.titleAccount")
                : step === "role"
                  ? t("onboarding.whatFirstTitle", {
                      defaultValue: "What would you like to do first?",
                    })
                  : step === "categories"
                    ? t("onboarding.titleCategories")
                    : step === "need"
                      ? t("onboarding.titleNeed", { defaultValue: "What help do you need most?" })
                      : t("onboarding.titleNameCity")}
            </h1>
            {step === "categories" ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {t("onboarding.subtitleCategories")}
              </p>
            ) : null}
            {step === "need" ? (
              <p className="mx-auto mt-2 max-w-[28rem] text-sm leading-relaxed text-muted-foreground">
                {t("onboarding.subtitleNeed", {
                  defaultValue:
                    "Choose the help you look for most often so we can show the right people nearby. You can change this later.",
                })}
              </p>
            ) : null}
          </div>
          )}

          {/* Role selector */}
          {step === "role" && (
            <div className="mb-6">
              <div className="mx-auto flex max-w-[540px] flex-col gap-4 sm:gap-5">
                <button
                  type="button"
                  onClick={() => {
                    setRole("client");
                    setError("");
                    goToRegisterStep("details");
                  }}
                  className="group relative flex min-h-[124px] w-full items-stretch gap-5 overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-0 pe-5 text-start shadow-[0_4px_16px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-400/80 hover:shadow-[0_16px_38px_-12px_rgba(249,115,22,0.3)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-orange-500/50 sm:min-h-[144px] sm:gap-6 sm:pe-6"
                >
                  <span className="relative w-32 shrink-0 self-stretch overflow-hidden bg-[#FFF4E8] sm:w-40">
                    <img
                      src="/images/onboarding-get-help.jpg"
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col justify-center py-5 sm:py-6">
                    <p className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-[22px]">
                      {t("onboarding.getHelpFirst", { defaultValue: "Get help" })}
                    </p>
                    <p className="mt-1.5 text-[14.5px] leading-snug text-zinc-600 dark:text-zinc-400 sm:text-[15px]">
                      {t("onboarding.getHelpFirstHint", {
                        defaultValue: "Find someone nearby to help with a task.",
                      })}
                    </p>
                  </div>
                  <span className="my-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 transition-all duration-200 group-hover:bg-orange-500 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-400 dark:group-hover:bg-orange-500 dark:group-hover:text-white sm:h-11 sm:w-11">
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRole("freelancer");
                    setError("");
                    goToRegisterStep("categories");
                  }}
                  className="group relative flex min-h-[124px] w-full items-stretch gap-5 overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-0 pe-5 text-start shadow-[0_4px_16px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/80 hover:shadow-[0_16px_38px_-12px_rgba(16,185,129,0.3)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-emerald-500/50 sm:min-h-[144px] sm:gap-6 sm:pe-6"
                >
                  <span className="relative w-32 shrink-0 self-stretch overflow-hidden bg-[#ECFDF5] sm:w-40">
                    <img
                      src="/images/onboarding-help-others.jpg"
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col justify-center py-5 sm:py-6">
                    <p className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-[22px]">
                      {t("onboarding.helpOthersFirst", { defaultValue: "Help others" })}
                    </p>
                    <p className="mt-1.5 text-[14.5px] leading-snug text-zinc-600 dark:text-zinc-400 sm:text-[15px]">
                      {t("onboarding.helpOthersFirstHint", {
                        defaultValue: "Find nearby tasks you can help with.",
                      })}
                    </p>
                  </div>
                  <span className="my-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 transition-all duration-200 group-hover:bg-emerald-600 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-400 dark:group-hover:bg-emerald-600 dark:group-hover:text-white sm:h-11 sm:w-11">
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </span>
                </button>
              </div>
              <p className="mt-5 text-center text-sm font-medium text-zinc-500 dark:text-zinc-400">
                {t("onboarding.switchAnytime", {
                  defaultValue: "You can switch anytime.",
                })}
              </p>
            </div>
          )}

          <div>
            {error && (
              <div className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                <p>{error}</p>
                {alreadyRegisteredError && accountMode === "signup" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMode("signin");
                      setError("");
                      setAlreadyRegisteredError(false);
                    }}
                    className="mt-2 inline-flex font-bold text-orange-700 underline underline-offset-2 hover:text-orange-800 dark:text-orange-300"
                  >
                    {t("onboarding.signInWithEmailInstead", {
                      defaultValue: "Sign in with this email instead",
                    })}
                  </button>
                ) : null}
              </div>
            )}

            {step === "details" && (
              <div className="space-y-4">
                <FloatingLabelInput
                  id={`${idPrefix}fullName`}
                  ref={fullNameRef}
                  label={t("onboarding.fullName")}
                  name="name"
                  autoComplete="name"
                  autoCapitalize="words"
                  autoCorrect="off"
                  autoFocus
                  enterKeyHint="next"
                  inputMode="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (cityInputRef.current) {
                      focusRegisterField(cityInputRef.current);
                      return;
                    }
                    const tryFocusCity = (attempt: number) => {
                      if (cityInputRef.current) {
                        focusRegisterField(cityInputRef.current);
                        return;
                      }
                      if (attempt >= 20) return;
                      window.setTimeout(() => tryFocusCity(attempt + 1), 80);
                    };
                    tryFocusCity(0);
                  }}
                />

                <CreateJobCityAutocomplete
                  size="compact"
                  label={t("onboarding.city")}
                  confirmedCity={citySelection?.label ?? cityDraft}
                  isConfirmed={cityConfirmed}
                  onPickCity={(selection) => {
                    setCitySelection(selection);
                    setCityDraft(selection.label || "");
                  }}
                  onInvalidateSelection={() => setCitySelection(null)}
                  onInputChange={setCityDraft}
                  inputRef={cityInputRef}
                  enterKeyHint="next"
                  onInputKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    if (!fullName.trim() || !hasCity) return;
                    e.preventDefault();
                    void handleNameCitySubmit();
                  }}
                />
                <p className="text-xs font-medium text-muted-foreground">
                  {t("onboarding.cityHint", {
                    defaultValue: "Pick a city from the list.",
                  })}
                </p>
              </div>
            )}

            {step === "need" && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-6">
                  {ONBOARDING_CATEGORY_OPTIONS.map((item) => {
                    const selected = needCategories.includes(item.id);
                    const label = item.isSub
                      ? t(`otherHelpSubcategories.${item.id}`, { defaultValue: item.label })
                      : t(`feed.categories.${item.id}`, { defaultValue: item.label });
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setNeedCategories((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id],
                          );
                          setError("");
                        }}
                        aria-pressed={selected}
                        className="group flex flex-col items-center gap-2.5 bg-transparent p-1 text-center focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            "relative h-20 w-20 shrink-0 rounded-full transition-all duration-200 sm:h-[88px] sm:w-[88px]",
                            selected
                              ? "scale-[1.04] shadow-lg shadow-orange-500/25"
                              : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
                          )}
                        >
                          <img
                            src={categoryIllustrationSrc(item.id)}
                            alt=""
                            className="h-full w-full rounded-full object-cover"
                          />
                          {selected ? (
                            <span className="absolute -end-0.5 -top-0.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-white shadow-md">
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            "max-w-[120px] text-[12.5px] leading-tight transition-colors sm:text-[13px]",
                            selected
                              ? "font-bold text-orange-700 dark:text-orange-400"
                              : "font-semibold text-zinc-700 dark:text-zinc-300",
                          )}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <FloatingLabelInput
                  id={`${idPrefix}needNote`}
                  label={t("onboarding.needNote", { defaultValue: "Anything specific? (optional)" })}
                  value={needNote}
                  onChange={(e) => setNeedNote(e.target.value)}
                  enterKeyHint="go"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    void handleNeedContinue();
                  }}
                />
              </div>
            )}

            {step === "categories" && (
              <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-6">
                {ONBOARDING_CATEGORY_OPTIONS.map((item) => {
                  const selected = item.isSub
                    ? otherHelpSubs.includes(item.id)
                    : categories.includes(item.id);
                  const label = item.isSub
                    ? t(`otherHelpSubcategories.${item.id}`, {
                        defaultValue: item.label,
                      })
                    : t(`feed.categories.${item.id}`, {
                        defaultValue: item.label,
                      });
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.isSub) {
                          setOtherHelpSubs((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id],
                          );
                        } else {
                          setCategories((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id],
                          );
                        }
                        setError("");
                      }}
                      aria-pressed={selected}
                      className="group flex flex-col items-center gap-2.5 bg-transparent p-1 text-center focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          "relative h-20 w-20 shrink-0 rounded-full transition-all duration-200 sm:h-[88px] sm:w-[88px]",
                          selected
                            ? "scale-[1.04] shadow-lg shadow-emerald-600/25"
                            : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
                        )}
                      >
                        <img
                          src={categoryIllustrationSrc(item.id)}
                          alt=""
                          className="h-full w-full rounded-full object-cover"
                        />
                        {selected ? (
                          <span className="absolute -end-0.5 -top-0.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "max-w-[120px] text-[12.5px] leading-tight transition-colors sm:text-[13px]",
                          selected
                            ? "font-bold text-emerald-700 dark:text-emerald-400"
                            : "font-semibold text-zinc-700 dark:text-zinc-300",
                        )}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {step === "account" && (
              <div className={cn(embedded ? "space-y-3 md:space-y-4" : "space-y-4")}>
                <Button
                  type="button"
                  variant="ghost"
                  className={cn(
                    "w-full font-semibold transition",
                    embedded ? "mb-1 h-11 rounded-xl md:h-12" : "mb-2 rounded-full border shadow-none",
                    embedded
                      ? "border border-zinc-200/90 bg-white text-zinc-900 shadow-sm hover:bg-zinc-50 hover:text-zinc-950 active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      : "border-0 bg-zinc-100 text-black hover:bg-zinc-200 hover:text-black dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700 dark:hover:text-white",
                  )}
                  onClick={handleGoogleSignUp}
                  disabled={loading}
                >
                  <GoogleIcon className="mr-2 h-5 w-5" />
                  {t("onboarding.googleContinue")}
                </Button>
                <div className={cn("relative", embedded ? "mb-3 mt-2.5 md:my-4" : "mb-6 mt-4")}>
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-zinc-200/80 dark:border-zinc-800" />
                  </div>
                  <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-[0.14em]">
                    <span className={cn("rounded-full px-2.5 text-zinc-600 dark:text-zinc-400", embedded ? "bg-white dark:bg-zinc-800" : "bg-card")}>{t("onboarding.orEmail")}</span>
                  </div>
                </div>

                <FloatingLabelInput
                  id={`${idPrefix}email`}
                  ref={emailRef}
                  label={t("onboarding.email")}
                  type="email"
                  name="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus={!embedded}
                  enterKeyHint="next"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    focusRegisterField(passwordRef.current);
                  }}
                />

                <div className="relative">
                  <FloatingLabelInput
                    id={`${idPrefix}password`}
                    ref={passwordRef}
                    label={t("onboarding.password")}
                    type={showPassword ? "text" : "password"}
                    name={accountMode === "signin" ? "current-password" : "new-password"}
                    autoComplete={accountMode === "signin" ? "current-password" : "new-password"}
                    enterKeyHint="go"
                    className="pe-12"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      if (accountMode === "signin") {
                        void handleSignIn();
                      } else {
                        void handleRegister();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={
                      showPassword
                        ? t("onboarding.hidePassword", { defaultValue: "Hide password" })
                        : t("onboarding.showPassword", { defaultValue: "Show password" })
                    }
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>

                {accountMode === "signup" ? (
                <label className="flex cursor-pointer items-start gap-2 pt-0.5">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-orange-600"
                    checked={agreeTerms}
                    onChange={(event) => {
                      setAgreeTerms(event.target.checked);
                      if (event.target.checked) setError("");
                    }}
                  />
                  <span className="text-[12px] font-medium leading-snug text-zinc-600 dark:text-zinc-400">
                    {t("legalAcceptance.oneCheckbox", { defaultValue: "I am 18+ and agree to the" })}{" "}
                    <Link
                      to="/terms"
                      target="_blank"
                      className="font-semibold text-orange-700 underline underline-offset-2 dark:text-orange-400"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {t("legalHub.documents.terms")}
                    </Link>{" "}
                    {t("legalAcceptance.and")}{" "}
                    <Link
                      to="/privacy"
                      target="_blank"
                      className="font-semibold text-orange-700 underline underline-offset-2 dark:text-orange-400"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {t("legalHub.documents.privacy")}
                    </Link>
                    .
                  </span>
                </label>
                ) : null}

                {embedded ? (
                  <>
                    <Button
                      onClick={() => void (accountMode === "signin" ? handleSignIn() : handleRegister())}
                      disabled={
                        loading ||
                        !email.trim() ||
                        !password.trim() ||
                        (accountMode === "signup" && !agreeTerms)
                      }
                      className="mt-1 h-11 w-full rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] font-semibold text-white shadow-[0_14px_28px_-12px_rgba(249,115,22,0.8)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-85 md:mt-2 md:h-12"
                    >
                      {accountMode === "signin"
                        ? loading
                          ? t("auth.signingIn", { defaultValue: "Signing in..." })
                          : t("auth.signIn", { defaultValue: "Sign in" })
                        : loading
                          ? t("onboarding.creatingAccount")
                          : t("onboarding.createAccount")}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                    <p className="pt-1 text-center text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {accountMode === "signin"
                        ? t("onboarding.noAccountYet", { defaultValue: "New to Tebnu?" })
                        : t("onboarding.alreadyHaveAccount", {
                            defaultValue: "Already have an account?",
                          })}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMode((m) => (m === "signin" ? "signup" : "signin"));
                          setError("");
                          setAlreadyRegisteredError(false);
                        }}
                        className="font-bold text-orange-700 underline underline-offset-2 hover:text-orange-800 dark:text-orange-400"
                      >
                        {accountMode === "signin"
                          ? t("onboarding.createAccountLink", { defaultValue: "Create account" })
                          : t("auth.signIn", { defaultValue: "Sign in" })}
                      </button>
                    </p>
                  </>
                ) : null}
              </div>
            )}

          </div>
        </div>
        </main>

        {embedded && step === "account" ? null : (
        <div
          className={cn(
            embedded
              ? flush
                ? "sticky bottom-0 z-20 -mx-5 mt-4 bg-white px-5 pb-5 pt-3 dark:bg-zinc-900 sm:-mx-7 sm:px-7"
                : "sticky bottom-0 z-20 shrink-0 bg-transparent p-4"
              : "fixed inset-x-0 bottom-0 z-50 bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:left-[45%]",
          )}
        >
          <div className="mx-auto flex w-full max-w-[460px] gap-3">
            {step === "account" ? (
              <>
                {embedded ? null : (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => navigate("/")}
                  className={cn("flex-1", backBtnClass)}
                >
                  {t("onboarding.back")}
                </Button>
                )}
                <Button
                  onClick={() => void (accountMode === "signin" ? handleSignIn() : handleRegister())}
                  disabled={
                    loading ||
                    !email.trim() ||
                    !password.trim() ||
                    (accountMode === "signup" && !agreeTerms)
                  }
                  className={cn("flex-1", primaryBtnClass)}
                >
                  {accountMode === "signin"
                    ? loading
                      ? t("auth.signingIn", { defaultValue: "Signing in..." })
                      : t("auth.signIn", { defaultValue: "Sign in" })
                    : loading
                      ? t("onboarding.creatingAccount")
                      : t("onboarding.createAccount")}
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </>
            ) : step === "role" ? (
              <Button
                variant="outline"
                type="button"
                onClick={() => goToRegisterStep("account")}
                disabled={loading}
                className={cn("w-full", backBtnClass)}
              >
                {t("onboarding.back")}
              </Button>
            ) : step === "categories" ? (
              <>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => goToRegisterStep(stepBefore("categories"))}
                  disabled={loading}
                  className={cn("flex-1", backBtnClass)}
                >
                  {t("onboarding.back")}
                </Button>
                <Button
                  onClick={() => void handleCategoriesContinue()}
                  disabled={loading || (categories.length === 0 && otherHelpSubs.length === 0)}
                  className={cn("flex-1", primaryBtnClass)}
                >
                  {t("onboarding.continue")}
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </>
            ) : step === "need" ? (
              <>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => goToRegisterStep("details")}
                  disabled={loading}
                  className={cn("flex-1", backBtnClass)}
                >
                  {t("onboarding.back")}
                </Button>
                <Button
                  onClick={() => void handleNeedContinue()}
                  disabled={loading}
                  className={cn("flex-1", primaryBtnClass)}
                >
                  {needCategories.length > 0
                    ? t("onboarding.getStarted", { defaultValue: "Get started" })
                    : t("onboarding.skipNeed", { defaultValue: "Skip for now" })}
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => goToRegisterStep(stepBefore("details"))}
                  disabled={loading}
                  className={cn("flex-1", backBtnClass)}
                >
                  {t("onboarding.back")}
                </Button>
                <Button
                  onClick={() => void handleNameCitySubmit()}
                  disabled={loading || !fullName.trim() || !hasCity}
                  className={cn("flex-1", primaryBtnClass)}
                >
                  {t("onboarding.continue")}
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </>
            )}
          </div>
        </div>
        )}
      </div>
      </div>
    </div>
  );
}

