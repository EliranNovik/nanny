import { supabaseAdmin } from "../supabase";
import {
  buildHelperProfileEmbeddingText,
  buildJobRequestEmbeddingText,
  buildOfferPostEmbeddingText,
  cosineSimilarity,
  enqueueEmbeddingJob,
  parseVectorColumn,
} from "./embeddings";
import { publicProfileMediaObjectUrl } from "../lib/shareOgCommon";

export type MatchSource = "explicit_service" | "semantic_only" | "hybrid";

export type RecommendedMatchForRequest = {
  kind: "offer_post" | "helper_profile";
  candidateId: string;
  helperId: string;
  helperName: string;
  helperPhotoUrl: string | null;
  helperVerified: boolean;
  helperCity: string | null;
  ratingAvg: number | null;
  ratingCount: number;
  isLiveNow: boolean;
  availability?: unknown;
  categoryId: string | null;
  subCategoryId: string | null;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  budgetLabel: string | null;
  distanceKm: number | null;
  matchSource: MatchSource;
  categoryMatched: boolean;
  semanticSimilarity: number | null;
  score: number;
  logId?: string | null;
};

export type RecommendedRequestForOffer = {
  kind: "job_request";
  candidateId: string;
  clientId: string;
  clientName: string;
  clientPhotoUrl: string | null;
  clientVerified: boolean;
  clientRatingAvg: number | null;
  clientRatingCount: number;
  serviceType: string | null;
  subCategoryId: string | null;
  title: string;
  notes: string | null;
  locationCity: string | null;
  whenTimeframe: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  budgetRateType: string | null;
  imageUrl: string | null;
  distanceKm: number | null;
  alreadyAccepted: boolean;
  matchSource: MatchSource;
  categoryMatched: boolean;
  semanticSimilarity: number | null;
  score: number;
  createdAt: string | null;
  logId?: string | null;
};

const OPEN_REQUEST_STATUSES = ["ready", "notifying", "confirmations_closed"];

const SERVICE_ALIASES: Record<string, string> = {
  babysitting: "nanny",
  childcare: "nanny",
  nanny: "nanny",
  cleaning: "cleaning",
  housekeeping: "cleaning",
  cooking: "cooking",
  chef: "cooking",
  meals: "cooking",
  delivery: "pickup_delivery",
  errands: "pickup_delivery",
  pickup_delivery: "pickup_delivery",
  courier: "pickup_delivery",
  moving: "pickup_delivery",
  repairs: "home_maintenance",
  maintenance: "home_maintenance",
  home_maintenance: "home_maintenance",
  handyman: "home_maintenance",
  furniture_assembly: "home_maintenance",
  assembly: "home_maintenance",
  other_help: "other_help",
  other: "other_help",
};

const DELIVERY_INTENT_RE =
  /\b(deliver|delivery|pickup|pick\s*up|courier|transport|haul|moving)\b|שליחות|משלוח|איסוף|הובלה|доставка|перевозк|забрать|livraison|transporter|déménagement/i;
const ASSEMBLY_REPAIR_INTENT_RE =
  /\b(assemble|assembly|install|mount|repair|fix|handyman|drill)\b|הרכבה|להרכיב|תיקון|לתקן|התקנה|сборка|собрать|ремонт|починить|montage|assembler|monter|réparer/i;

export function canonicalCategory(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
  return SERVICE_ALIASES[s] ?? s;
}

export function detectActionIntent(
  text: string,
  categoryId?: string | null,
): "delivery" | "assembly_repair" | null {
  const hasDelivery = DELIVERY_INTENT_RE.test(text);
  const hasAssembly = ASSEMBLY_REPAIR_INTENT_RE.test(text);
  if (hasAssembly && !hasDelivery) return "assembly_repair";
  if (hasDelivery && !hasAssembly) return "delivery";
  const cat = canonicalCategory(categoryId);
  if (!hasDelivery && !hasAssembly) {
    if (cat === "pickup_delivery") return "delivery";
    if (cat === "home_maintenance") return "assembly_repair";
  }
  return null;
}

export function hasActionIntentConflict(
  aText: string,
  aCategory: string | null,
  bText: string,
  bCategory: string | null,
): boolean {
  const intentA = detectActionIntent(aText, aCategory);
  const intentB = detectActionIntent(bText, bCategory);
  return Boolean(intentA && intentB && intentA !== intentB);
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const a =
    s1 * s1 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * s2 * s2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

function computeDistanceKm(
  latA: number | null | undefined,
  lngA: number | null | undefined,
  latB: number | null | undefined,
  lngB: number | null | undefined,
): number | null {
  if (
    typeof latA === "number" &&
    typeof lngA === "number" &&
    typeof latB === "number" &&
    typeof lngB === "number" &&
    Number.isFinite(latA) &&
    Number.isFinite(lngA) &&
    Number.isFinite(latB) &&
    Number.isFinite(lngB)
  ) {
    return Math.round(haversineKm(latA, lngA, latB, lngB) * 10) / 10;
  }
  return null;
}

function distanceScore(
  distanceKm: number | null,
  cityA: string | null | undefined,
  cityB: string | null | undefined,
): number {
  if (distanceKm !== null) {
    if (distanceKm <= 3) return 0.2;
    if (distanceKm <= 10) return 0.14;
    if (distanceKm <= 25) return 0.07;
    if (distanceKm <= 60) return 0.02;
    return -0.08;
  }
  const a = String(cityA ?? "").trim().toLowerCase();
  const b = String(cityB ?? "").trim().toLowerCase();
  if (a && b && (a === b || a.includes(b) || b.includes(a))) {
    return 0.12;
  }
  return 0;
}

/** Neutral (0) for new helpers with no ratings yet. */
function neutralRatingBonus(
  ratingAvg: number | null | undefined,
  ratingCount: number | null | undefined,
  verified: boolean | null | undefined,
): number {
  let bonus = verified ? 0.04 : 0;
  const count = Number(ratingCount ?? 0);
  const avg = Number(ratingAvg ?? 0);
  if (count > 0 && Number.isFinite(avg) && avg > 0) {
    bonus += Math.max(-0.04, Math.min(0.06, (avg - 3.5) * 0.03));
  }
  return bonus;
}

/** Green dot only when helper is actively in a timed "available now live" window (`live_until` in the future). */
function isLiveWindowActive(
  _availableNow?: boolean | null,
  liveUntil?: string | null,
): boolean {
  if (liveUntil && String(liveUntil).trim() !== "") {
    const t = new Date(liveUntil).getTime();
    if (!Number.isNaN(t)) return t > Date.now();
  }
  return false;
}

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: unknown }).code ?? "");
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return code === "42703" || code === "PGRST204" || msg.includes("embedding");
}

