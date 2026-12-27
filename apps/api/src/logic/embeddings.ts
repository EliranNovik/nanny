import { createHash } from "crypto";
import { supabaseAdmin } from "../supabase";
import { loadOpenAiApiKey } from "../lib/supportBot/env";

export type EmbeddingEntityType = "job_request" | "profile_post" | "profile";

const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";
const EMBEDDING_MODEL = "text-embedding-3-small";

const TABLE_BY_ENTITY: Record<EmbeddingEntityType, string> = {
  job_request: "job_requests",
  profile_post: "profile_posts",
  profile: "profiles",
};

const inFlight = new Set<string>();
let schemaAvailable: boolean | null = null;

function isMissingColumnOrTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: unknown }).code ?? "");
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the")
  );
}

export function hashEmbeddingText(text: string): string {
  return createHash("sha256").update(text.trim()).digest("hex");
}

function cleanTextParts(parts: Array<string | null | undefined>): string {
  return parts
    .map((p) => (typeof p === "string" ? p.replace(/\s+/g, " ").trim() : ""))
    .filter(Boolean)
    .join(" | ");
}

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => String(v ?? "").trim()).filter(Boolean);
}

export function buildJobRequestEmbeddingText(row: {
  service_type?: string | null;
  notes?: string | null;
  location_city?: string | null;
  service_details?: Record<string, unknown> | null;
  ai_generated_copy?: unknown;
}): string {
  const details =
    row.service_details && typeof row.service_details === "object"
      ? row.service_details
      : {};
  const originalService =
    typeof details.original_service_type === "string"
      ? details.original_service_type
      : null;
  const otherType =
    typeof details.other_type === "string" ? details.other_type : null;
  const taskSummary =
    typeof details.task_summary === "string" ? details.task_summary : null;
  const slugs = stringList(details.suggestion_slugs).join(", ");
  const aiTitle =
    row.ai_generated_copy &&
    typeof row.ai_generated_copy === "object" &&
    typeof (row.ai_generated_copy as { title?: unknown }).title === "string"
      ? ((row.ai_generated_copy as { title?: string }).title ?? "")
      : "";

  return cleanTextParts([
    "help request",
    row.service_type,
    originalService,
    otherType,
    slugs,
    taskSummary,
    aiTitle,
    row.notes,
    row.location_city,
  ]);
}

export function buildOfferPostEmbeddingText(row: {
  caption?: string | null;
  custom_category?: string | null;
  post_metadata?: Record<string, unknown> | null;
  ai_generated_copy?: unknown;
}): string {
  const meta =
    row.post_metadata && typeof row.post_metadata === "object"
      ? row.post_metadata
      : {};
  const service = typeof meta.service === "string" ? meta.service : null;
  const customCategory =
    (typeof meta.custom_category === "string" ? meta.custom_category : null) ??
    row.custom_category;
  const otherType =
    typeof meta.other_type === "string" ? meta.other_type : null;
  const city =
    (typeof meta.city === "string" ? meta.city : null) ??
    (typeof meta.location_label === "string" ? meta.location_label : null);
  const aiTitle =
    row.ai_generated_copy &&
    typeof row.ai_generated_copy === "object" &&
    typeof (row.ai_generated_copy as { title?: unknown }).title === "string"
      ? ((row.ai_generated_copy as { title?: string }).title ?? "")
      : "";

  return cleanTextParts([
    "service offer",
    service,
    customCategory,
    otherType,
    aiTitle,
    row.caption,
    city,
  ]);
}

export function buildHelperProfileEmbeddingText(row: {
  categories?: unknown;
  bio?: string | null;
  city?: string | null;
  languages?: unknown;
}): string {
  const categories = stringList(row.categories).join(", ");
  const languages = stringList(row.languages).join(", ");
  return cleanTextParts([
    "helper profile",
    categories,
    row.bio,
    languages,
    row.city,
  ]);
}

export function parseVectorColumn(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    const nums = raw.map((v) => Number(v));
    return nums.length > 0 && nums.every(Number.isFinite) ? nums : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return null;
    const parts = trimmed.slice(1, -1).split(",");
    const nums = parts.map((p) => Number(p.trim()));
    return nums.length > 0 && nums.every(Number.isFinite) ? nums : null;
  }
  return null;
}

