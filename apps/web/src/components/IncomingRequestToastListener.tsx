import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, MapPin, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DiscoverRequestHeroPlaceholder } from "@/components/discover/DiscoverRequestHeroWaves";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiPost } from "@/lib/api";
import { isJobOpenForDiscoverListing } from "@/lib/discoverOpenJobStatuses";
import {
  categoryIllustrationSrc,
  helpCategoryIdFromServiceDetails,
} from "@/lib/discoverCategoryTileIcons";
import { avatarUrl, mediaUrl } from "@/lib/imageTransform";
import { queryKeys } from "@/hooks/data/keys";
import type { DiscoverOpenHelpRequestRow } from "@/hooks/data/useDiscoverOpenHelpRequests";
import { useIsReceivingRequests } from "@/hooks/useIsReceivingRequests";
import { useRealtimeSubscription } from "@/hooks/useRealtimeSubscription";
import { jobRequestImageUrls } from "@/lib/openHelpRequestFeedPost";
import {
  formatOpenHelpRequestBudget,
  openHelpRequestDescription,
  openHelpRequestTitle,
} from "@/lib/openHelpRequestDisplay";
import { listingUserNotes } from "@/lib/localizedListingCopy";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import {
  canonicalJobServiceType,
  isServiceCategoryId,
  serviceCategoryLabel,
} from "@/lib/serviceCategories";
import type { ServiceCategoryId } from "@/lib/serviceCategories";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useContentTranslation } from "@/hooks/useContentTranslation";
import {
  feedCategoryLabel,
  feedLocationDisplayLabel,
} from "@/lib/globalFeedPostUi";
import { requestPostBudgetTextClass } from "@/lib/requestPostTheme";
import { bidirectionalTextProps } from "@/lib/textDirection";

const POLL_INTERVAL_MS = 6000;
const DISCOVER_POLL_LIMIT = 24;

type IncomingRequestToast = {
  id: string;
  jobId: string;
  inboundNotifId: string | null;
  clientName: string;
  clientPhoto: string | null;
  categoryLabel: string;
  categoryId: string | null;
  about: string;
  title: string;
  city: string | null;
  photoUrl: string | null;
  serviceDetails: Record<string, unknown> | null;
  budgetMin: number | null;
  budgetMax: number | null;
  budgetRateType: string | null;
  userNotes: string | null;
};

function declinedStorageKey(userId: string) {
  return `incoming-request-toast-declined:${userId}`;
}

function readDeclinedJobIds(userId: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(declinedStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(parsed) ? (parsed as string[]) : []);
  } catch {
    return new Set();
  }
}

function rememberDeclinedJob(userId: string, jobId: string) {
  const set = readDeclinedJobIds(userId);
  set.add(jobId);
  sessionStorage.setItem(
    declinedStorageKey(userId),
    JSON.stringify([...set]),
  );
}