export async function fetchBlockedUserIds(viewerId: string): Promise<Set<string>> {
  const blocked = new Set<string>();
  const { data, error } = await supabaseAdmin
    .from("user_blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`);

  if (error || !data) return blocked;
  for (const row of data as Array<{ blocker_id?: string; blocked_id?: string }>) {
    if (row.blocker_id && row.blocker_id !== viewerId) blocked.add(row.blocker_id);
    if (row.blocked_id && row.blocked_id !== viewerId) blocked.add(row.blocked_id);
  }
  return blocked;
}

function requestCategories(job: {
  service_type?: string | null;
  service_details?: Record<string, unknown> | null;
}): { primary: string | null; sub: string | null; all: Set<string> } {
  const details =
    job.service_details && typeof job.service_details === "object"
      ? job.service_details
      : {};
  const orig =
    typeof details.original_service_type === "string"
      ? details.original_service_type
      : null;
  const other =
    typeof details.other_type === "string" ? details.other_type : null;
  const rawPrimary = canonicalCategory(orig || job.service_type);
  const sub = other ? other.trim().toLowerCase() : null;
  // Never match on the generic "other_help" bucket; require the real subcategory or main service.
  const primary = rawPrimary === "other_help" ? sub : rawPrimary;
  const all = new Set<string>();
  if (primary && primary !== "other_help") all.add(primary);
  if (job.service_type) {
    const c = canonicalCategory(job.service_type);
    if (c && c !== "other_help") all.add(c);
  }
  if (sub && sub !== "other_help") all.add(sub);
  if (Array.isArray(details.suggestion_slugs)) {
    for (const s of details.suggestion_slugs) {
      const clean = String(s ?? "").trim().toLowerCase();
      if (clean && clean !== "other_help") all.add(clean);
    }
  }
  return { primary, sub, all };
}

function offerCategories(post: {
  custom_category?: string | null;
  post_metadata?: Record<string, unknown> | null;
}): { primary: string | null; sub: string | null; all: Set<string> } {
  const meta =
    post.post_metadata && typeof post.post_metadata === "object"
      ? post.post_metadata
      : {};
  const svc = typeof meta.service === "string" ? meta.service : null;
  const custom =
    (typeof meta.custom_category === "string" ? meta.custom_category : null) ??
    post.custom_category ??
    null;
  const other = typeof meta.other_type === "string" ? meta.other_type : null;
  const rawPrimary = canonicalCategory(svc || custom);
  const sub = (other || custom)?.trim().toLowerCase() || null;
  // Never match on the generic "other_help" bucket; use the real subcategory.
  const primary = rawPrimary === "other_help" ? sub : rawPrimary;
  const all = new Set<string>();
  if (primary && primary !== "other_help") all.add(primary);
  if (sub && sub !== "other_help") all.add(sub);
  if (Array.isArray(meta.categories)) {
    for (const c of meta.categories) {
      const cc = canonicalCategory(String(c ?? ""));
      if (cc && cc !== "other_help") all.add(cc);
    }
  }
  return { primary, sub, all };
}

const LEXICAL_STOPWORDS = new Set([
  "help", "need", "looking", "someone", "with", "for", "and", "the", "that", "this",
  "from", "your", "you", "can", "will", "please", "reply", "now", "today", "tomorrow",
  "week", "near", "netanya", "tel", "aviv", "haifa", "jerusalem", "israel", "request",
  "offer", "service", "ready", "give", "teach", "lessons", "practical", "examples",
  "experience", "hands", "around", "extra", "pair", "tools", "build",
  "עזרה", "צריך", "צריכה", "מחפש", "מחפשת", "בבקשה", "עכשיו", "היום", "מחר", "שיעורים",
]);

function extractTopicTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const matches = text
    .toLowerCase()
    .match(/[a-z0-9\u0590-\u05ff\u0400-\u04ff]{2,}/g);
  if (!matches) return tokens;
  for (const tok of matches) {
    if (LEXICAL_STOPWORDS.has(tok)) continue;
    tokens.add(tok);
  }
  return tokens;
}

