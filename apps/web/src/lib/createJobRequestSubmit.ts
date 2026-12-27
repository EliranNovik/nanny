import i18n from "@/i18n";
import { apiUrl, PRODUCTION_API_BASE } from "@/lib/api";
import { jobRequestCoordinates } from "@/lib/createJobFromRequestHelpCompose";
import { schedulePublishedPostReview } from "@/lib/qualityReview";
import { computeJobStartAtFromWhen } from "@/lib/createJobWhen";
import { originalServiceTypeFromDetails } from "@/lib/serviceCategories";
import {
  REQUEST_HELP_FOLLOW_UP_LABELS,
  REQUEST_HELP_OPTION_LABELS,
  REQUEST_HELP_TASK_LABELS,
} from "@/lib/requestHelpSuggestionLabels";
import { chipsForCategory } from "@/lib/requestHelpSuggestionCatalog";
import { getSupabaseSession, supabase } from "@/lib/supabase";
import type { RequestHelpTimeframe } from "@/lib/requestHelpWhen";
import {
  buildPostTextInputFromProfile,
  generatePostText,
} from "@/utils/postTextTemplates";
import { originalLanguageForUserText } from "@/lib/detectTextLocale";

export { CREATE_JOB_FORM_STORAGE_KEY } from "@/lib/createJobFormDraft";
export const CREATE_REQUEST_PATH = "/client/create?postType=request_help";
export const CONFIRM_WINDOW_SECONDS = 90;

export function createRequestHref(opts?: {
  category?: string | null;
  service?: string | null;
  sub?: string | null;
}): string {
  const qs = new URLSearchParams({ postType: "request_help" });
  const category = opts?.category?.trim();
  const service = opts?.service?.trim();
  const sub = opts?.sub?.trim();
  if (category) qs.set("category", category);
  else if (service) qs.set("service", service);
  if (sub) qs.set("sub", sub);
  return `/client/create?${qs.toString()}`;
}

export type FollowUpAnswers = Record<string, string | string[]>;

export type CreateJobRequestDraft = {
  service_type: string;
  other_type?: string;
  location_city: string;
  location_lat?: number | null;
  location_lng?: number | null;
  from_address?: string;
  from_lat?: number;
  from_lng?: number;
  to_address?: string;
  to_lat?: number;
  to_lng?: number;
  when_timeframe: "now" | "not_sure";
  budget_amount: string;
  budget_rate_type: "per_hour" | "fixed" | "volunteer";
  additional_notes: string;
  suggestion_slugs: string[];
  follow_up: FollowUpAnswers;
  volunteering: boolean;
};

type CreateJobMediaDraft = {
  file: File;
  kind: "image" | "video";
};

function isNetworkOrServerFailure(status: number | null, error: unknown): boolean {
  if (status == null || status === 0) return true;
  // 405 = this host has no POST handler (SPA/static), so retry the real API / direct insert.
  if (status === 404 || status === 405 || status >= 500) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch|network error|cannot connect|method not allowed/i.test(message);
}

function jobImageStoragePathFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const markers = [
    "/object/public/job-images/",
    "/object/sign/job-images/",
    "/object/authenticated/job-images/",
  ];
  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx >= 0) {
      const path = trimmed.slice(idx + marker.length).split("?")[0];
      return path ? decodeURIComponent(path) : null;
    }
  }
  return null;
}

async function removeUploadedJobImages(urls: string[]): Promise<void> {
  const paths = urls
    .map(jobImageStoragePathFromUrl)
    .filter((path): path is string => Boolean(path));
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from("job-images").remove(paths);
  if (error) {
    console.error("[createJobRequest] failed to clean up uploaded images:", error);
  }
}

function isKycError(message: string): boolean {
  return /kyc|verif(y|ication)|identity/i.test(message);
}

async function captureVideoPosterBlob(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = url;
    const cleanup = () => URL.revokeObjectURL(url);
    const fail = () => {
      cleanup();
      resolve(null);
    };
    video.addEventListener("error", fail);
    video.addEventListener("loadeddata", () => {
      try {
        video.currentTime = Math.min(0.25, Number.isFinite(video.duration) ? video.duration : 0.25);
      } catch {
        fail();
      }
    });
    video.addEventListener("seeked", () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          fail();
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve(blob);
          },
          "image/jpeg",
          0.82,
        );
      } catch {
        fail();
      }
    });
  });
}

