import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AiPostWriterDialog, AiWriteButton } from "@/components/compose/AiPostWriterDialog";
import { DescribeHelpFromPhotoButton } from "@/components/compose/DescribeHelpFromPhotoButton";
import { DualLocationPicker } from "@/components/DualLocationPicker";
import { CreateJobCityAutocomplete } from "@/components/CreateJobCityAutocomplete";
import { DiscoverNearbyRequestCard } from "@/components/discover/DiscoverHomePostedHelpRequests";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import type { CityPlaceSelection } from "@/lib/cityPlace";
import {
  ChevronRight,
  Loader2,
  Lightbulb,
  Sparkles,
  Check,
  ImagePlus,
  MapPin,
  Pencil,
  X,
} from "lucide-react";
import { HeaderBackChevron } from "@/components/HeaderBackChevron";
import { cn } from "@/lib/utils";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { useLiveJobCounts } from "@/hooks/data/useLiveJobCounts";
import { queryKeys } from "@/hooks/data/keys";
import { liveRequestPath } from "@/lib/jobRequestShare";
import { writeLiveRequestCache } from "@/lib/liveRequestCache";
import { fetchJobRequestForFeedById } from "@/lib/fetchJobRequestForFeed";
import { getLocationDataFromGps } from "@/lib/location";
import { roleAccountVerifyPath } from "@/lib/kyc";
import {
  chipsForCategory,
  followUpValueFilled,
  isMainRequestServiceType,
  isOtherRequestSubcategory,
  MAIN_REQUEST_SERVICE_TYPES,
  OTHER_REQUEST_SUBCATEGORIES,
  requiredFollowUpsForSlugs,
  resolveRequestCategoryPreset,
  type FollowUpDef,
} from "@/lib/requestHelpSuggestionCatalog";
import {
  buildAiWriterRequestDetails,
  buildCreateJobPayload,
  chipLabel,
  followUpOptionLabel,
  followUpPrompt,
  formatFollowUpValue,
  submitCreateJobRequest,
  taskSummaryFromDraft,
  type FollowUpAnswers,
} from "@/lib/createJobRequestSubmit";
import {
  clearCreateJobFormDraft,
  createJobFormDraftKey,
  loadActiveCreateJobFormDraft,
  loadCreateJobFormDraft,
  peekCreateJobUrlPreset,
  saveCreateJobFormDraft,
} from "@/lib/createJobFormDraft";
import {
  consumePendingGuestPostResume,
  writePendingGuestPostResume,
} from "@/lib/pendingGuestPostResume";
import { GuestPostRegisterModal } from "@/components/auth/GuestPostRegisterModal";
import { EmailVerifyDialog } from "@/components/EmailVerifyDialog";
import { isUserEmailConfirmed } from "@/lib/emailVerified";
import { clearOnboardingNeed, readOnboardingNeed } from "@/lib/onboardingNeed";

function TypeHelpIllustration({
  categoryId,
  className,
}: {
  categoryId: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative isolate block overflow-hidden rounded-full bg-transparent",
        className,
      )}
    >
      <img
        src={categoryIllustrationSrc(categoryId)}
        alt=""
        className="absolute inset-0 h-full w-full origin-center scale-[1.22] object-cover object-center"
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}

const JOB_CHOICE_IDLE =
  "border-2 border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:border-transparent dark:bg-white/[0.06] dark:shadow-none";

const TOTAL_STEPS = 4;
const MAX_CREATE_JOB_MEDIA = 5;
const PREVIEW_COL_CLASS = "hidden w-[22.5rem] shrink-0 xl:block";
const WHEN_OPTIONS = [
  { id: "now" as const, labelKey: "now", art: "/when-icons/now.jpg" },
  { id: "not_sure" as const, labelKey: "not_sure", art: "/when-icons/not_sure.jpg" },
];

const noFieldSpinnerClass =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

type CreateJobMediaDraft = {
  id: string;
  file: File;
  previewUrl: string;
  kind: "image" | "video";
};

interface JobData {
  service_type: string;
  location_city: string;
  location_city_confirmed: boolean;
  location_lat?: number | null;
  location_lng?: number | null;
  budget_amount: string;
  budget_rate_type: "per_hour" | "fixed" | "volunteer";
  when_timeframe: "now" | "not_sure";
  additional_notes: string;
  suggestion_slugs: string[];
  follow_up: FollowUpAnswers;
  service_details: {
    other_type?: string;
    from_address?: string;
    from_lat?: number;
    from_lng?: number;
    to_address?: string;
    to_lat?: number;
    to_lng?: number;
    description?: string;
  };
}

function emptyJobData(): JobData {
  return {
    service_type: "",
    location_city: "",
    location_city_confirmed: false,
    location_lat: null,
    location_lng: null,
    budget_amount: "",
    budget_rate_type: "per_hour",
    when_timeframe: "not_sure",
    additional_notes: "",
    suggestion_slugs: [],
    follow_up: {},
    service_details: {},
  };
}

function filterCreateJobMediaFiles(files: File[]): File[] {
  return files.filter(
    (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
  );
}

function revokeCreateJobMediaUrls(items: CreateJobMediaDraft[]) {
  for (const item of items) {
    URL.revokeObjectURL(item.previewUrl);
  }
}

function parseFollowUp(raw: unknown): FollowUpAnswers {
  if (!raw || typeof raw !== "object") return {};
  const out: FollowUpAnswers = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string") out[key] = value;
    else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      out[key] = value;
    }
  }
  return out;
}

function parsePersistedJobData(savedJobData: Record<string, unknown>): JobData {
  const loc = typeof savedJobData.location_city === "string" ? savedJobData.location_city : "";
  const slugs = Array.isArray(savedJobData.suggestion_slugs)
    ? savedJobData.suggestion_slugs.filter((s: unknown) => typeof s === "string")
    : [];
  return {
    ...emptyJobData(),
    service_type: typeof savedJobData.service_type === "string" ? savedJobData.service_type : "",
    location_city: loc,
    location_city_confirmed:
      typeof savedJobData.location_city_confirmed === "boolean"
        ? savedJobData.location_city_confirmed
        : !!loc,
    location_lat:
      typeof savedJobData.location_lat === "number" ? savedJobData.location_lat : null,
    location_lng:
      typeof savedJobData.location_lng === "number" ? savedJobData.location_lng : null,
    budget_amount: String(savedJobData.budget_amount || "").replace(/\D/g, ""),
    budget_rate_type:
      savedJobData.budget_rate_type === "fixed" || savedJobData.budget_rate_type === "volunteer"
        ? savedJobData.budget_rate_type
        : "per_hour",
    when_timeframe: savedJobData.when_timeframe === "now" ? "now" : "not_sure",
    additional_notes:
      typeof savedJobData.additional_notes === "string" ? savedJobData.additional_notes : "",
    suggestion_slugs: slugs,
    follow_up: parseFollowUp(savedJobData.follow_up),
    service_details:
      savedJobData.service_details &&
      typeof savedJobData.service_details === "object" &&
      !Array.isArray(savedJobData.service_details)
        ? (savedJobData.service_details as JobData["service_details"])
        : {},
  };
}