function lexicalTopicOverlap(aText: string, bText: string): number {
  const a = extractTopicTokens(aText);
  const b = extractTopicTokens(bText);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) {
    if (b.has(t)) shared += 1;
  }
  if (shared === 0) return 0;
  return shared / Math.min(a.size, b.size);
}

function setsIntersect(a: Set<string>, b: Set<string>): boolean {
  for (const v of a) {
    if (b.has(v)) return true;
  }
  return false;
}

const BROAD_UMBRELLA_CATEGORIES = new Set(["coaching_lessons"]);

export function scoreHybridCandidate(input: {
  categoryMatched: boolean;
  subCategoryMatched: boolean;
  hasSpecificSubCategory?: boolean;
  isBroadUmbrellaCategory?: boolean;
  conflictingCategory?: boolean;
  semanticSimilarity: number | null;
  lexicalOverlap?: number;
  intentConflict: boolean;
  distanceKm: number | null;
  cityA: string | null | undefined;
  cityB: string | null | undefined;
  isLiveNow: boolean;
  ratingAvg: number | null | undefined;
  ratingCount: number | null | undefined;
  verified: boolean | null | undefined;
}): { eligible: boolean; matchSource: MatchSource; score: number } {
  const sem = input.semanticSimilarity;
  const lex = input.lexicalOverlap ?? 0;
  // When both sides have explicit, non-matching categories (conflictingCategory),
  // require both very high semantic similarity and shared lexical topic tokens
  // so unrelated categories (e.g. beauty vs babysitting/cooking/cleaning) never leak in as "AI match".
  const hasStrongSemantic =
    sem !== null &&
    !input.intentConflict &&
    (input.conflictingCategory ? sem >= 0.72 && lex > 0 : sem >= 0.42);
  const hasSupportingSemantic =
    sem !== null && sem >= 0.34 && !input.intentConflict;

  // If the request targets a specific subcategory (e.g. computer_skills) and the candidate
  // only matched a broader sibling/parent without matching that subcategory — OR if both
  // share a broad umbrella like coaching_lessons (piano vs AI programming) — require
  // topic or semantic relevance so unrelated lessons don't leak in.
  const effectiveCategoryMatch =
    input.categoryMatched &&
    ((!input.hasSpecificSubCategory && !input.isBroadUmbrellaCategory) ||
      (input.subCategoryMatched && !input.isBroadUmbrellaCategory) ||
      hasSupportingSemantic ||
      lex > 0);

  if (!effectiveCategoryMatch && !hasStrongSemantic) {
    return { eligible: false, matchSource: "explicit_service", score: 0 };
  }

  let matchSource: MatchSource = "explicit_service";
  if (effectiveCategoryMatch && hasSupportingSemantic) {
    matchSource = "hybrid";
  } else if (!effectiveCategoryMatch && hasStrongSemantic) {
    matchSource = "semantic_only";
  }

  let score = 0;
  if (effectiveCategoryMatch) score += 0.45;
  if (input.subCategoryMatched) score += 0.20;
  if (sem !== null && sem > 0) score += sem * 0.45;
  if (lex > 0) score += Math.min(0.20, lex * 0.20);
  if (input.intentConflict) score -= 0.35;
  score += distanceScore(input.distanceKm, input.cityA, input.cityB);
  if (input.isLiveNow) score += 0.08;
  score += neutralRatingBonus(input.ratingAvg, input.ratingCount, input.verified);

  return {
    eligible: true,
    matchSource,
    score: Math.round(score * 1000) / 1000,
  };
}