export function cosineSimilarity(a: number[], b: number[]): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i]!;
    const bv = b[i]!;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return null;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function computeOpenAiEmbedding(
  text: string,
  timeoutMs = 10_000,
): Promise<number[] | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const apiKey = loadOpenAiApiKey();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(OPENAI_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: trimmed.slice(0, 4000),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`OpenAI embeddings ${res.status}: ${errBody.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const vec = data.data?.[0]?.embedding;
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } finally {
    clearTimeout(timer);
  }
}

async function applyEmbeddingIfCurrent(
  entityType: EmbeddingEntityType,
  entityId: string,
  expectedHash: string,
  vector: number[],
): Promise<boolean> {
  // Check the job queue first so an older job can never overwrite a newer edit's hash.
  const { data: jobRow, error: jobErr } = await supabaseAdmin
    .from("embedding_jobs")
    .select("source_hash")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .maybeSingle();

  if (jobErr) {
    if (isMissingColumnOrTableError(jobErr)) {
      schemaAvailable = false;
      return false;
    }
    throw jobErr;
  }

  if (jobRow && jobRow.source_hash !== expectedHash) {
    // A newer edit superseded this job — discard stale result.
    return false;
  }

  const table = TABLE_BY_ENTITY[entityType];
  const vectorLiteral = `[${vector.join(",")}]`;
  const { error: updateErr } = await supabaseAdmin
    .from(table)
    .update({
      embedding: vectorLiteral,
      embedding_source_hash: expectedHash,
      embedding_updated_at: new Date().toISOString(),
    })
    .eq("id", entityId);

  if (updateErr) {
    if (isMissingColumnOrTableError(updateErr)) {
      schemaAvailable = false;
      return false;
    }
    throw updateErr;
  }

  return true;
}

async function runSingleEmbeddingJob(
  entityType: EmbeddingEntityType,
  entityId: string,
  sourceHash: string,
  sourceText: string,
  attempts: number,
): Promise<void> {
  const lockKey = `${entityType}:${entityId}:${sourceHash}`;
  if (inFlight.has(lockKey)) return;
  inFlight.add(lockKey);

  try {
    await supabaseAdmin
      .from("embedding_jobs")
      .update({
        status: "processing",
        attempts: attempts + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .eq("source_hash", sourceHash);

    const vec = await computeOpenAiEmbedding(sourceText);
    if (!vec) {
      const nextDelayMs = Math.min(60 * 60_000, Math.pow(2, attempts + 1) * 15_000);
      await supabaseAdmin
        .from("embedding_jobs")
        .update({
          status: "failed",
          last_error: "Embedding unavailable (missing API key or empty output)",
          next_attempt_at: new Date(Date.now() + nextDelayMs).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("entity_type", entityType)
        .eq("entity_id", entityId)
        .eq("source_hash", sourceHash);
      return;
    }

    const applied = await applyEmbeddingIfCurrent(
      entityType,
      entityId,
      sourceHash,
      vec,
    );
    await supabaseAdmin
      .from("embedding_jobs")
      .update({
        status: "done",
        last_error: applied ? null : "Superseded by newer edit",
        updated_at: new Date().toISOString(),
      })
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .eq("source_hash", sourceHash);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const nextDelayMs = Math.min(60 * 60_000, Math.pow(2, attempts + 1) * 15_000);
    await supabaseAdmin
      .from("embedding_jobs")
      .update({
        status: "failed",
        last_error: msg.slice(0, 500),
        next_attempt_at: new Date(Date.now() + nextDelayMs).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .eq("source_hash", sourceHash);
  } finally {
    inFlight.delete(lockKey);
  }
}

/**
 * Queue an embedding update off the posting critical path and kick off an immediate background run.
 * Safe to call repeatedly on edits; newer edits supersede older in-flight jobs via source_hash.
 */
export async function enqueueEmbeddingJob(input: {
  entityType: EmbeddingEntityType;
  entityId: string;
  sourceText: string;
}): Promise<void> {
  if (schemaAvailable === false) return;
  const trimmed = input.sourceText.trim();
  if (!trimmed) return;

  const sourceHash = hashEmbeddingText(trimmed);
  const nowIso = new Date().toISOString();

  const { error } = await supabaseAdmin.from("embedding_jobs").upsert(
    {
      entity_type: input.entityType,
      entity_id: input.entityId,
      source_hash: sourceHash,
      source_text: trimmed.slice(0, 4000),
      status: "pending",
      attempts: 0,
      last_error: null,
      next_attempt_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: "entity_type,entity_id" },
  );

  if (error) {
    if (isMissingColumnOrTableError(error)) {
      schemaAvailable = false;
      return;
    }
    console.warn("[Embeddings] Failed to enqueue job:", error);
    return;
  }

  schemaAvailable = true;
  void runSingleEmbeddingJob(
    input.entityType,
    input.entityId,
    sourceHash,
    trimmed,
    0,
  );
}

/** Process retryable pending/failed jobs (up to 5 attempts). */
export async function processPendingEmbeddingJobs(limit = 15): Promise<number> {
  if (schemaAvailable === false) return 0;
  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("embedding_jobs")
    .select("entity_type, entity_id, source_hash, source_text, attempts, status, next_attempt_at")
    .in("status", ["pending", "failed"])
    .lt("attempts", 5)
    .lte("next_attempt_at", nowIso)
    .order("next_attempt_at", { ascending: true })
    .limit(limit);

  if (error) {
    if (isMissingColumnOrTableError(error)) {
      schemaAvailable = false;
      return 0;
    }
    console.warn("[Embeddings] Failed to poll jobs:", error);
    return 0;
  }

  const jobs = (data ?? []) as Array<{
    entity_type: EmbeddingEntityType;
    entity_id: string;
    source_hash: string;
    source_text: string;
    attempts: number;
  }>;

  for (const job of jobs) {
    await runSingleEmbeddingJob(
      job.entity_type,
      job.entity_id,
      job.source_hash,
      job.source_text,
      job.attempts,
    );
  }
  return jobs.length;
}

let workerTimer: ReturnType<typeof setInterval> | null = null;

export function startEmbeddingWorker(): void {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    void processPendingEmbeddingJobs(10).catch((err) => {
      console.warn("[Embeddings] Worker tick failed:", err);
    });
  }, 30_000);
}