function jobDataFromStoredPayload(payload: Record<string, unknown>): JobData {
  return parsePersistedJobData(payload);
}

function storedDraftToState(draft: { step: number; payload: Record<string, unknown> }): {
  step: number;
  jobData: JobData;
} {
  const savedStep = Number(draft.step);
  return {
    step: savedStep >= 1 && savedStep <= TOTAL_STEPS ? savedStep : 1,
    jobData: jobDataFromStoredPayload(draft.payload),
  };
}

function emptyJobForCategory(serviceType: string, otherType?: string, locationFrom?: JobData): JobData {
  return {
    ...emptyJobData(),
    service_type: serviceType,
    location_city: locationFrom?.location_city ?? "",
    location_city_confirmed: locationFrom?.location_city_confirmed ?? false,
    location_lat: locationFrom?.location_lat ?? null,
    location_lng: locationFrom?.location_lng ?? null,
    service_details: otherType ? { other_type: otherType } : {},
  };
}

function initialCreateJobState(): { step: number; jobData: JobData } {
  const preset = peekCreateJobUrlPreset();
  if (preset) {
    const key = createJobFormDraftKey(preset.service_type, preset.other_type);
    const saved = loadCreateJobFormDraft(key);
    if (saved) return storedDraftToState(saved);
    return {
      step: preset.service_type !== "other_help" || preset.other_type ? 2 : 1,
      jobData: emptyJobForCategory(preset.service_type, preset.other_type),
    };
  }
  const active = loadActiveCreateJobFormDraft();
  if (active) {
    const restored = storedDraftToState(active);
    const isResume =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("resume") === "1";
    return isResume ? { ...restored, step: TOTAL_STEPS } : restored;
  }
  return { step: 1, jobData: emptyJobData() };
}