function serviceDetailsRecord(
  raw: unknown,
): Record<string, unknown> | null {
  if (raw != null && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

function buildAboutLine(job: {
  location_city?: string | null;
  notes?: string | null;
  care_type?: string | null;
}): string {
  const notes = (job.notes ?? "").trim();
  if (notes) return notes.length > 72 ? `${notes.slice(0, 72)}…` : notes;
  const city = (job.location_city ?? "").trim();
  const care = (job.care_type ?? "").trim();
  if (city && care) return `${care} · ${city}`;
  if (city) return city;
  if (care) return care;
  return "New help request near you";
}

function rateTypeFromDetails(
  details: Record<string, unknown> | null,
  fallback?: string | null,
): string | null {
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim();
  const fromDetails = details?.rate_type ?? details?.budget_rate_type;
  return typeof fromDetails === "string" && fromDetails.trim()
    ? fromDetails.trim()
    : null;
}

function categoryLabelFor(serviceType: string | null | undefined): string {
  const t = (serviceType ?? "").trim();
  if (t && isServiceCategoryId(t)) {
    return serviceCategoryLabel(t as ServiceCategoryId);
  }
  return t ? t.replace(/_/g, " ") : "Help request";
}

function IncomingRequestToastCard({
  toast,
  onAccept,
  onDecline,
  onIgnore,
  busy,
}: {
  toast: IncomingRequestToast;
  onAccept: () => void;
  onDecline: () => void;
  onIgnore: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const categorySrc = categoryIllustrationSrc(
    canonicalJobServiceType(toast.categoryId, toast.serviceDetails),
    helpCategoryIdFromServiceDetails(toast.serviceDetails),
  );
  const customCategory =
    typeof toast.serviceDetails?.other_type === "string"
      ? toast.serviceDetails.other_type
      : typeof toast.serviceDetails?.custom_category === "string"
        ? toast.serviceDetails.custom_category
        : null;
  const categoryLabel = feedCategoryLabel(t, toast.categoryId, customCategory);
  const cityLabel = toast.city
    ? feedLocationDisplayLabel(t, toast.city)
    : null;
  const translation = useContentTranslation({
    contentKind: "job_request",
    contentId: toast.jobId,
    title: null,
    body: toast.userNotes,
    enabled: Boolean(toast.jobId && toast.userNotes),
    autoTranslate: Boolean(toast.userNotes),
  });
  const title = toast.title.trim();
  const about = (translation.displayBody ?? toast.userNotes ?? toast.about).trim();
  const preview =
    about && about.toLocaleLowerCase() !== title.toLocaleLowerCase() ? about : title;
  const previewLayout = bidirectionalTextProps(preview);
  const photoSrc = toast.photoUrl ? mediaUrl.hero(toast.photoUrl) : null;
  const budgetAmount = formatOpenHelpRequestBudget({
    budget_min: toast.budgetMin,
    budget_max: toast.budgetMax,
    budget_rate_type: toast.budgetRateType,
    service_details: toast.serviceDetails,
  });
  const budgetLabel = !budgetAmount
    ? null
    : budgetAmount === "Volunteer"
      ? t("createJob.budget.volunteer")
      : toast.budgetRateType === "per_hour"
        ? `${budgetAmount}/hr`
        : budgetAmount;

  return (
    <div
      role="alert"
      className={cn(
        "pointer-events-auto relative w-full max-w-[22rem] overflow-hidden rounded-[1.35rem]",
        "bg-white text-zinc-900 shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)]",
        "ring-1 ring-black/[0.06] dark:bg-[#1c1c1e] dark:text-white dark:ring-white/10",
        "animate-in fade-in slide-in-from-top-2 duration-300",
      )}
    >
      <div className="relative h-[8.5rem] overflow-hidden bg-orange-50 dark:bg-orange-950/40">
        {photoSrc ? (
          <>
            <img
              src={photoSrc}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md"
            />
            <img
              src={photoSrc}
              alt=""
              className="relative z-[1] h-full w-full object-contain"
            />
          </>
        ) : (
          <>
            <DiscoverRequestHeroPlaceholder
              serviceType={toast.categoryId}
              serviceDetails={toast.serviceDetails}
              className="absolute inset-0"
            />
            <img
              src={categorySrc}
              alt=""
              className="absolute inset-0 m-auto h-[6.25rem] w-[6.25rem] object-contain drop-shadow-md"
            />
          </>
        )}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-16 bg-gradient-to-t from-white via-white/70 to-transparent dark:from-[#1c1c1e] dark:via-[#1c1c1e]/80"
          aria-hidden
        />
        <button
          type="button"
          onClick={onIgnore}
          disabled={busy}
          className="absolute end-2.5 top-2.5 z-[3] flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/50 disabled:opacity-50"
          aria-label={t("incomingRequestToast.ignore")}
        >
          <X className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <span className="absolute start-2.5 top-2.5 z-[3] rounded-full bg-orange-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-sm">
          {t("incomingRequestToast.badge")}
        </span>
      </div>

      <div className="relative px-4 pb-4 pt-0">
        <div className="flex items-end gap-3">
          <Avatar className="-mt-7 h-12 w-12 ring-2 ring-white dark:ring-[#1c1c1e]">
            <AvatarImage
              src={
                toast.clientPhoto
                  ? avatarUrl.sm(toast.clientPhoto)
                  : undefined
              }
              alt=""
              className="object-cover"
            />
            <AvatarFallback className="bg-orange-100 text-sm font-bold text-orange-700 dark:bg-orange-950 dark:text-orange-200">
              {toast.clientName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 pb-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-[15px] font-bold leading-tight">
                {toast.clientName}
              </p>
              {budgetLabel ? (
                <span
                  className={cn(
                    "shrink-0 text-[14px] font-extrabold leading-tight tabular-nums",
                    requestPostBudgetTextClass,
                  )}
                >
                  {budgetLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[12px] font-semibold text-orange-600 dark:text-orange-400">
              <span className="truncate">{categoryLabel}</span>
              {cityLabel ? (
                <>
                  <span className="text-zinc-300 dark:text-zinc-600" aria-hidden>
                    ·
                  </span>
                  <MapPin className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                  <span className="truncate font-medium text-zinc-500 dark:text-zinc-400">
                    {cityLabel}
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {preview ? (
          <p
            {...previewLayout}
            className={cn(
              "mt-3 line-clamp-2 text-[13px] leading-snug text-zinc-600 dark:text-zinc-300",
              previewLayout.className,
            )}
          >
            {preview}
          </p>
        ) : null}

        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={onDecline}
            disabled={busy}
            className={cn(
              "flex-1 rounded-full bg-zinc-100 px-3 py-2.5 text-center",
              "text-[13px] font-bold text-zinc-700 transition",
              "hover:bg-zinc-200 active:scale-[0.98] disabled:opacity-50",
              "dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/15",
            )}
          >
            {t("incomingRequestToast.decline")}
          </button>
          <button
            type="button"
            onClick={onAccept}
            disabled={busy}
            className={cn(
              "flex flex-[1.35] items-center justify-center gap-1.5 rounded-full px-3 py-2.5",
              "bg-orange-600 text-[13px] font-bold text-white shadow-sm shadow-orange-600/25",
              "transition hover:bg-orange-500 active:scale-[0.98] disabled:opacity-50",
            )}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
            )}
            {t("incomingRequestToast.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function IncomingRequestToastListener() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const receiving = useIsReceivingRequests();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<IncomingRequestToast | null>(null);
  const [busy, setBusy] = useState(false);

  const knownJobIds = useRef<Set<string>>(new Set());
  const pollSeeded = useRef(false);
  const inFlight = useRef<Set<string>>(new Set());
  const toastVisible = useRef(false);

  const dismiss = useCallback(() => {
    setToast(null);
    setBusy(false);
    toastVisible.current = false;
  }, []);

  const showToast = useCallback(
    (
      row: DiscoverOpenHelpRequestRow,
      inboundNotifId: string | null = null,
    ) => {
      if (toastVisible.current) return;
      const serviceType = (row.service_type ?? "").trim() || null;
      const serviceDetails = serviceDetailsRecord(row.service_details);
      const photos = jobRequestImageUrls(serviceDetails);
      const generated = parseGeneratedPostCopy(row.ai_generated_copy);
      const userNotes =
        listingUserNotes(
          null,
          generated?.short_text,
          generated?.title,
          row.notes,
        ) || null;
      toastVisible.current = true;
      setToast({
        id: `${row.id}-${Date.now()}`,
        jobId: row.id,
        inboundNotifId,
        clientName:
          String(row.client_display_name ?? "").trim() ||
          t("incomingRequestToast.someoneNearby"),
        clientPhoto: row.client_photo_url ?? null,
        categoryLabel: categoryLabelFor(serviceType),
        categoryId: serviceType,
        title: openHelpRequestTitle(row, t),
        about:
          openHelpRequestDescription(row, t) ||
          buildAboutLine(row) ||
          t("incomingRequestToast.fallbackAbout"),
        city: (row.location_city ?? "").trim() || null,
        photoUrl: photos[0] ?? null,
        serviceDetails,
        budgetMin: row.budget_min ?? null,
        budgetMax: row.budget_max ?? null,
        budgetRateType: rateTypeFromDetails(
          serviceDetails,
          row.budget_rate_type,
        ),
        userNotes,
      });
    },
    [t],
  );

  const shouldSkipJob = useCallback(
    async (jobId: string, userId: string): Promise<boolean> => {
      if (knownJobIds.current.has(jobId) || inFlight.current.has(jobId)) {
        return true;
      }
      if (readDeclinedJobIds(userId).has(jobId)) return true;

      inFlight.current.add(jobId);
      try {
        const { data: existingConf } = await supabase
          .from("job_confirmations")
          .select("id")
          .eq("job_id", jobId)
          .eq("freelancer_id", userId)
          .maybeSingle();
        return Boolean(existingConf);
      } finally {
        inFlight.current.delete(jobId);
      }
    },
    [],
  );

  const considerDiscoverRow = useCallback(
    async (row: DiscoverOpenHelpRequestRow, inboundNotifId: string | null) => {
      const userId = user?.id;
      if (!userId || !receiving) return;
      if (!row.id || row.client_id === userId) return;
      if (row.status && !isJobOpenForDiscoverListing(row.status)) return;

      if (await shouldSkipJob(row.id, userId)) {
        knownJobIds.current.add(row.id);
        return;
      }

      knownJobIds.current.add(row.id);
      showToast(row, inboundNotifId);
    },
    [receiving, user?.id, shouldSkipJob, showToast],
  );

  const pollOpenRequests = useCallback(async () => {
    const userId = user?.id;
    if (!userId || !receiving) return;

    const { data, error } = await supabase.rpc("get_discover_open_help_requests", {
      p_limit: DISCOVER_POLL_LIMIT,
    });
    if (error) return;

    let rows = (data || []) as DiscoverOpenHelpRequestRow[];
    rows = rows.filter((r) => {
      if (!r.id || r.client_id === userId) return false;
      if (r.status == null || r.status === "") return true;
      return isJobOpenForDiscoverListing(String(r.status));
    });

    if (!pollSeeded.current) {
      for (const r of rows) knownJobIds.current.add(r.id);
      pollSeeded.current = true;
      return;
    }

    for (const row of rows) {
      if (!knownJobIds.current.has(row.id)) {
        await considerDiscoverRow(row, null);
        if (toastVisible.current) break;
      }
    }
  }, [receiving, user?.id, considerDiscoverRow]);

  useEffect(() => {
    if (!receiving) {
      pollSeeded.current = false;
      knownJobIds.current.clear();
      return;
    }
    pollSeeded.current = false;
    knownJobIds.current.clear();
    void pollOpenRequests();
    const id = window.setInterval(() => void pollOpenRequests(), POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [receiving, user?.id, pollOpenRequests]);

  const handleNotificationInsert = useCallback(
    async (payload: { new?: Record<string, unknown> }) => {
      const notif = payload.new;
      if (!notif?.job_id || !notif?.id) return;
      const jobId = String(notif.job_id);
      const notifId = String(notif.id);

      const { data: summary } = await supabase.rpc(
        "get_job_request_public_summary_for_match",
        { p_job_id: jobId },
      );
      const job = Array.isArray(summary) ? summary[0] : summary;
      if (!job?.id) return;

      const { data: clientProfile } = await supabase
        .from("profiles")
        .select("full_name, photo_url")
        .eq("id", job.client_id)
        .maybeSingle();

      const row: DiscoverOpenHelpRequestRow = {
        id: job.id,
        service_type: job.service_type,
        location_city: job.location_city,
        start_at: job.start_at ?? null,
        created_at: job.created_at ?? null,
        shift_hours: job.shift_hours ?? null,
        time_duration: job.time_duration ?? null,
        care_type: null,
        care_frequency: job.care_frequency ?? null,
        notes: job.notes,
        service_details: serviceDetailsRecord(job.service_details),
        budget_min: job.budget_min ?? null,
        budget_max: job.budget_max ?? null,
        budget_rate_type:
          typeof job.budget_rate_type === "string" ? job.budget_rate_type : null,
        client_id: job.client_id,
        client_display_name: clientProfile?.full_name ?? null,
        client_photo_url: clientProfile?.photo_url ?? null,
        status: "ready",
      };

      await considerDiscoverRow(row, notifId);
    },
    [considerDiscoverRow],
  );

  useRealtimeSubscription(
    {
      table: "job_candidate_notifications",
      event: "INSERT",
      filter: user?.id ? `freelancer_id=eq.${user.id}` : undefined,
      enabled: receiving && Boolean(user?.id),
    },
    handleNotificationInsert,
  );

  const handleAccept = useCallback(async () => {
    if (!toast || !user?.id) return;
    setBusy(true);
    const { jobId, inboundNotifId } = toast;
    try {
      if (inboundNotifId) {
        await apiPost(
          `/api/jobs/${jobId}/notifications/${inboundNotifId}/open`,
          {},
        );
        await apiPost(`/api/jobs/${jobId}/confirm`, {});
      } else {
        await apiPost(`/api/jobs/${jobId}/freelancer-confirm-open`, {});
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.discoverOpenHelpRequests(user.id),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.freelancerRequests(user.id),
      });
      addToast({
        title: "Request accepted",
        description: "Waiting for the client to confirm.",
        variant: "success",
        duration: 4000,
      });
      dismiss();
    } catch (err: unknown) {
      addToast({
        title: "Could not accept",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
      setBusy(false);
    }
  }, [toast, user?.id, queryClient, addToast, dismiss]);

  const handleDecline = useCallback(async () => {
    if (!toast || !user?.id) return;
    setBusy(true);
    const { jobId, inboundNotifId } = toast;
    try {
      if (inboundNotifId) {
        await apiPost(`/api/jobs/${jobId}/freelancer-decline`, {
          notifId: inboundNotifId,
        });
      } else {
        await apiPost(`/api/jobs/${jobId}/freelancer-decline-open`, {});
      }
      rememberDeclinedJob(user.id, jobId);
      knownJobIds.current.add(jobId);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.discoverOpenHelpRequests(user.id),
      });
      dismiss();
    } catch (err: unknown) {
      addToast({
        title: "Could not decline",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
      setBusy(false);
    }
  }, [toast, user?.id, queryClient, addToast, dismiss]);

  if (!receiving || !toast) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[55] flex justify-center px-3 md:justify-end md:px-5"
      style={{ top: "calc(var(--app-mobile-header-stack) + 0.5rem)" }}
      aria-live="polite"
    >
      <div className="w-full max-w-[22rem]">
        <IncomingRequestToastCard
          toast={toast}
          onAccept={() => void handleAccept()}
          onDecline={() => void handleDecline()}
          onIgnore={() => dismiss()}
          busy={busy}
        />
      </div>
    </div>
  );
}