export async function uploadCreateJobMedia(
  userId: string,
  media: CreateJobMediaDraft[],
): Promise<string[]> {
  const urls: string[] = [];
  for (const item of media) {
    const fileExt = item.file.name.split(".").pop() || (item.kind === "video" ? "mp4" : "jpg");
    const filePath = `${userId}/${crypto.randomUUID()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from("job-images")
      .upload(filePath, item.file, {
        contentType: item.file.type || undefined,
      });
    if (uploadError) throw uploadError;
    const {
      data: { publicUrl },
    } = supabase.storage.from("job-images").getPublicUrl(filePath);
    urls.push(publicUrl);

    if (item.kind === "video") {
      const poster = await captureVideoPosterBlob(item.file);
      if (poster) {
        const posterPath = `${filePath}.jpg`;
        await supabase.storage.from("job-images").upload(posterPath, poster, {
          contentType: "image/jpeg",
          upsert: true,
        });
        const {
          data: { publicUrl: posterUrl },
        } = supabase.storage.from("job-images").getPublicUrl(posterPath);
        urls.push(posterUrl);
      }
    }
  }
  return urls;
}

function optionLabel(id: string): string {
  return REQUEST_HELP_OPTION_LABELS[id] ?? id.replace(/_/g, " ");
}

export function formatFollowUpValue(value: string | string[]): string {
  const parts = Array.isArray(value) ? value : [value];
  return parts
    .map((part) => optionLabel(part.trim()))
    .filter(Boolean)
    .join(", ");
}

export function taskSummaryFromDraft(draft: CreateJobRequestDraft): string {
  const chips = chipsForCategory(draft.service_type, draft.other_type);
  const labels = draft.suggestion_slugs
    .map((slug) => {
      const known = chips.find((chip) => chip.slug === slug);
      return known ? REQUEST_HELP_TASK_LABELS[slug] ?? slug.replace(/_/g, " ") : null;
    })
    .filter((label): label is string => Boolean(label));
  return labels.join(", ");
}

export function mappedServiceDetailAnswers(draft: CreateJobRequestDraft): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  const people = draft.follow_up.people_count ?? draft.follow_up.guests_count;
  if (followUpPresent(people)) mapped.people_count = people;
  const kids = draft.follow_up.kids_count;
  if (followUpPresent(kids)) mapped.kids_count = kids;
  const ages = draft.follow_up.children_ages;
  if (followUpPresent(ages)) {
    mapped.children_ages = ages;
    if (!mapped.kids_count && Array.isArray(ages)) mapped.kids_count = String(ages.length);
  }
  if (draft.from_address?.trim()) mapped.from_address = draft.from_address.trim();
  if (typeof draft.from_lat === "number") mapped.from_lat = draft.from_lat;
  if (typeof draft.from_lng === "number") mapped.from_lng = draft.from_lng;
  if (draft.to_address?.trim()) mapped.to_address = draft.to_address.trim();
  if (typeof draft.to_lat === "number") mapped.to_lat = draft.to_lat;
  if (typeof draft.to_lng === "number") mapped.to_lng = draft.to_lng;
  if (draft.additional_notes.trim()) mapped.description = draft.additional_notes.trim();
  return mapped;
}

function followUpPresent(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some((item) => typeof item === "string" && item.trim());
  return false;
}

export function buildCreateJobPayload(
  draft: CreateJobRequestDraft,
  imageUrls: string[],
): Record<string, unknown> {
  const volunteering = draft.budget_rate_type === "volunteer" || draft.volunteering;
  const budgetParsed = parseInt(draft.budget_amount, 10);
  const hasBudget =
    !volunteering &&
    draft.budget_amount.trim() !== "" &&
    Number.isFinite(budgetParsed) &&
    budgetParsed > 0;

  const whenTimeframe = draft.when_timeframe;
  const startAt = computeJobStartAtFromWhen(whenTimeframe as RequestHelpTimeframe, null);

  const coords = jobRequestCoordinates(
    { lat: draft.from_lat, lng: draft.from_lng },
    { lat: draft.location_lat, lng: draft.location_lng },
  );

  const followUpOut: Record<string, string> = {};
  for (const [key, value] of Object.entries(draft.follow_up)) {
    if (!followUpPresent(value)) continue;
    followUpOut[key] = formatFollowUpValue(value);
  }

  const serviceDetails: Record<string, unknown> = {
    ...(draft.service_type === "other_help" && draft.other_type
      ? { other_type: draft.other_type }
      : {}),
    ...(draft.service_type && draft.service_type !== "other_help"
      ? { original_service_type: draft.service_type }
      : {}),
    ...(draft.suggestion_slugs.length > 0 ? { suggestion_slugs: draft.suggestion_slugs } : {}),
    ...(Object.keys(followUpOut).length > 0 ? { follow_up: followUpOut } : {}),
    ...(taskSummaryFromDraft(draft) ? { task_summary: taskSummaryFromDraft(draft) } : {}),
    ...mappedServiceDetailAnswers(draft),
    ...(imageUrls.length > 0 ? { images: imageUrls } : {}),
    ...(volunteering ? { volunteering: true } : {}),
  };

  const payload: Record<string, unknown> = {
    service_type: draft.service_type,
    care_frequency: "one_time",
    time_duration: "1_2_hours",
    location_city: draft.location_city.trim(),
    ...coords,
    when_timeframe: whenTimeframe,
    start_at: startAt,
    service_details: serviceDetails,
    confirm_window_seconds: CONFIRM_WINDOW_SECONDS,
  };
  const notes = draft.additional_notes.trim().slice(0, 2000);
  if (notes) payload.notes = notes;

  if (hasBudget) {
    payload.budget_min = budgetParsed;
    payload.budget_rate_type = draft.budget_rate_type;
    if (draft.budget_rate_type === "fixed") {
      payload.budget_max = budgetParsed;
    }
  }

  return payload;
}

type PostJobResult = { job_id: string; confirm_ends_at: string };

const POST_TIMEOUT_MS = 20_000;
const DUPLICATE_WINDOW_MS = 90_000;

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function asServiceDetails(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function jobRequestFingerprint(row: {
  service_type?: unknown;
  location_city?: unknown;
  notes?: unknown;
  budget_min?: unknown;
  service_details?: unknown;
}): string {
  const details = asServiceDetails(row.service_details);
  const service = (
    originalServiceTypeFromDetails(details) || String(row.service_type || "")
  )
    .trim()
    .toLowerCase();
  const city = String(row.location_city || "").trim().toLowerCase();
  const notes = String(row.notes || "").replace(/\s+/g, " ").trim();
  const budget = row.budget_min == null ? "" : String(row.budget_min);
  const slugs = Array.isArray(details.suggestion_slugs)
    ? details.suggestion_slugs.map((item) => String(item)).join(",")
    : "";
  return [service, city, notes, budget, slugs].join("\n");
}

async function findRecentMatchingJob(
  userId: string,
  payload: Record<string, unknown>,
): Promise<PostJobResult | null> {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const { data, error } = await supabase
    .from("job_requests")
    .select("id, confirm_ends_at, notes, location_city, service_type, service_details, budget_min")
    .eq("client_id", userId)
    .in("status", ["ready", "notifying", "confirmations_closed"])
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(8);
  if (error || !data?.length) return null;
  const target = jobRequestFingerprint(payload);
  const match = data.find((row) => jobRequestFingerprint(row) === target);
  if (!match?.id) return null;
  return {
    job_id: match.id,
    confirm_ends_at:
      typeof match.confirm_ends_at === "string"
        ? match.confirm_ends_at
        : new Date().toISOString(),
  };
}

function jobPostUrls(path: string): string[] {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const urls = [apiUrl(normalized), `${PRODUCTION_API_BASE}${normalized}`];
  return [...new Set(urls.filter(Boolean))];
}

async function postJsonTo(url: string, token: string, body: unknown): Promise<PostJobResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), POST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const aborted =
      (err instanceof DOMException && err.name === "AbortError") ||
      (err instanceof Error && (err.name === "AbortError" || /aborted/i.test(err.message)));
    throw new HttpStatusError(
      0,
      aborted ? "Request timed out" : err instanceof Error ? err.message : "Network error",
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let errorMessage = `HTTP ${res.status}`;
    try {
      const parsed = (await res.json()) as { error?: string };
      if (parsed?.error) errorMessage = parsed.error;
    } catch {
      errorMessage = `HTTP ${res.status}: ${res.statusText}`;
    }
    throw new HttpStatusError(res.status, errorMessage);
  }
  return res.json() as Promise<PostJobResult>;
}

async function postJson(path: string, body: unknown): Promise<PostJobResult> {
  const { data, error } = await getSupabaseSession();
  if (error || !data.session?.access_token) {
    throw new Error("Not authenticated. Please log in.");
  }
  const token = data.session.access_token;
  const urls = jobPostUrls(path);
  let lastErr: unknown = new Error("Failed to create request");
  for (const url of urls) {
    try {
      return await postJsonTo(url, token, body);
    } catch (err) {
      lastErr = err;
      const status = err instanceof HttpStatusError ? err.status : null;
      if (status === 401 || status === 403) throw err;
      const message = err instanceof Error ? err.message : "";
      if (isKycError(message) && status !== 404 && status !== 405 && (status == null || status < 500)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

async function insertJobRequestDirectly(
  userId: string,
  payload: Record<string, unknown>,
): Promise<PostJobResult> {
  const existing = await findRecentMatchingJob(userId, payload);
  if (existing) return existing;
  const insertRow: Record<string, unknown> = {
    client_id: userId,
    status: "ready",
    stage: "Request",
    languages_pref: [],
    requirements: [],
    ...payload,
  };
  let { data, error } = await supabase
    .from("job_requests")
    .insert(insertRow)
    .select("id")
    .single();
  if (
    error &&
    /service_type_check/i.test(error.message) &&
    typeof payload.service_type === "string" &&
    payload.service_type !== "other_help"
  ) {
    const details =
      payload.service_details &&
      typeof payload.service_details === "object" &&
      !Array.isArray(payload.service_details)
        ? { ...(payload.service_details as Record<string, unknown>) }
        : {};
    const retry = await supabase
      .from("job_requests")
      .insert({
        ...insertRow,
        service_type: "other_help",
        service_details: { ...details, original_service_type: payload.service_type },
      })
      .select("id")
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error || !data?.id) {
    throw new Error(error?.message || "Failed to create request");
  }
  const starts = new Date();
  const ends = new Date(starts.getTime() + CONFIRM_WINDOW_SECONDS * 1000);
  const { error: updateError } = await supabase
    .from("job_requests")
    .update({
      status: "notifying",
      confirm_starts_at: starts.toISOString(),
      confirm_ends_at: ends.toISOString(),
    })
    .eq("id", data.id);
  if (updateError) {
    console.error("[createJobRequest] notify update failed:", updateError);
  }
  return { job_id: data.id, confirm_ends_at: ends.toISOString() };
}

/** Public-profile / Offers & requests card, linked to the job like compose Request. */
async function insertLinkedRequestHelpProfilePost(params: {
  userId: string;
  jobId: string;
  draft: CreateJobRequestDraft;
  imageUrls: string[];
  fallbackDetails: Record<string, unknown>;
}): Promise<string | null> {
  const volunteering =
    params.draft.budget_rate_type === "volunteer" || params.draft.volunteering;
  const budgetParsed = parseInt(params.draft.budget_amount, 10);
  const hasBudget =
    !volunteering &&
    params.draft.budget_amount.trim() !== "" &&
    Number.isFinite(budgetParsed) &&
    budgetParsed > 0;
  const mediaItems = params.imageUrls.map((url) => ({
    storage_path: url,
    media_type: "image" as const,
  }));
  const primary = mediaItems[0] ?? null;
  const followUpMeta: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(params.draft.follow_up)) {
    if (!followUpPresent(value)) continue;
    followUpMeta[key] = value;
  }
  const metadata: Record<string, unknown> = {
    category: params.draft.service_type,
    location: params.draft.location_city.trim(),
    location_lat: params.draft.location_lat ?? params.draft.from_lat ?? null,
    location_lng: params.draft.location_lng ?? params.draft.from_lng ?? null,
    timeframe: params.draft.when_timeframe,
    job_request_id: params.jobId,
    ...(params.draft.other_type
      ? { custom_category: params.draft.other_type, other_type: params.draft.other_type }
      : {}),
    ...(hasBudget
      ? { budget: budgetParsed, rate_type: params.draft.budget_rate_type }
      : {}),
    ...(volunteering ? { rate_type: "volunteer", volunteering: true } : {}),
    ...(params.draft.suggestion_slugs.length > 0
      ? { suggestion_slugs: params.draft.suggestion_slugs }
      : {}),
    ...(Object.keys(followUpMeta).length > 0 ? { follow_up: followUpMeta } : {}),
    ...(params.draft.from_address?.trim()
      ? {
          from_address: params.draft.from_address.trim(),
          from_lat: params.draft.from_lat,
          from_lng: params.draft.from_lng,
        }
      : {}),
    ...(params.draft.to_address?.trim()
      ? {
          to_address: params.draft.to_address.trim(),
          to_lat: params.draft.to_lat,
          to_lng: params.draft.to_lng,
        }
      : {}),
    ...(mediaItems.length > 0 ? { media_items: mediaItems } : {}),
  };
  const generatedCopy = generatePostText(
    buildPostTextInputFromProfile(
      "request_help",
      metadata,
      params.draft.additional_notes,
    ),
  );
  const captionToSave = params.draft.additional_notes.trim() || null;
  const { data: inserted, error } = await supabase
    .from("profile_posts")
    .insert({
      author_id: params.userId,
      caption: captionToSave,
      media_type: primary ? "image" : null,
      storage_path: primary?.storage_path ?? null,
      tagged_user_ids: [],
      post_type_id: "request_help",
      post_metadata: metadata,
      custom_category: null,
      ai_generated_copy: generatedCopy,
      original_language: originalLanguageForUserText(captionToSave, "en"),
    })
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("[createJobRequest] profile_post insert failed:", error);
    return null;
  }
  if (!inserted?.id) return null;
  const existing = await jobServiceDetailsForLink(params.jobId);
  const merged: Record<string, unknown> = {
    ...params.fallbackDetails,
    ...existing,
    profile_post_id: inserted.id,
  };
  if (
    params.draft.service_type &&
    params.draft.service_type !== "other_help" &&
    !originalServiceTypeFromDetails(merged)
  ) {
    merged.original_service_type = params.draft.service_type;
  }
  const mergedImages = merged.images ?? merged.photos ?? merged.media;
  if (params.imageUrls.length > 0 && (!Array.isArray(mergedImages) || mergedImages.length === 0)) {
    merged.images = params.imageUrls;
  }
  const { error: linkErr } = await supabase
    .from("job_requests")
    .update({ service_details: merged })
    .eq("id", params.jobId);
  if (linkErr) {
    console.error("[createJobRequest] profile_post_id link failed:", linkErr);
  }
  return inserted.id;
}

async function jobServiceDetailsForLink(
  jobId: string,
): Promise<Record<string, unknown>> {
  const { data } = await supabase
    .from("job_requests")
    .select("service_details")
    .eq("id", jobId)
    .maybeSingle();
  const details = data?.service_details;
  return details && typeof details === "object" && !Array.isArray(details)
    ? (details as Record<string, unknown>)
    : {};
}

export type SubmitCreateJobOutcome =
  | { ok: true; jobId: string; confirmEndsAt: string; imageUrls: string[] }
  | { ok: false; kyc: true; message: string }
  | { ok: false; kyc?: false; message: string };

export async function submitCreateJobRequest(params: {
  userId: string;
  draft: CreateJobRequestDraft;
  media: CreateJobMediaDraft[];
  onQualityBlocked?: (note: string) => void;
}): Promise<SubmitCreateJobOutcome> {
  const imageUrls = await uploadCreateJobMedia(params.userId, params.media);
  const payload = buildCreateJobPayload(params.draft, imageUrls);
  const fallbackDetails = asServiceDetails(payload.service_details);

  const fail = async (message: string, kyc = false): Promise<SubmitCreateJobOutcome> => {
    await removeUploadedJobImages(imageUrls);
    return kyc
      ? { ok: false as const, kyc: true as const, message }
      : { ok: false as const, message };
  };

  const finishOk = async (jobId: string, confirmEndsAt: string) => {
    let profilePostId: string | null = null;
    try {
      const existingDetails = await jobServiceDetailsForLink(jobId);
      const alreadyLinked =
        typeof existingDetails.profile_post_id === "string" &&
        existingDetails.profile_post_id.trim().length > 0;
      if (!alreadyLinked) {
        profilePostId = await insertLinkedRequestHelpProfilePost({
          userId: params.userId,
          jobId,
          draft: params.draft,
          imageUrls,
          fallbackDetails,
        });
      }
    } catch (linkErr) {
      console.error("[createJobRequest] profile listing failed:", linkErr);
    }
    if (profilePostId) {
      schedulePublishedPostReview(
        {
          postType: "request_help",
          title:
            taskSummaryFromDraft(params.draft) ||
            params.draft.service_type.replace(/_/g, " "),
          text: params.draft.additional_notes.trim(),
          images: imageUrls.filter((url) => /^https?:\/\//i.test(url)).slice(0, 3),
          profilePostId,
        },
        params.onQualityBlocked,
      );
    }
    return { ok: true as const, jobId, confirmEndsAt, imageUrls };
  };

  const reused = await findRecentMatchingJob(params.userId, payload);
  if (reused) return finishOk(reused.job_id, reused.confirm_ends_at);

  const tryDirect = async (status: number | null, error: unknown) => {
    if (!isNetworkOrServerFailure(status, error)) {
      const message = error instanceof Error ? error.message : "Failed to create request";
      if (isKycError(message)) return fail(message, true);
      return fail(message);
    }
    try {
      const afterPost = await findRecentMatchingJob(params.userId, payload);
      if (afterPost) return finishOk(afterPost.job_id, afterPost.confirm_ends_at);
      const direct = await insertJobRequestDirectly(params.userId, payload);
      return finishOk(direct.job_id, direct.confirm_ends_at);
    } catch (directErr) {
      const message = directErr instanceof Error ? directErr.message : "Failed to create request";
      return fail(message);
    }
  };

  try {
    const result = await postJson("/api/jobs", payload);
    return finishOk(result.job_id, result.confirm_ends_at);
  } catch (firstErr) {
    const firstStatus = firstErr instanceof HttpStatusError ? firstErr.status : null;
    const firstMessage = firstErr instanceof Error ? firstErr.message : "";
    if (
      isKycError(firstMessage) &&
      firstStatus !== 404 &&
      firstStatus !== 405 &&
      (firstStatus == null || firstStatus < 500)
    ) {
      return fail(firstMessage, true);
    }
    if (!isNetworkOrServerFailure(firstStatus, firstErr)) {
      return fail(firstMessage || "Failed to create request");
    }
    return tryDirect(firstStatus, firstErr);
  }
}

export function followUpPrompt(key: string): string {
  const fallback = REQUEST_HELP_FOLLOW_UP_LABELS[key] ?? key.replace(/_/g, " ");
  return i18n.t(`requestHelpSuggestions.followUp.${key}`, {
    defaultValue: fallback,
  });
}

export function chipLabel(slug: string): string {
  const fallback = REQUEST_HELP_TASK_LABELS[slug] ?? slug.replace(/_/g, " ");
  return i18n.t(`requestHelpSuggestions.tasks.${slug}`, {
    defaultValue: fallback,
  });
}

export function followUpOptionLabel(id: string): string {
  const fallback = optionLabel(id);
  const key = id.trim();
  if (!key) return fallback;
  return i18n.t(`requestHelpSuggestions.options.${key}`, {
    defaultValue: fallback,
  });
}

export function formatFollowUpAnswer(value: string | string[]): string {
  return formatFollowUpValue(value);
}

/** Form answers the AI writer should treat as already chosen. */
export function buildAiWriterRequestDetails(input: {
  categoryLabel: string;
  taskSummary: string;
  followUp: FollowUpAnswers;
  fromAddress?: string;
  toAddress?: string;
  whenLabel: string;
  budgetLabel: string;
  hasCustomBudget: boolean;
  photoCount: number;
}): Record<string, string> {
  const details: Record<string, string> = {};
  if (input.categoryLabel.trim()) details.Category = input.categoryLabel.trim();
  if (input.taskSummary.trim()) details["What they need"] = input.taskSummary.trim();
  for (const [key, value] of Object.entries(input.followUp)) {
    if (!followUpPresent(value)) continue;
    details[followUpPrompt(key)] = formatFollowUpValue(value);
  }
  if (input.fromAddress?.trim()) details.From = input.fromAddress.trim();
  if (input.toAddress?.trim()) details.To = input.toAddress.trim();
  if (input.whenLabel.trim()) details.When = input.whenLabel.trim();
  if (input.hasCustomBudget && input.budgetLabel.trim()) details.Budget = input.budgetLabel.trim();
  if (input.photoCount > 0) {
    details.Photos = String(input.photoCount);
  }
  return details;
}