export default function CreateJobPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { addToast } = useToast();
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(() => initialCreateJobState().step);

  const [jobData, setJobData] = useState<JobData>(
    () => initialCreateJobState().jobData,
  );

  const { data: liveCounts = {} } = useLiveJobCounts();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [kycBlocked, setKycBlocked] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [savedLocationShown, setSavedLocationShown] = useState(false);
  const [savedLocationDismissed, setSavedLocationDismissed] = useState(false);
  const [composeMedia, setComposeMedia] = useState<CreateJobMediaDraft[]>([]);
  const [aiWriterOpen, setAiWriterOpen] = useState(false);
  const [verifyEmailOpen, setVerifyEmailOpen] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const autoSubmittedResumeRef = useRef(false);

  useEffect(() => {
    if (registerModalOpen && user?.id && profile?.id) {
      if (autoSubmittedResumeRef.current) return;
      autoSubmittedResumeRef.current = true;
      setRegisterModalOpen(false);
      consumePendingGuestPostResume();
      if (canProceed()) {
        void handleSubmit();
      }
    }
  }, [registerModalOpen, user?.id, profile?.id]);

  useEffect(() => {
    if (
      autoSubmittedResumeRef.current ||
      registerModalOpen ||
      searchParams.get("resume") !== "1" ||
      !user?.id ||
      !profile?.id ||
      step !== TOTAL_STEPS ||
      !canProceed()
    ) {
      return;
    }
    autoSubmittedResumeRef.current = true;
    consumePendingGuestPostResume();
    void handleSubmit();
  }, [registerModalOpen, searchParams, user?.id, profile?.id, step]);
  const [editingReview, setEditingReview] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null);
  const previewCreatedAtRef = useRef(new Date().toISOString());
  const composeMediaRef = useRef(composeMedia);
  composeMediaRef.current = composeMedia;

  const syncDescriptionFieldHeight = useCallback(() => {
    const el = descriptionTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    syncDescriptionFieldHeight();
  }, [jobData.additional_notes, step, syncDescriptionFieldHeight]);

  const prevStepRef = useRef<number | null>(null);
  const prevJobDataRef = useRef<string | null>(null);
  const isInitialMountRef = useRef(true);
  const submittingRef = useRef(false);
  const stepRef = useRef(step);
  const jobDataRef = useRef(jobData);
  stepRef.current = step;
  jobDataRef.current = jobData;

  useEffect(() => {
    return () => {
      revokeCreateJobMediaUrls(composeMediaRef.current);
    };
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      prevStepRef.current = step;
      prevJobDataRef.current = JSON.stringify(jobData);
      return;
    }
    const currentDataStr = JSON.stringify(jobData);
    if (prevStepRef.current === step && prevJobDataRef.current === currentDataStr) return;
    prevStepRef.current = step;
    prevJobDataRef.current = currentDataStr;
    const key = createJobFormDraftKey(jobData.service_type, jobData.service_details.other_type);
    if (key === "_") return;
    const timeoutId = setTimeout(() => {
      saveCreateJobFormDraft(key, step, { ...jobData });
    }, 150);
    return () => clearTimeout(timeoutId);
  }, [jobData, step]);

  useEffect(() => {
    if (
      step === 4 &&
      profile?.city &&
      !savedLocationShown &&
      !jobData.location_city &&
      !savedLocationDismissed
    ) {
      setJobData((prev) => ({
        ...prev,
        location_city: profile.city!,
        location_city_confirmed: true,
        location_lat: profile.location_lat ?? null,
        location_lng: profile.location_lng ?? null,
      }));
      setSavedLocationShown(true);
    }
  }, [step, profile?.city, savedLocationShown, jobData.location_city, savedLocationDismissed]);

  useEffect(() => {
    const raw = searchParams.get("category") || searchParams.get("service");
    const sub = searchParams.get("sub");
    const preset = resolveRequestCategoryPreset(raw, sub);
    const next = new URLSearchParams(searchParams);
    next.delete("category");
    next.delete("service");
    next.delete("sub");
    const shouldStrip = next.toString() !== searchParams.toString();

    if (preset) {
      const current = jobDataRef.current;
      const key = createJobFormDraftKey(preset.service_type, preset.other_type);
      const alreadyOnPreset =
        current.service_type === preset.service_type &&
        (preset.service_type !== "other_help" ||
          current.service_details.other_type === preset.other_type);
      if (!alreadyOnPreset) {
        const currentKey = createJobFormDraftKey(
          current.service_type,
          current.service_details.other_type,
        );
        if (currentKey !== "_") {
          saveCreateJobFormDraft(currentKey, stepRef.current, { ...current });
        }
        revokeCreateJobMediaUrls(composeMediaRef.current);
        setComposeMedia([]);
        const saved = loadCreateJobFormDraft(key);
        if (saved) {
          const restored = storedDraftToState(saved);
          setJobData(restored.jobData);
          setStep(restored.step);
        } else {
          setJobData(emptyJobForCategory(preset.service_type, preset.other_type));
          setStep(preset.service_type !== "other_help" || preset.other_type ? 2 : 1);
        }
      }
    }

    if (shouldStrip) {
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const need = readOnboardingNeed();
    if (!need?.note?.trim()) {
      if (need) clearOnboardingNeed();
      return;
    }
    setJobData((prev) =>
      prev.additional_notes.trim()
        ? prev
        : { ...prev, additional_notes: need.note!.trim() },
    );
    clearOnboardingNeed();
  }, []);

  const chosenCategoryLabel = useMemo(() => {
    if (!jobData.service_type) return "";
    if (jobData.service_type === "other_help" && jobData.service_details.other_type) {
      return t(`otherHelpSubcategories.${jobData.service_details.other_type}`);
    }
    return t(`feed.categories.${jobData.service_type}`);
  }, [jobData.service_type, jobData.service_details.other_type, t]);

  const chosenCategoryIllustrationId = useMemo(() => {
    if (!jobData.service_type) return null;
    if (jobData.service_type === "other_help" && jobData.service_details.other_type) {
      return jobData.service_details.other_type;
    }
    return jobData.service_type;
  }, [jobData.service_type, jobData.service_details.other_type]);

  const catalogChips = useMemo(
    () => chipsForCategory(jobData.service_type, jobData.service_details.other_type),
    [jobData.service_type, jobData.service_details.other_type],
  );
  const requiredFollowUps = useMemo(
    () =>
      requiredFollowUpsForSlugs(
        jobData.service_type,
        jobData.service_details.other_type,
        jobData.suggestion_slugs,
      ),
    [jobData.service_type, jobData.service_details.other_type, jobData.suggestion_slugs],
  );

  const chipPathComplete =
    jobData.suggestion_slugs.length > 0 &&
    requiredFollowUps.every((followUp) => {
      if (followUp.kind === "addresses") {
        return Boolean(
          jobData.service_details.from_address?.trim() &&
            jobData.service_details.to_address?.trim(),
        );
      }
      return followUpValueFilled(jobData.follow_up[followUp.key]);
    });

  const needStepValid =
    chipPathComplete ||
    jobData.additional_notes.trim().length > 0 ||
    composeMedia.length > 0;

  const renderShellTitle = useCallback(() => {
    const baseTitle =
      step >= 1 && step <= TOTAL_STEPS
        ? t(`createJob.titles.step${step}`)
        : t("createJob.titles.default");
    if (step > 1 && chosenCategoryLabel) {
      return (
        <span className="inline-flex items-center gap-2 align-middle justify-center md:justify-start">
          {chosenCategoryIllustrationId && (
            <TypeHelpIllustration
              categoryId={chosenCategoryIllustrationId}
              className="h-7 w-7 shrink-0"
            />
          )}
          <span>{chosenCategoryLabel}</span>
          <span className="opacity-60 font-medium mx-0.5">-</span>
          <span>{baseTitle}</span>
        </span>
      );
    }
    return <span>{baseTitle}</span>;
  }, [step, chosenCategoryLabel, chosenCategoryIllustrationId, t]);

  const stepTip =
    step >= 1 && step <= TOTAL_STEPS ? t(`createJob.tips.${step}`) : "";

  const selectLocationCity = useCallback((selection: CityPlaceSelection) => {
    setJobData((prev) => ({
      ...prev,
      location_city: selection.label.trim(),
      location_city_confirmed: true,
      location_lat: selection.lat,
      location_lng: selection.lng,
    }));
  }, []);

  const invalidateLocationCity = useCallback(() => {
    setJobData((prev) => ({
      ...prev,
      location_city: "",
      location_city_confirmed: false,
      location_lat: null,
      location_lng: null,
    }));
  }, []);

  const handleHeaderBack = useCallback(() => {
    if (step > 1) {
      setEditingReview(null);
      setStep((s) => s - 1);
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate("/client/home");
  }, [navigate, step]);

  const wizardNavBtnClass =
    "group relative flex h-[3.35rem] min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-2xl bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500 px-5 text-[15px] font-bold text-white shadow-md shadow-orange-500/25 transition-all hover:shadow-lg hover:shadow-orange-500/35 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-45 sm:h-14 sm:text-base";

  function canProceed(): boolean {
    switch (step) {
      case 1:
        if (isMainRequestServiceType(jobData.service_type)) return true;
        return (
          jobData.service_type === "other_help" &&
          isOtherRequestSubcategory(jobData.service_details.other_type)
        );
      case 2:
        return needStepValid;
      case 3:
        return jobData.when_timeframe === "now" || jobData.when_timeframe === "not_sure";
      case 4:
        return !!jobData.location_city.trim() && jobData.location_city_confirmed;
      default:
        return false;
    }
  }

  function updateField<K extends keyof JobData>(field: K, value: JobData[K]) {
    setJobData((prev) => ({ ...prev, [field]: value }));
  }

  function selectCategory(id: string) {
    const isOther = isOtherRequestSubcategory(id);
    const nextType = isOther ? "other_help" : id;
    const nextOther = isOther ? id : undefined;
    const nextKey = createJobFormDraftKey(nextType, nextOther);
    const prev = jobDataRef.current;
    const prevKey = createJobFormDraftKey(prev.service_type, prev.service_details.other_type);
    if (prevKey === nextKey) return;
    if (prevKey !== "_") {
      saveCreateJobFormDraft(prevKey, stepRef.current, { ...prev });
    }
    revokeCreateJobMediaUrls(composeMediaRef.current);
    setComposeMedia([]);
    const saved = loadCreateJobFormDraft(nextKey);
    if (saved) {
      setJobData(storedDraftToState(saved).jobData);
      return;
    }
    setJobData(emptyJobForCategory(nextType, nextOther, prev));
  }

  async function handleGetLocation() {
    setGettingLocation(true);
    try {
      const { city: cityName, lat, lng } = await getLocationDataFromGps();
      setJobData((prev) => ({
        ...prev,
        location_city: cityName,
        location_city_confirmed: true,
        location_lat: lat,
        location_lng: lng,
      }));
      addToast({
        title: t("createJob.toast.locationFound"),
        description: t("createJob.toast.locationSet", { city: cityName }),
        variant: "success",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("createJob.toast.locationFailed");
      addToast({
        title: t("createJob.toast.locationError"),
        description: message,
        variant: "error",
      });
    } finally {
      setGettingLocation(false);
    }
  }

  function toggleChip(slug: string) {
    setJobData((prev) => {
      const selected = prev.suggestion_slugs.includes(slug);
      const suggestion_slugs = selected
        ? prev.suggestion_slugs.filter((s) => s !== slug)
        : [...prev.suggestion_slugs, slug];
      const stillRequired = new Set(
        requiredFollowUpsForSlugs(prev.service_type, prev.service_details.other_type, suggestion_slugs).map(
          (f) => f.key,
        ),
      );
      const follow_up: FollowUpAnswers = {};
      for (const [key, value] of Object.entries(prev.follow_up)) {
        if (stillRequired.has(key)) follow_up[key] = value;
      }
      return { ...prev, suggestion_slugs, follow_up };
    });
  }

  function setFollowUp(key: string, value: string | string[]) {
    setJobData((prev) => ({
      ...prev,
      follow_up: { ...prev.follow_up, [key]: value },
    }));
  }

  function toggleFollowUpOption(followUp: FollowUpDef, option: string) {
    const current = jobData.follow_up[followUp.key];
    if (followUp.multi) {
      const list = Array.isArray(current) ? current : current ? [current] : [];
      const next = list.includes(option) ? list.filter((id) => id !== option) : [...list, option];
      setFollowUp(followUp.key, next);
      return;
    }
    setFollowUp(followUp.key, option);
  }

  function handleMediaPick(files: FileList | File[]) {
    const list = filterCreateJobMediaFiles(Array.from(files));
    if (list.length === 0) return;
    setComposeMedia((prev) => {
      const room = MAX_CREATE_JOB_MEDIA - prev.length;
      if (room <= 0) return prev;
      const next = list.slice(0, room).map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        kind: (file.type.startsWith("video/") ? "video" : "image") as "image" | "video",
      }));
      return [...prev, ...next];
    });
  }

  function removeComposeMedia(id: string) {
    setComposeMedia((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function applyProfilePlace() {
    if (!profile?.city) return;
    setJobData((prev) => ({
      ...prev,
      location_city: profile.city!,
      location_city_confirmed: true,
      location_lat: profile.location_lat ?? null,
      location_lng: profile.location_lng ?? null,
    }));
    setSavedLocationShown(true);
    setSavedLocationDismissed(false);
  }

  async function handleSubmit() {
    if (submittingRef.current || loading) return;
    if (!user?.id || !profile?.id) {
      const key = createJobFormDraftKey(
        jobData.service_type,
        jobData.service_details.other_type,
      );
      saveCreateJobFormDraft(key, TOTAL_STEPS, { ...jobData });
      writePendingGuestPostResume(
        "request",
        "/client/create?postType=request_help&resume=1",
      );
      setRegisterModalOpen(true);
      return;
    }
    if (!isUserEmailConfirmed(user)) {
      setVerifyEmailOpen(true);
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    setError("");
    setKycBlocked(false);
    const draft = {
      service_type: jobData.service_type,
      other_type: jobData.service_details.other_type,
      location_city: jobData.location_city,
      location_lat: jobData.location_lat,
      location_lng: jobData.location_lng,
      from_address: jobData.service_details.from_address,
      from_lat: jobData.service_details.from_lat,
      from_lng: jobData.service_details.from_lng,
      to_address: jobData.service_details.to_address,
      to_lat: jobData.service_details.to_lat,
      to_lng: jobData.service_details.to_lng,
      when_timeframe: jobData.when_timeframe,
      budget_amount: jobData.budget_amount,
      budget_rate_type: jobData.budget_rate_type,
      additional_notes: jobData.additional_notes,
      suggestion_slugs: jobData.suggestion_slugs,
      follow_up: jobData.follow_up,
      volunteering: jobData.budget_rate_type === "volunteer",
    };
    try {
      const result = await submitCreateJobRequest({
        userId: user.id,
        draft,
        media: composeMedia,
        onQualityBlocked: (note) => {
          addToast({
            title: "Post was removed",
            description: note,
            variant: "warning",
            duration: 12000,
          });
        },
      });
      if (!result.ok) {
        setError(result.message);
        if (result.kyc) setKycBlocked(true);
        addToast({
          title: result.kyc ? t("createJob.nav.verifyNow") : t("createJob.errors.failed"),
          description: result.message,
          variant: "error",
          duration: 12000,
        });
        submittingRef.current = false;
        setLoading(false);
        return;
      }
      const seededPayload = buildCreateJobPayload(draft, result.imageUrls);
      revokeCreateJobMediaUrls(composeMedia);
      setComposeMedia([]);
      clearCreateJobFormDraft(
        createJobFormDraftKey(jobData.service_type, jobData.service_details.other_type),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.jobs }),
        queryClient.invalidateQueries({ queryKey: queryKeys.communityFeed }),
        queryClient.invalidateQueries({ queryKey: queryKeys.community }),
        queryClient.invalidateQueries({ queryKey: ["liveJobCounts"] }),
      ]);
      const seededJob = {
        id: result.jobId,
        client_id: user.id,
        status: "notifying",
        service_type: seededPayload.service_type,
        service_details: seededPayload.service_details,
        location_city: seededPayload.location_city,
        location_lat: seededPayload.location_lat ?? jobData.location_lat ?? null,
        location_lng: seededPayload.location_lng ?? jobData.location_lng ?? null,
        notes: typeof seededPayload.notes === "string" ? seededPayload.notes : jobData.additional_notes.trim() || null,
        when_timeframe: seededPayload.when_timeframe,
        budget_min: seededPayload.budget_min ?? null,
        budget_max: seededPayload.budget_max ?? null,
        budget_rate_type: seededPayload.budget_rate_type ?? jobData.budget_rate_type,
        created_at: new Date().toISOString(),
      };
      writeLiveRequestCache(result.jobId, seededJob, []);
      void fetchJobRequestForFeedById(result.jobId, user.id).then((post) => {
        if (!post) return;
        queryClient.setQueryData(queryKeys.jobRequestById(result.jobId, user.id), post);
      });
      navigate(liveRequestPath(result.jobId), {
        replace: true,
        state: { job: seededJob },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : t("createJob.errors.failed");
      setError(message);
      addToast({
        title: t("createJob.errors.failed"),
        description: message,
        variant: "error",
        duration: 12000,
      });
      submittingRef.current = false;
      setLoading(false);
    }
  }

  const taskSummary =
    taskSummaryFromDraft({
      service_type: jobData.service_type,
      other_type: jobData.service_details.other_type,
      location_city: jobData.location_city,
      when_timeframe: jobData.when_timeframe,
      budget_amount: jobData.budget_amount,
      budget_rate_type: jobData.budget_rate_type,
      additional_notes: jobData.additional_notes,
      suggestion_slugs: jobData.suggestion_slugs,
      follow_up: jobData.follow_up,
      volunteering: jobData.budget_rate_type === "volunteer",
    }) || jobData.additional_notes.trim() || t("createJob.review.taskFallback");

  const whenSummary =
    jobData.when_timeframe === "now"
      ? t("createJob.when.options.now")
      : t("createJob.when.options.not_sure");

  const budgetSummary =
    jobData.budget_rate_type === "volunteer"
      ? t("createJob.budget.volunteer")
      : jobData.budget_amount.trim()
        ? `₪${jobData.budget_amount} ${
            jobData.budget_rate_type === "fixed"
              ? t("createJob.budget.fixed")
              : t("createJob.budget.perHour")
          }`
        : t("createJob.budget.none");

  const previewRow = useMemo((): DiscoverOpenHelpRequestRow => {
    const imageUrls = composeMedia
      .filter((item) => item.kind === "image")
      .map((item) => item.previewUrl);
    const payload = buildCreateJobPayload(
      {
        service_type: jobData.service_type || "other_help",
        other_type: jobData.service_details.other_type,
        location_city: jobData.location_city,
        location_lat: jobData.location_lat,
        location_lng: jobData.location_lng,
        from_address: jobData.service_details.from_address,
        from_lat: jobData.service_details.from_lat,
        from_lng: jobData.service_details.from_lng,
        to_address: jobData.service_details.to_address,
        to_lat: jobData.service_details.to_lat,
        to_lng: jobData.service_details.to_lng,
        when_timeframe: jobData.when_timeframe,
        budget_amount: jobData.budget_amount,
        budget_rate_type: jobData.budget_rate_type,
        additional_notes: jobData.additional_notes,
        suggestion_slugs: jobData.suggestion_slugs,
        follow_up: jobData.follow_up,
        volunteering: jobData.budget_rate_type === "volunteer",
      },
      imageUrls,
    );
    const details =
      payload.service_details && typeof payload.service_details === "object"
        ? (payload.service_details as Record<string, unknown>)
        : {};
    return {
      id: "create-job-preview",
      service_type: jobData.service_type || null,
      location_city:
        (payload.location_city as string | null) || jobData.location_city || null,
      start_at: (payload.start_at as string | null) ?? null,
      created_at: previewCreatedAtRef.current,
      shift_hours: null,
      time_duration: (payload.time_duration as string | null) ?? "1_2_hours",
      care_type: null,
      care_frequency: (payload.care_frequency as string | null) ?? "one_time",
      client_photo_url: profile?.photo_url ?? null,
      client_display_name: profile?.full_name ?? null,
      client_id: user?.id ?? null,
      is_verified: profile?.is_verified ?? null,
      status: "open",
      location_lat: jobData.location_lat ?? null,
      location_lng: jobData.location_lng ?? null,
      service_details: details,
      notes: typeof payload.notes === "string" ? payload.notes : jobData.additional_notes.trim() || null,
      when_timeframe: (payload.when_timeframe as string | null) ?? jobData.when_timeframe,
      budget_min: typeof payload.budget_min === "number" ? payload.budget_min : null,
      budget_max: typeof payload.budget_max === "number" ? payload.budget_max : null,
      budget_rate_type: typeof payload.budget_rate_type === "string" ? payload.budget_rate_type : jobData.budget_rate_type,
    };
  }, [composeMedia, jobData, profile, user?.id]);

  const selectedCategoryId =
    jobData.service_type === "other_help"
      ? jobData.service_details.other_type || ""
      : jobData.service_type;

  const categoryTiles = [
    ...MAIN_REQUEST_SERVICE_TYPES.map((id) => ({
      id,
      label: t(`feed.categories.${id}`),
    })),
    ...OTHER_REQUEST_SUBCATEGORIES.map((id) => ({
      id,
      label: t(`otherHelpSubcategories.${id}`),
    })),
  ];

  const mobileFixedBannerTopClass = "top-[env(safe-area-inset-top,0px)]";

  function renderFollowUp(followUp: FollowUpDef) {
    if (followUp.kind === "addresses") {
      return (
        <DualLocationPicker
          fromLabel={t("createJob.pickup.fromLabel")}
          toLabel={t("createJob.pickup.toLabel")}
          fromPlaceholder={t("createJob.pickup.fromPlaceholder")}
          toPlaceholder={t("createJob.pickup.toPlaceholder")}
          fromValue={{
            address: jobData.service_details.from_address || "",
            lat: jobData.service_details.from_lat,
            lng: jobData.service_details.from_lng,
          }}
          toValue={{
            address: jobData.service_details.to_address || "",
            lat: jobData.service_details.to_lat,
            lng: jobData.service_details.to_lng,
          }}
          onFromChange={(value) => {
            setJobData((prev) => ({
              ...prev,
              service_details: {
                ...prev.service_details,
                from_address: value.address,
                from_lat: value.lat,
                from_lng: value.lng,
              },
            }));
          }}
          onToChange={(value) => {
            setJobData((prev) => ({
              ...prev,
              service_details: {
                ...prev.service_details,
                to_address: value.address,
                to_lat: value.lat,
                to_lng: value.lng,
              },
            }));
          }}
        />
      );
    }
    if (followUp.options?.length) {
      const current = jobData.follow_up[followUp.key];
      const selected = Array.isArray(current) ? current : current ? [current] : [];
      return (
        <div className="flex flex-wrap gap-2">
          {followUp.options.map((option) => {
            const isSel = selected.includes(option);
            return (
              <button
                key={option}
                type="button"
                onClick={() => toggleFollowUpOption(followUp, option)}
                className={cn(
                  "rounded-full border px-3.5 py-2 text-sm font-semibold transition",
                  isSel
                    ? "border-transparent bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-foreground hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04]",
                )}
              >
                {followUpOptionLabel(option)}
              </button>
            );
          })}
        </div>
      );
    }
    const value = jobData.follow_up[followUp.key];
    return (
      <Textarea
        value={typeof value === "string" ? value : ""}
        onChange={(e) => setFollowUp(followUp.key, e.target.value)}
        placeholder={followUpPrompt(followUp.key)}
        className="min-h-[88px] resize-none rounded-2xl border-slate-200/90 bg-white text-base dark:border-white/[0.12] dark:bg-white/[0.04]"
      />
    );
  }

  function renderWhenBudget(compact = false) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-2.5">
          {WHEN_OPTIONS.map((opt) => {
            const isSel = jobData.when_timeframe === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateField("when_timeframe", opt.id)}
                className={cn(
                  "flex w-full items-center gap-3.5 rounded-[22px] border-2 bg-white p-3 text-left transition-all dark:bg-white/[0.04]",
                  compact ? "gap-3 p-2.5" : "sm:gap-4 sm:p-3.5",
                  isSel
                    ? opt.id === "now"
                      ? "border-orange-400 bg-orange-50 shadow-sm shadow-orange-500/10 dark:border-orange-400/70 dark:bg-orange-500/10"
                      : "border-emerald-500 bg-emerald-50 shadow-sm shadow-emerald-500/10 dark:border-emerald-400/70 dark:bg-emerald-500/10"
                    : "border-slate-200/90 hover:border-slate-300 dark:border-white/[0.12] dark:hover:border-white/20",
                )}
              >
                <img
                  src={opt.art}
                  alt=""
                  className={cn(
                    "shrink-0 rounded-2xl object-cover",
                    compact ? "h-14 w-14" : "h-[4.75rem] w-[4.75rem]",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold leading-tight text-foreground">
                    {t(`createJob.when.options.${opt.id}`)}
                  </span>
                  <span className="mt-0.5 block text-sm font-medium leading-snug text-muted-foreground">
                    {t(`createJob.when.hints.${opt.id}`)}
                  </span>
                </span>
                {isSel ? (
                  <Check
                    className={cn(
                      "h-5 w-5 shrink-0",
                      opt.id === "now" ? "text-orange-500" : "text-emerald-600",
                    )}
                    strokeWidth={2.75}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="space-y-1.5">
          <label className="ml-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            {t("createJob.budget.label")}
          </label>
          <div className={cn("flex flex-col gap-2", compact ? "" : "sm:flex-row")}>
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                ₪
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="200"
                value={jobData.budget_rate_type === "volunteer" ? "" : jobData.budget_amount}
                disabled={jobData.budget_rate_type === "volunteer"}
                onChange={(e) =>
                  updateField("budget_amount", e.target.value.replace(/\D/g, ""))
                }
                onPaste={(e) => {
                  e.preventDefault();
                  const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
                  updateField("budget_amount", pasted);
                }}
                onKeyDown={(e) => {
                  if (e.key.length === 1 && !/[0-9]/.test(e.key) && !e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                  }
                }}
                className={cn(
                  "h-14 w-full rounded-2xl border border-slate-200/90 bg-white pl-8 pr-4 text-lg font-medium text-foreground outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 disabled:opacity-50 dark:border-white/[0.12] dark:bg-white/[0.04]",
                  noFieldSpinnerClass,
                )}
              />
            </div>
            <select
              value={jobData.budget_rate_type}
              onChange={(e) => {
                const next = e.target.value as JobData["budget_rate_type"];
                setJobData((prev) => ({
                  ...prev,
                  budget_rate_type: next,
                  budget_amount: next === "volunteer" ? "" : prev.budget_amount,
                }));
              }}
              className="h-14 rounded-2xl border border-slate-200/90 bg-white px-3.5 text-base font-medium text-foreground outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 dark:border-white/[0.12] dark:bg-white/[0.04] sm:w-40"
            >
              <option value="per_hour">{t("createJob.budget.perHour")}</option>
              <option value="fixed">{t("createJob.budget.fixed")}</option>
              <option value="volunteer">{t("createJob.budget.volunteer")}</option>
            </select>
          </div>
          <p className="text-sm text-muted-foreground">{t("createJob.budget.optionalHint")}</p>
        </div>
      </div>
    );
  }

  function openMediaPicker() {
    mediaInputRef.current?.click();
  }

  function renderMediaPicker() {
    return (
      <div className="space-y-3">
        {composeMedia.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {composeMedia.map((item) => (
              <div
                key={item.id}
                className="relative aspect-square overflow-hidden rounded-2xl border border-slate-200/90 bg-muted/30 dark:border-white/[0.12]"
              >
                {item.kind === "image" ? (
                  <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <video src={item.previewUrl} className="h-full w-full object-cover" muted playsInline />
                )}
                <button
                  type="button"
                  onClick={() => removeComposeMedia(item.id)}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
                  aria-label={t("createJob.media.removeAria")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {composeMedia.length < MAX_CREATE_JOB_MEDIA ? (
          <Button
            type="button"
            variant="outline"
            className="h-14 w-full gap-2 rounded-2xl border-dashed text-base font-semibold"
            onClick={openMediaPicker}
          >
            <ImagePlus className="h-5 w-5" />
            {t("createJob.media.addButton")}
          </Button>
        ) : null}
      </div>
    );
  }

  function renderDescriptionEditor({ compact = false }: { compact?: boolean } = {}) {
    const textarea = (
      <Textarea
        ref={descriptionTextareaRef}
        placeholder={t("createJob.additional.placeholder")}
        value={jobData.additional_notes}
        rows={8}
        onChange={(e) => {
          updateField("additional_notes", e.target.value);
          const el = e.currentTarget;
          el.style.height = "auto";
          el.style.height = `${el.scrollHeight}px`;
        }}
        className={cn(
          "min-h-[13rem] overflow-hidden rounded-2xl border-slate-200/90 bg-white text-base leading-relaxed [field-sizing:content] dark:border-white/[0.12] dark:bg-white/[0.04]",
          "resize-none",
        )}
      />
    );
    const aiWrite = user && profile?.id ? (
      <AiWriteButton
        onClick={() => setAiWriterOpen(true)}
        hint={t("aiWriter.ctaHintRequest", {
          defaultValue: "Get a clear description helpers can act on",
        })}
      />
    ) : null;
    const photoDescribe = user && profile?.id ? (
      <DescribeHelpFromPhotoButton
        category={jobData.service_type}
        variant="inline"
        hasExistingText={jobData.additional_notes.trim().length > 0}
        onPhotoFile={(file) => handleMediaPick([file])}
        onDescription={(description) => updateField("additional_notes", description)}
      />
    ) : null;
    return (
      <div className="space-y-3">
        {compact ? null : (
          <p className="text-sm text-muted-foreground">{t("createJob.need.describeHint")}</p>
        )}
        {textarea}
        {aiWrite}
        <div className="px-1">{photoDescribe}</div>
      </div>
    );
  }

  function renderNeedFields({
    hideMedia = false,
    hideDescription = false,
  }: {
    hideMedia?: boolean;
    hideDescription?: boolean;
  } = {}) {
    return (
      <div className="space-y-5">
        {catalogChips.length > 0 ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {t("createJob.need.chipsHint")}
            </p>
            <div className="flex flex-wrap gap-2">
              {catalogChips.map((chip) => {
                const selected = jobData.suggestion_slugs.includes(chip.slug);
                return (
                  <button
                    key={chip.slug}
                    type="button"
                    onClick={() => toggleChip(chip.slug)}
                    className={cn(
                      "rounded-full border px-3.5 py-2 text-sm font-semibold transition",
                      selected
                        ? "border-transparent bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-foreground hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04]",
                    )}
                  >
                    {chipLabel(chip.slug)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {requiredFollowUps.map((followUp) => (
          <div key={followUp.key} className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {followUpPrompt(followUp.key)}
            </label>
            {renderFollowUp(followUp)}
          </div>
        ))}

        {hideDescription ? null : renderDescriptionEditor()}

        {hideMedia ? null : renderMediaPicker()}
      </div>
    );
  }

  return (
    <div
      data-create-job-no-mobile-header=""
      className="min-h-screen bg-slate-50/50 dark:bg-background pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] pt-0 md:pt-7"
    >
      <div className="md:hidden">
        <div
          className={cn(
            "fixed inset-x-0 z-20 border-b border-border/50 bg-slate-50/95 backdrop-blur-sm dark:bg-background/95",
            mobileFixedBannerTopClass,
          )}
        >
          <div className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-1 px-3 py-2.5 sm:px-4">
            <button
              type="button"
              className="-ms-1 inline-flex h-11 w-11 items-center justify-center text-foreground"
              onClick={handleHeaderBack}
              aria-label={t("createJob.nav.back")}
            >
              <HeaderBackChevron className="h-8 w-8" />
            </button>
            <div className="min-w-0 justify-self-center text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                {t("createJob.eyebrow")}
              </p>
              <h1 className="text-lg font-black leading-snug tracking-tight text-foreground sm:text-[1.35rem]">
                {renderShellTitle()}
              </h1>
            </div>
            <div aria-hidden />
          </div>
          <div className="px-3 pb-1.5 sm:px-4">
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors",
                    i < step ? "bg-emerald-500" : "bg-emerald-500/15 dark:bg-emerald-400/10",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="h-[5.5rem] shrink-0 sm:h-[5.75rem]" aria-hidden />
      </div>

      <div
        className={cn(
          "mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-4 pt-2 md:pt-0",
          "xl:max-w-[70rem] xl:flex-row xl:items-start xl:gap-10",
          aiWriterOpen && "md:ml-6 md:mr-[464px] md:w-auto xl:max-w-2xl xl:flex-col lg:ml-[max(1.5rem,calc((100vw-440px-42rem)/2))]",
        )}
      >
        <aside
          className={cn(
            PREVIEW_COL_CLASS,
            "sticky top-24 self-start",
            aiWriterOpen && "xl:hidden",
          )}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            {t("createJob.preview.title")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{t("createJob.preview.hint")}</p>
          <div className="pointer-events-none mt-4 select-none" aria-hidden>
            <DiscoverNearbyRequestCard row={previewRow} preview />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-6 xl:max-w-2xl">
        <div className="hidden min-w-0 flex-1 md:block">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            {t("createJob.eyebrow")}
          </p>
          <h1 className="text-xl font-black leading-snug tracking-tight text-foreground sm:text-[1.35rem]">
            {renderShellTitle()}
          </h1>
        </div>

        <div className="hidden md:block">
          <div className="flex gap-1" aria-hidden>
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors",
                  i < step
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)]"
                    : "bg-emerald-500/15 dark:bg-emerald-400/10",
                )}
              />
            ))}
          </div>
        </div>

        {stepTip ? (
          <div
            className={cn(
              "hidden gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:border-white/[0.12] dark:bg-white/[0.04] dark:shadow-none",
              "md:flex",
            )}
            role="note"
          >
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <p className="text-sm leading-snug text-slate-700 dark:text-slate-200">{stepTip}</p>
          </div>
        ) : null}

        <div className="animate-fade-in">
          <div>
            {error ? (
              <div className="mb-4 space-y-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                <p>{error}</p>
                {kycBlocked ? (
                  <Button
                    type="button"
                    className="h-11 rounded-xl bg-orange-600 font-bold text-white hover:bg-orange-700"
                    onClick={() => navigate(roleAccountVerifyPath(profile?.role ?? "client"))}
                  >
                    {t("createJob.nav.verifyNow")}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {step === 1 && (
              <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4 sm:gap-x-3 sm:gap-y-6 md:grid-cols-5">
                {categoryTiles.map((type) => {
                  const selected = selectedCategoryId === type.id;
                  const liveCount =
                    (isMainRequestServiceType(type.id) ? liveCounts[type.id] : liveCounts.other_help) || 0;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => selectCategory(type.id)}
                      aria-pressed={selected}
                      className="group flex flex-col items-center gap-2 bg-transparent p-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/65 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span
                        className={cn(
                          "relative h-[4.5rem] w-[4.5rem] shrink-0 rounded-full transition-all duration-200 sm:h-20 sm:w-20",
                          selected
                            ? "scale-[1.04] ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-50 dark:ring-offset-background"
                            : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
                        )}
                      >
                        <TypeHelpIllustration
                          categoryId={type.id}
                          className="h-full w-full"
                        />
                        {selected ? (
                          <span className="absolute -end-0.5 -top-0.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        ) : null}
                        {liveCount > 0 && isMainRequestServiceType(type.id) && !selected ? (
                          <span className="absolute -end-0.5 -top-0.5 z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-black text-white shadow-sm ring-2 ring-white dark:ring-background">
                            {liveCount}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "max-w-[6.5rem] text-[12px] font-semibold leading-tight sm:max-w-[7.5rem] sm:text-[13px]",
                          selected
                            ? "font-bold text-emerald-700 dark:text-emerald-400"
                            : "text-zinc-700 dark:text-zinc-300",
                        )}
                      >
                        {type.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {step === 2 && renderNeedFields()}
            {step === 3 && renderWhenBudget()}

            {step === 4 && (
              <div className="space-y-5">
                <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white dark:border-white/[0.12] dark:bg-white/[0.04]">
                  <div className="relative aspect-[16/9] bg-muted">
                    {composeMedia[0] ? (
                      composeMedia[0].kind === "image" ? (
                        <img src={composeMedia[0].previewUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <video src={composeMedia[0].previewUrl} className="h-full w-full object-cover" muted playsInline />
                      )
                    ) : chosenCategoryIllustrationId ? (
                      <img
                        src={categoryIllustrationSrc(chosenCategoryIllustrationId)}
                        alt=""
                        className="h-full w-full object-cover object-center"
                      />
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10">
                      <p className="text-sm font-bold text-white">{chosenCategoryLabel}</p>
                    </div>
                    {composeMedia.length === 0 ? (
                      <button
                        type="button"
                        onClick={openMediaPicker}
                        className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[13px] font-semibold text-zinc-800 shadow-md backdrop-blur-sm transition hover:bg-white active:scale-[0.98] dark:bg-zinc-900/90 dark:text-zinc-100"
                      >
                        <ImagePlus className="h-4 w-4" />
                        {t("createJob.media.addPhotos")}
                      </button>
                    ) : null}
                  </div>
                  {composeMedia.length > 0 ? (
                    <div className="flex gap-2 overflow-x-auto p-3">
                      {composeMedia.map((item) => (
                        <div key={item.id} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                          {item.kind === "image" ? (
                            <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <video src={item.previewUrl} className="h-full w-full object-cover" muted playsInline />
                          )}
                          <button
                            type="button"
                            onClick={() => removeComposeMedia(item.id)}
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
                            aria-label={t("createJob.media.removeAria")}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {composeMedia.length < MAX_CREATE_JOB_MEDIA ? (
                        <button
                          type="button"
                          onClick={openMediaPicker}
                          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-zinc-300 text-zinc-500 transition hover:border-orange-400 hover:text-orange-600 dark:border-white/15"
                          aria-label={t("createJob.media.addButton")}
                        >
                          <ImagePlus className="h-5 w-5" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className={cn("rounded-2xl p-4", JOB_CHOICE_IDLE)}>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {t("createJob.review.description")}
                  </p>
                  <div className="mt-3">
                    {renderDescriptionEditor({ compact: true })}
                  </div>
                </div>

                {[
                  { id: "task" as const, label: t("createJob.review.task"), value: taskSummary },
                  ...requiredFollowUps.flatMap((followUp) => {
                    if (followUp.kind === "addresses") {
                      const from = jobData.service_details.from_address?.trim() || "";
                      const to = jobData.service_details.to_address?.trim() || "";
                      const value = [from, to].filter(Boolean).join(" → ");
                      if (!value) return [];
                      return [
                        {
                          id: `follow-${followUp.key}` as const,
                          label: followUpPrompt(followUp.key),
                          value,
                        },
                      ];
                    }
                    const raw = jobData.follow_up[followUp.key];
                    if (!followUpValueFilled(raw) || raw == null) return [];
                    return [
                      {
                        id: `follow-${followUp.key}` as const,
                        label: followUpPrompt(followUp.key),
                        value: formatFollowUpValue(raw),
                      },
                    ];
                  }),
                  { id: "when" as const, label: t("createJob.review.when"), value: whenSummary },
                  { id: "budget" as const, label: t("createJob.review.budget"), value: budgetSummary },
                ].map((row) => (
                  <div
                    key={row.id}
                    className={cn("rounded-2xl p-4", JOB_CHOICE_IDLE)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{row.label}</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{row.value}</p>
                      </div>
                      <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                        onClick={() =>
                          setEditingReview((cur) => (cur === row.id ? null : row.id))
                        }
                        aria-label={t("createJob.savedLocation.change")}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                    {editingReview === row.id ? (
                      <div className="mt-4">
                        {row.id === "task" || row.id.startsWith("follow-")
                          ? renderNeedFields({ hideMedia: true, hideDescription: true })
                          : renderWhenBudget(true)}
                      </div>
                    ) : null}
                  </div>
                ))}

                <div className="space-y-2.5">
                  {profile?.city ? (
                    <button
                      type="button"
                      onClick={applyProfilePlace}
                      className={cn(
                        "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-all active:scale-[0.98]",
                        jobData.location_city === profile.city && jobData.location_city_confirmed
                          ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/25"
                          : "bg-white text-zinc-700 shadow-sm ring-1 ring-zinc-200/90 hover:bg-zinc-50 dark:bg-white/[0.06] dark:text-zinc-200 dark:ring-white/12",
                      )}
                    >
                      {jobData.location_city === profile.city && jobData.location_city_confirmed ? (
                        <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
                      )}
                      <span className="truncate">
                        {jobData.location_city === profile.city && jobData.location_city_confirmed
                          ? profile.city
                          : t("createJob.place.useProfile")}
                      </span>
                    </button>
                  ) : null}
                  <CreateJobCityAutocomplete
                    confirmedCity={jobData.location_city}
                    isConfirmed={jobData.location_city_confirmed}
                    onPickCity={selectLocationCity}
                    onInvalidateSelection={invalidateLocationCity}
                    gpsLoading={gettingLocation}
                    onGpsClick={handleGetLocation}
                    size="compact"
                  />
                </div>
              </div>
            )}

          </div>
        </div>
        </div>
      </div>

      <input
        ref={mediaInputRef}
        type="file"
        multiple
        accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleMediaPick(e.target.files);
          e.target.value = "";
        }}
      />

      <AiPostWriterDialog
        open={aiWriterOpen}
        onOpenChange={setAiWriterOpen}
        postType="request"
        firstName={profile?.full_name?.trim().split(/\s+/)[0] || null}
        draft={{
          description: jobData.additional_notes,
          location: jobData.location_city || undefined,
          details: buildAiWriterRequestDetails({
            categoryLabel: chosenCategoryLabel,
            taskSummary: taskSummaryFromDraft({
              service_type: jobData.service_type,
              other_type: jobData.service_details.other_type,
              location_city: jobData.location_city,
              when_timeframe: jobData.when_timeframe,
              budget_amount: jobData.budget_amount,
              budget_rate_type: jobData.budget_rate_type,
              additional_notes: jobData.additional_notes,
              suggestion_slugs: jobData.suggestion_slugs,
              follow_up: jobData.follow_up,
              volunteering: jobData.budget_rate_type === "volunteer",
            }),
            followUp: jobData.follow_up,
            fromAddress: jobData.service_details.from_address,
            toAddress: jobData.service_details.to_address,
            whenLabel: whenSummary,
            budgetLabel: budgetSummary,
            hasCustomBudget:
              jobData.budget_rate_type === "volunteer" ||
              Boolean(jobData.budget_amount.trim()),
            photoCount: composeMedia.length,
          }),
        }}
        onApply={({ post }) => updateField("additional_notes", post)}
      />

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-[140] bg-slate-50/95 backdrop-blur-xl dark:bg-background/95",
          aiWriterOpen && "md:mr-[464px]",
        )}
      >
        <div
          className={cn(
            "mx-auto flex w-full max-w-2xl items-end gap-3 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3",
            "xl:max-w-[70rem] xl:gap-10",
            aiWriterOpen && "xl:max-w-2xl",
          )}
        >
          <div className={cn(PREVIEW_COL_CLASS, aiWriterOpen && "xl:hidden")} aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-2 xl:max-w-2xl">
          {error ? (
            <div className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <p>{error}</p>
              {kycBlocked ? (
                <Button
                  type="button"
                  className="mt-2 h-10 rounded-xl bg-orange-600 font-bold text-white hover:bg-orange-700"
                  onClick={() => navigate(roleAccountVerifyPath(profile?.role ?? "client"))}
                >
                  {t("createJob.nav.verifyNow")}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="inline-flex h-[3.35rem] shrink-0 items-center gap-0.5 px-1 text-[15px] font-semibold text-zinc-700 transition-colors hover:text-zinc-900 active:scale-[0.98] dark:text-zinc-200 dark:hover:text-white sm:h-14"
            onClick={handleHeaderBack}
          >
            <HeaderBackChevron className="h-7 w-7" />
            {t("createJob.nav.back")}
          </button>
          <button
            type="button"
            className={cn(wizardNavBtnClass, "flex-1")}
            onClick={step === TOTAL_STEPS ? handleSubmit : () => setStep((s) => s + 1)}
            disabled={
              loading ||
              (!(step === TOTAL_STEPS && (!user?.id || !profile?.id)) && !canProceed())
            }
          >
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 via-transparent to-black/10" />
            <span className="relative z-10 inline-flex items-center">
              {step === TOTAL_STEPS ? (
                loading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                ) : (
                  <>
                    {t("createJob.nav.submit")}
                    <Sparkles className="ml-1.5 h-5 w-5 text-white" />
                  </>
                )
              ) : (
                <>
                  {t("createJob.nav.next")}
                  <ChevronRight className="ml-1 h-5 w-5" />
                </>
              )}
            </span>
          </button>
          </div>
          </div>
        </div>
      </div>
      <EmailVerifyDialog
        open={verifyEmailOpen}
        email={user?.email}
        onOpenChange={setVerifyEmailOpen}
      />
      <GuestPostRegisterModal
        open={registerModalOpen}
        kind="request"
        onOpenChange={setRegisterModalOpen}
      />
    </div>
  );
}