function offerImageUrl(post: {
  storage_path?: string | null;
  media_type?: string | null;
  post_metadata?: Record<string, unknown> | null;
}): string | null {
  const path = post.storage_path?.trim();
  if (path && post.media_type !== "video") {
    if (/^https?:\/\//i.test(path)) return path;
    return publicProfileMediaObjectUrl(path.replace(/^\/+/, ""));
  }
  const meta = post.post_metadata;
  const mediaItems = Array.isArray(meta?.media_items) ? meta.media_items : [];
  for (const item of mediaItems) {
    if (item && typeof item === "object") {
      const rec = item as { path?: unknown; type?: unknown };
      if (typeof rec.path === "string" && rec.path.trim() && rec.type !== "video") {
        if (/^https?:\/\//i.test(rec.path)) return rec.path;
        return publicProfileMediaObjectUrl(rec.path.replace(/^\/+/, ""));
      }
    }
  }
  return null;
}

function offerTitle(post: {
  caption?: string | null;
  ai_generated_copy?: unknown;
  post_metadata?: Record<string, unknown> | null;
  custom_category?: string | null;
}): string {
  const caption = (post.caption ?? "").trim();
  if (caption) {
    const firstLine = caption.split("\n")[0]?.trim() || caption;
    return firstLine.length > 90 ? `${firstLine.slice(0, 87)}…` : firstLine;
  }
  const copy = post.ai_generated_copy as { title?: unknown } | null;
  if (copy && typeof copy.title === "string" && copy.title.trim()) {
    return copy.title.trim();
  }
  const meta = post.post_metadata;
  const svc =
    (typeof meta?.other_type === "string" && meta.other_type) ||
    (typeof meta?.service === "string" && meta.service) ||
    post.custom_category ||
    "Help offer";
  return svc.replace(/_/g, " ");
}

function offerBudgetLabel(meta: Record<string, unknown> | null): string | null {
  if (!meta) return null;
  const raw = meta.rate ?? meta.budget;
  const amount = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rateType = typeof meta.rate_type === "string" ? meta.rate_type : null;
  const suffix = rateType === "per_hour" || rateType === "hourly" ? "/hr" : "";
  return `₪${amount}${suffix}`;
}

function requestImageUrl(details: Record<string, unknown> | null): string | null {
  if (!details) return null;
  const imgs = Array.isArray(details.images) ? details.images : [];
  for (const item of imgs) {
    const url = typeof item === "string" ? item.trim() : null;
    if (url && /^https?:\/\//i.test(url)) return url;
    if (url) {
      const base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
      if (base) {
        return `${base}/storage/v1/object/public/job-images/${url.replace(/^\/+/, "").replace(/^job-images\//, "")}`;
      }
    }
  }
  return null;
}

/**
 * Pure read-only recommendation query for a specific job request.
 * Never triggers notifications or pushes.
 */
export async function getRecommendationsForRequest(params: {
  jobId: string;
  viewerId: string;
  limit?: number;
}): Promise<{
  items: RecommendedMatchForRequest[];
  offers: RecommendedMatchForRequest[];
  helpers: RecommendedMatchForRequest[];
  embeddingsReady: boolean;
}> {
  const limit = Math.max(1, Math.min(params.limit ?? 12, 30));

  let jobRes = await supabaseAdmin
    .from("job_requests")
    .select(
      "id, client_id, status, service_type, notes, location_city, location_lat, location_lng, service_details, ai_generated_copy, embedding",
    )
    .eq("id", params.jobId)
    .maybeSingle();

  if (jobRes.error && isMissingColumnError(jobRes.error)) {
    jobRes = (await supabaseAdmin
      .from("job_requests")
      .select(
        "id, client_id, status, service_type, notes, location_city, location_lat, location_lng, service_details, ai_generated_copy",
      )
      .eq("id", params.jobId)
      .maybeSingle()) as typeof jobRes;
  }

  const job = jobRes.data as Record<string, unknown> | null;
  if (!job || String(job.client_id ?? "") !== params.viewerId) {
    return { items: [], offers: [], helpers: [], embeddingsReady: false };
  }

  const jobVec = parseVectorColumn(job.embedding);
  if (!jobVec) {
    void enqueueEmbeddingJob({
      entityType: "job_request",
      entityId: params.jobId,
      sourceText: buildJobRequestEmbeddingText(job as any),
    });
  }

  const blockedIds = await fetchBlockedUserIds(params.viewerId);
  const reqCats = requestCategories(job as any);
  const reqText = buildJobRequestEmbeddingText(job as any);
  const reqLat = typeof job.location_lat === "number" ? job.location_lat : null;
  const reqLng = typeof job.location_lng === "number" ? job.location_lng : null;
  const reqCity = typeof job.location_city === "string" ? job.location_city : null;

  // Fetch recent active offer posts + eligible helper profiles in parallel.
  let offersQuery = supabaseAdmin
    .from("profile_posts")
    .select(
      "id, author_id, caption, media_type, storage_path, created_at, post_metadata, custom_category, ai_generated_copy, embedding",
    )
    .eq("post_type_id", "offer_service")
    .neq("author_id", params.viewerId)
    .order("created_at", { ascending: false })
    .limit(120);

  let helpersQuery = supabaseAdmin
    .from("profiles")
    .select(
      "id, full_name, photo_url, city, location_lat, location_lng, categories, bio, languages, availability, is_verified, average_rating, total_ratings, role, is_available_for_jobs, embedding, freelancer_profiles(available_now, live_until, hourly_rate_min, hourly_rate_max)",
    )
    .neq("id", params.viewerId)
    .or("role.eq.freelancer,is_available_for_jobs.eq.true")
    .limit(150);

  let [offersRes, helpersRes] = await Promise.all([offersQuery, helpersQuery]);

  if (offersRes.error && isMissingColumnError(offersRes.error)) {
    offersRes = (await supabaseAdmin
      .from("profile_posts")
      .select(
        "id, author_id, caption, media_type, storage_path, created_at, post_metadata, custom_category, ai_generated_copy",
      )
      .eq("post_type_id", "offer_service")
      .neq("author_id", params.viewerId)
      .order("created_at", { ascending: false })
      .limit(120)) as typeof offersRes;
  }
  if (helpersRes.error && isMissingColumnError(helpersRes.error)) {
    helpersRes = (await supabaseAdmin
      .from("profiles")
      .select(
        "id, full_name, photo_url, city, location_lat, location_lng, categories, bio, languages, availability, is_verified, average_rating, total_ratings, role, is_available_for_jobs, freelancer_profiles(available_now, live_until, hourly_rate_min, hourly_rate_max)",
      )
      .neq("id", params.viewerId)
      .or("role.eq.freelancer,is_available_for_jobs.eq.true")
      .limit(150)) as typeof helpersRes;
  }

  const offerRows = (offersRes.data ?? []) as Array<Record<string, unknown>>;
  const helperRows = (helpersRes.data ?? []) as Array<Record<string, unknown>>;

  const helperById = new Map<string, Record<string, unknown>>();
  for (const h of helperRows) {
    const id = String(h.id ?? "");
    if (id && !blockedIds.has(id)) helperById.set(id, h);
  }

  // Also fetch profile rows for offer authors not already in helperById.
  const missingAuthorIds = [
    ...new Set(
      offerRows
        .map((o) => String(o.author_id ?? ""))
        .filter((id) => id && !blockedIds.has(id) && !helperById.has(id)),
    ),
  ];
  if (missingAuthorIds.length > 0) {
    const { data: extraAuthors } = await supabaseAdmin
      .from("profiles")
      .select(
        "id, full_name, photo_url, city, location_lat, location_lng, categories, bio, languages, is_verified, average_rating, total_ratings, freelancer_profiles(available_now, live_until, hourly_rate_min, hourly_rate_max)",
      )
      .in("id", missingAuthorIds);
    for (const a of (extraAuthors ?? []) as Array<Record<string, unknown>>) {
      const id = String(a.id ?? "");
      if (id && !blockedIds.has(id)) helperById.set(id, a);
    }
  }

  const bestByHelper = new Map<string, RecommendedMatchForRequest>();

  // 1. Score offer posts
  for (const post of offerRows) {
    const authorId = String(post.author_id ?? "");
    if (!authorId || authorId === params.viewerId || blockedIds.has(authorId)) {
      continue;
    }
    const author = helperById.get(authorId);
    const fpRaw = author?.freelancer_profiles;
    const fp = Array.isArray(fpRaw) ? fpRaw[0] : fpRaw;
    const meta = (post.post_metadata as Record<string, unknown> | null) ?? null;
    const oCats = offerCategories(post as any);

    const categoryMatched =
      (reqCats.primary != null && oCats.all.has(reqCats.primary)) ||
      setsIntersect(reqCats.all, oCats.all);
    const subCategoryMatched =
      reqCats.sub != null && oCats.all.has(reqCats.sub);

    const offerVec = parseVectorColumn(post.embedding);
    const sem = jobVec && offerVec ? cosineSimilarity(jobVec, offerVec) : null;
    const offerText = buildOfferPostEmbeddingText(post as any);
    const conflict = hasActionIntentConflict(
      reqText,
      reqCats.primary,
      offerText,
      oCats.primary,
    );

    const oLat = typeof meta?.lat === "number" ? meta.lat : (typeof author?.location_lat === "number" ? author.location_lat : null);
    const oLng = typeof meta?.lng === "number" ? meta.lng : (typeof author?.location_lng === "number" ? author.location_lng : null);
    const oCity =
      (typeof meta?.city === "string" ? meta.city : null) ??
      (typeof author?.city === "string" ? author.city : null);
    const distKm = computeDistanceKm(reqLat, reqLng, oLat, oLng);
    const liveNow = fp ? isLiveWindowActive(fp.available_now, fp.live_until) : false;

    const scored = scoreHybridCandidate({
      categoryMatched,
      subCategoryMatched,
      hasSpecificSubCategory: Boolean(reqCats.sub),
      isBroadUmbrellaCategory:
        setsIntersect(reqCats.all, BROAD_UMBRELLA_CATEGORIES) ||
        setsIntersect(oCats.all, BROAD_UMBRELLA_CATEGORIES),
      conflictingCategory: !categoryMatched && Boolean(oCats.primary),
      semanticSimilarity: sem,
      lexicalOverlap: lexicalTopicOverlap(reqText, offerText),
      intentConflict: conflict,
      distanceKm: distKm,
      cityA: reqCity,
      cityB: oCity,
      isLiveNow: liveNow,
      ratingAvg: author?.average_rating as number | null,
      ratingCount: author?.total_ratings as number | null,
      verified: author?.is_verified as boolean | null,
    });

    if (!scored.eligible) continue;

    // Slight boost for rich offer posts so deduplication prefers an offer post over a bare profile on ties.
    const finalScore = Math.round((scored.score + 0.03) * 1000) / 1000;
    const candidate: RecommendedMatchForRequest = {
      kind: "offer_post",
      candidateId: String(post.id),
      helperId: authorId,
      helperName: String(author?.full_name ?? "Helper"),
      helperPhotoUrl: (author?.photo_url as string | null) ?? null,
      helperVerified: Boolean(author?.is_verified),
      helperCity: oCity,
      ratingAvg: typeof author?.average_rating === "number" ? author.average_rating : null,
      ratingCount: Number(author?.total_ratings ?? 0),
      isLiveNow: liveNow,
      categoryId: oCats.primary,
      subCategoryId: oCats.sub,
      title: offerTitle(post as any),
      subtitle: typeof post.caption === "string" ? post.caption.trim() : null,
      imageUrl: offerImageUrl(post as any),
      budgetLabel: offerBudgetLabel(meta),
      distanceKm: distKm,
      matchSource: scored.matchSource,
      categoryMatched,
      semanticSimilarity: sem !== null ? Math.round(sem * 1000) / 1000 : null,
      score: finalScore,
    };

    const existing = bestByHelper.get(authorId);
    if (!existing || candidate.score > existing.score) {
      bestByHelper.set(authorId, candidate);
    }
  }

  // 2. Score helper profiles (including helpers with short/empty bios who explicitly selected the service)
  for (const h of helperRows) {
    const helperId = String(h.id ?? "");
    if (!helperId || helperId === params.viewerId || blockedIds.has(helperId)) {
      continue;
    }
    const fpRaw = h.freelancer_profiles;
    const fp = Array.isArray(fpRaw) ? fpRaw[0] : fpRaw;
    const catsRaw = Array.isArray(h.categories) ? h.categories : [];
    const hCats = new Set<string>();
    for (const c of catsRaw) {
      const cc = canonicalCategory(String(c ?? ""));
      if (cc && cc !== "other_help") hCats.add(cc);
      const rawLower = String(c ?? "").trim().toLowerCase();
      if (rawLower && rawLower !== "other_help") hCats.add(rawLower);
    }

    const categoryMatched =
      (reqCats.primary != null && hCats.has(reqCats.primary)) ||
      setsIntersect(reqCats.all, hCats);
    const subCategoryMatched =
      reqCats.sub != null && hCats.has(reqCats.sub);

    const helperVec = parseVectorColumn(h.embedding);
    const sem = jobVec && helperVec ? cosineSimilarity(jobVec, helperVec) : null;
    const helperText = buildHelperProfileEmbeddingText(h as any);
    const primaryHelperCat = catsRaw.length > 0 ? canonicalCategory(String(catsRaw[0])) : null;
    const conflict = hasActionIntentConflict(
      reqText,
      reqCats.primary,
      helperText,
      primaryHelperCat,
    );

    const hLat = typeof h.location_lat === "number" ? h.location_lat : null;
    const hLng = typeof h.location_lng === "number" ? h.location_lng : null;
    const hCity = typeof h.city === "string" ? h.city : null;
    const distKm = computeDistanceKm(reqLat, reqLng, hLat, hLng);
    const liveNow = fp ? isLiveWindowActive(fp.available_now, fp.live_until) : false;

    const scored = scoreHybridCandidate({
      categoryMatched,
      subCategoryMatched,
      hasSpecificSubCategory: Boolean(reqCats.sub),
      isBroadUmbrellaCategory:
        setsIntersect(reqCats.all, BROAD_UMBRELLA_CATEGORIES) ||
        setsIntersect(hCats, BROAD_UMBRELLA_CATEGORIES),
      conflictingCategory: !categoryMatched && hCats.size > 0,
      semanticSimilarity: sem,
      lexicalOverlap: lexicalTopicOverlap(reqText, helperText),
      intentConflict: conflict,
      distanceKm: distKm,
      cityA: reqCity,
      cityB: hCity,
      isLiveNow: liveNow,
      ratingAvg: h.average_rating as number | null,
      ratingCount: h.total_ratings as number | null,
      verified: h.is_verified as boolean | null,
    });

    if (!scored.eligible) continue;

    const rateMin = fp?.hourly_rate_min != null ? Number(fp.hourly_rate_min) : null;
    const rateMax = fp?.hourly_rate_max != null ? Number(fp.hourly_rate_max) : null;
    const budgetLabel =
      rateMin && rateMax && rateMin !== rateMax
        ? `₪${rateMin}–${rateMax}/hr`
        : rateMin
          ? `₪${rateMin}/hr`
          : rateMax
            ? `₪${rateMax}/hr`
            : null;
    const helperServiceSummary = catsRaw
      .slice(0, 3)
      .map((c) => String(c ?? "").replace(/_/g, " ").trim())
      .filter(Boolean)
      .join(" · ");
    const helperBio = typeof h.bio === "string" && h.bio.trim() ? h.bio.trim() : null;

    const candidate: RecommendedMatchForRequest = {
      kind: "helper_profile",
      candidateId: helperId,
      helperId,
      helperName: String(h.full_name ?? "Helper"),
      helperPhotoUrl: (h.photo_url as string | null) ?? null,
      helperVerified: Boolean(h.is_verified),
      helperCity: hCity,
      ratingAvg: typeof h.average_rating === "number" ? h.average_rating : null,
      ratingCount: Number(h.total_ratings ?? 0),
      isLiveNow: liveNow,
      availability: h.availability ?? null,
      categoryId: primaryHelperCat,
      subCategoryId: null,
      title: helperBio || helperServiceSummary || "Available helper",
      subtitle: helperBio ? helperServiceSummary || null : null,
      imageUrl: (h.photo_url as string | null) ?? null,
      budgetLabel,
      distanceKm: distKm,
      matchSource: scored.matchSource,
      categoryMatched,
      semanticSimilarity: sem !== null ? Math.round(sem * 1000) / 1000 : null,
      score: scored.score,
    };

    const existing = bestByHelper.get(helperId);
    if (!existing || candidate.score > existing.score) {
      bestByHelper.set(helperId, candidate);
    }
  }

  const allDeduped = Array.from(bestByHelper.values()).sort(
    (a, b) => b.score - a.score,
  );
  const offers = allDeduped
    .filter((item) => item.kind === "offer_post")
    .slice(0, limit);
  const offerHelperIds = new Set(offers.map((o) => o.helperId));
  const helpers = allDeduped
    .filter(
      (item) => item.kind === "helper_profile" && !offerHelperIds.has(item.helperId),
    )
    .slice(0, limit);
  const items = [...offers, ...helpers].slice(0, limit);

  return {
    items,
    offers,
    helpers,
    embeddingsReady: Boolean(jobVec),
  };
}

/**
 * Pure read-only recommendation query for a specific offer post.
 * Returns matching open requests from other users. Never triggers notifications or pushes.
 */
export async function getRecommendationsForOffer(params: {
  postId: string;
  viewerId: string;
  limit?: number;
}): Promise<{
  items: RecommendedRequestForOffer[];
  embeddingsReady: boolean;
}> {
  const limit = Math.max(1, Math.min(params.limit ?? 12, 30));

  let postRes = await supabaseAdmin
    .from("profile_posts")
    .select(
      "id, author_id, post_type_id, caption, custom_category, post_metadata, ai_generated_copy, embedding",
    )
    .eq("id", params.postId)
    .maybeSingle();

  if (postRes.error && isMissingColumnError(postRes.error)) {
    postRes = (await supabaseAdmin
      .from("profile_posts")
      .select(
        "id, author_id, post_type_id, caption, custom_category, post_metadata, ai_generated_copy",
      )
      .eq("id", params.postId)
      .maybeSingle()) as typeof postRes;
  }

  const post = postRes.data as Record<string, unknown> | null;
  if (!post || post.post_type_id !== "offer_service") {
    return { items: [], embeddingsReady: false };
  }

  const offerVec = parseVectorColumn(post.embedding);
  if (!offerVec) {
    void enqueueEmbeddingJob({
      entityType: "profile_post",
      entityId: params.postId,
      sourceText: buildOfferPostEmbeddingText(post as any),
    });
  }

  const [blockedIds, authorRes] = await Promise.all([
    fetchBlockedUserIds(params.viewerId),
    supabaseAdmin
      .from("profiles")
      .select("city, location_lat, location_lng")
      .eq("id", String(post.author_id ?? params.viewerId))
      .maybeSingle(),
  ]);

  const meta = (post.post_metadata as Record<string, unknown> | null) ?? null;
  const offerLat =
    typeof meta?.lat === "number"
      ? meta.lat
      : ((authorRes.data?.location_lat as number | null) ?? null);
  const offerLng =
    typeof meta?.lng === "number"
      ? meta.lng
      : ((authorRes.data?.location_lng as number | null) ?? null);
  const offerCity =
    (typeof meta?.city === "string" ? meta.city : null) ??
    ((authorRes.data?.city as string | null) ?? null);

  const oCats = offerCategories(post as any);
  const offerText = buildOfferPostEmbeddingText(post as any);

  let jobsRes = await supabaseAdmin
    .from("job_requests")
    .select(
      "id, client_id, status, service_type, notes, location_city, location_lat, location_lng, when_timeframe, budget_min, budget_max, budget_rate_type, service_details, ai_generated_copy, created_at, embedding",
    )
    .in("status", OPEN_REQUEST_STATUSES)
    .neq("client_id", params.viewerId)
    .order("created_at", { ascending: false })
    .limit(120);

  if (jobsRes.error && isMissingColumnError(jobsRes.error)) {
    jobsRes = (await supabaseAdmin
      .from("job_requests")
      .select(
        "id, client_id, status, service_type, notes, location_city, location_lat, location_lng, when_timeframe, budget_min, budget_max, budget_rate_type, service_details, ai_generated_copy, created_at",
      )
      .in("status", OPEN_REQUEST_STATUSES)
      .neq("client_id", params.viewerId)
      .order("created_at", { ascending: false })
      .limit(120)) as typeof jobsRes;
  }

  const jobRows = (jobsRes.data ?? []) as Array<Record<string, unknown>>;
  if (jobRows.length === 0) {
    return { items: [], embeddingsReady: Boolean(offerVec) };
  }

  const visibleJobs = jobRows.filter((j) => {
    const cid = String(j.client_id ?? "");
    return cid && cid !== params.viewerId && !blockedIds.has(cid);
  });
  const clientIds = [...new Set(visibleJobs.map((j) => String(j.client_id)))];
  const jobIds = visibleJobs.map((j) => String(j.id));

  const [clientsRes, confirmationsRes] = await Promise.all([
    clientIds.length > 0
      ? supabaseAdmin
          .from("profiles")
          .select("id, full_name, photo_url, is_verified, average_rating, total_ratings")
          .in("id", clientIds)
      : Promise.resolve({ data: [] as any[] }),
    jobIds.length > 0
      ? supabaseAdmin
          .from("job_confirmations")
          .select("job_id")
          .eq("freelancer_id", params.viewerId)
          .eq("status", "available")
          .in("job_id", jobIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const clientMap = new Map<string, Record<string, unknown>>();
  for (const c of (clientsRes.data ?? []) as Array<Record<string, unknown>>) {
    clientMap.set(String(c.id), c);
  }
  const acceptedJobIds = new Set<string>(
    ((confirmationsRes.data ?? []) as Array<{ job_id?: string }>).map((r) =>
      String(r.job_id ?? ""),
    ),
  );

  const items: RecommendedRequestForOffer[] = [];
  for (const job of visibleJobs) {
    const reqCats = requestCategories(job as any);
    const categoryMatched =
      (oCats.primary != null && reqCats.all.has(oCats.primary)) ||
      setsIntersect(oCats.all, reqCats.all);
    const subCategoryMatched =
      oCats.sub != null && reqCats.all.has(oCats.sub);

    const jobVec = parseVectorColumn(job.embedding);
    const sem = offerVec && jobVec ? cosineSimilarity(offerVec, jobVec) : null;
    const reqText = buildJobRequestEmbeddingText(job as any);
    const conflict = hasActionIntentConflict(
      offerText,
      oCats.primary,
      reqText,
      reqCats.primary,
    );

    const jLat = typeof job.location_lat === "number" ? job.location_lat : null;
    const jLng = typeof job.location_lng === "number" ? job.location_lng : null;
    const jCity = typeof job.location_city === "string" ? job.location_city : null;
    const distKm = computeDistanceKm(offerLat, offerLng, jLat, jLng);

    const client = clientMap.get(String(job.client_id));
    const scored = scoreHybridCandidate({
      categoryMatched,
      subCategoryMatched,
      hasSpecificSubCategory: Boolean(oCats.sub),
      isBroadUmbrellaCategory:
        setsIntersect(oCats.all, BROAD_UMBRELLA_CATEGORIES) ||
        setsIntersect(reqCats.all, BROAD_UMBRELLA_CATEGORIES),
      conflictingCategory: !categoryMatched && Boolean(reqCats.primary),
      semanticSimilarity: sem,
      lexicalOverlap: lexicalTopicOverlap(offerText, reqText),
      intentConflict: conflict,
      distanceKm: distKm,
      cityA: offerCity,
      cityB: jCity,
      isLiveNow: job.when_timeframe === "now" || job.when_timeframe === "today",
      ratingAvg: client?.average_rating as number | null,
      ratingCount: client?.total_ratings as number | null,
      verified: client?.is_verified as boolean | null,
    });

    if (!scored.eligible) continue;

    const details =
      job.service_details && typeof job.service_details === "object"
        ? (job.service_details as Record<string, unknown>)
        : null;
    const aiCopy = job.ai_generated_copy as { title?: unknown } | null;
    const title =
      (typeof details?.task_summary === "string" && details.task_summary.trim()) ||
      (aiCopy && typeof aiCopy.title === "string" && aiCopy.title.trim()) ||
      (typeof job.notes === "string" && job.notes.trim().split("\n")[0]?.slice(0, 90)) ||
      String(job.service_type ?? "Help request").replace(/_/g, " ");

    items.push({
      kind: "job_request",
      candidateId: String(job.id),
      clientId: String(job.client_id),
      clientName: String(client?.full_name ?? "Member"),
      clientPhotoUrl: (client?.photo_url as string | null) ?? null,
      clientVerified: Boolean(client?.is_verified),
      clientRatingAvg: typeof client?.average_rating === "number" ? client.average_rating : null,
      clientRatingCount: Number(client?.total_ratings ?? 0),
      serviceType: (job.service_type as string | null) ?? null,
      subCategoryId: reqCats.sub,
      title,
      notes: typeof job.notes === "string" ? job.notes.trim() : null,
      locationCity: jCity,
      whenTimeframe: (job.when_timeframe as string | null) ?? null,
      budgetMin: typeof job.budget_min === "number" ? job.budget_min : null,
      budgetMax: typeof job.budget_max === "number" ? job.budget_max : null,
      budgetRateType: (job.budget_rate_type as string | null) ?? null,
      imageUrl: requestImageUrl(details),
      distanceKm: distKm,
      alreadyAccepted: acceptedJobIds.has(String(job.id)),
      matchSource: scored.matchSource,
      categoryMatched,
      semanticSimilarity: sem !== null ? Math.round(sem * 1000) / 1000 : null,
      score: scored.score,
      createdAt: (job.created_at as string | null) ?? null,
    });
  }

  items.sort((a, b) => b.score - a.score);
  return {
    items: items.slice(0, limit),
    embeddingsReady: Boolean(offerVec),
  };
}

export async function logRecommendationImpressions(params: {
  viewerId: string;
  sourceType: "job_request" | "profile_post";
  sourceId: string;
  items: Array<
    | RecommendedMatchForRequest
    | RecommendedRequestForOffer
  >;
}): Promise<Map<string, string>> {
  const logIdByCandidate = new Map<string, string>();
  if (params.items.length === 0) return logIdByCandidate;

  const rows = params.items.map((item, idx) => ({
    viewer_id: params.viewerId,
    source_type: params.sourceType,
    source_id: params.sourceId,
    candidate_type: item.kind,
    candidate_id: item.candidateId,
    helper_id: "helperId" in item ? item.helperId : params.viewerId,
    rank_position: idx + 1,
    match_source: item.matchSource,
    score: item.score,
    category_matched: item.categoryMatched,
    semantic_similarity: item.semanticSimilarity,
  }));

  const { data, error } = await supabaseAdmin
    .from("recommendation_logs")
    .insert(rows)
    .select("id, candidate_id");

  if (error || !data) return logIdByCandidate;
  for (const r of data as Array<{ id?: string; candidate_id?: string }>) {
    if (r.id && r.candidate_id) logIdByCandidate.set(r.candidate_id, r.id);
  }
  return logIdByCandidate;
}

export async function recordRecommendationAction(params: {
  viewerId: string;
  logId?: string | null;
  sourceType?: "job_request" | "profile_post";
  sourceId?: string;
  candidateId?: string;
  action: "view_offer" | "contact_helper" | "i_can_help" | "view_request";
}): Promise<void> {
  const nowIso = new Date().toISOString();
  if (params.logId) {
    await supabaseAdmin
      .from("recommendation_logs")
      .update({ action: params.action, action_at: nowIso })
      .eq("id", params.logId)
      .eq("viewer_id", params.viewerId);
    return;
  }
  if (params.sourceType && params.sourceId && params.candidateId) {
    await supabaseAdmin
      .from("recommendation_logs")
      .update({ action: params.action, action_at: nowIso })
      .eq("viewer_id", params.viewerId)
      .eq("source_type", params.sourceType)
      .eq("source_id", params.sourceId)
      .eq("candidate_id", params.candidateId)
      .is("action", null);
  }
}
