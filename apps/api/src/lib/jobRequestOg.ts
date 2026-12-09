import { supabaseAdmin } from "../supabase";
import {
  brandMarkImageUrl,
  buildShareOgHtml,
  categoryIconImageUrl,
  firstRequestImageUrl,
  parseGeneratedCopy,
  parseShareUuid,
  publicSiteOrigin,
  resolveShareDescription,
  resolveShareTitle,
  shareCategoryId,
  type ShareOgMeta,
} from "./shareOgCommon";
import { loadShareImageBuffer, toShareOgJpeg } from "./shareOgImage";

export { parseShareUuid as parseJobRequestShareId } from "./shareOgCommon";

function requestServiceDetails(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

export async function fetchJobRequestOgMeta(
  requestId: string,
  opts?: { pageOrigin?: string | null; apiOrigin?: string | null },
): Promise<ShareOgMeta | null> {
  const cleanId = parseShareUuid(requestId);
  if (!cleanId) return null;

  const { data: row, error } = await supabaseAdmin
    .from("job_requests")
    .select(
      "id, client_id, service_type, service_details, location_city, created_at, when_timeframe, time_duration, budget_min, budget_max, budget_rate_type, notes, ai_generated_copy, status",
    )
    .eq("id", cleanId)
    .maybeSingle();

  if (error || !row) return null;

  const { data: client } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", row.client_id as string)
    .maybeSingle();

  const authorName = (client?.full_name as string | null)?.trim() || "Member";
  const generatedCopy = parseGeneratedCopy(row.ai_generated_copy);
  const notes = (row.notes as string | null)?.trim() || "";
  const details = requestServiceDetails(row.service_details);
  const taskSummary =
    typeof details?.task_summary === "string" ? details.task_summary.trim() : "";
  const title = resolveShareTitle({
    generatedCopy,
    postTypeId: "request_help",
    serviceType: row.service_type as string | null,
    caption: notes || taskSummary || null,
  });
  const city = (row.location_city as string | null)?.trim() || "";
  const description =
    resolveShareDescription({
      generatedCopy,
      caption: notes,
      title,
    }) ||
    [notes, city].filter(Boolean).join(" · ") ||
    `${title}${city ? ` in ${city}` : ""}`;

  const origin = publicSiteOrigin(opts?.pageOrigin);
  const attachedImage = firstRequestImageUrl(details);
  const categoryImage = categoryIconImageUrl(
    origin,
    shareCategoryId({
      postTypeId: "request_help",
      serviceType: row.service_type as string | null,
      serviceDetails: details,
    }),
  );
  const imageUrl = attachedImage || categoryImage || brandMarkImageUrl(origin);
  const canonicalUrl = origin
    ? `${origin}/requests/${encodeURIComponent(cleanId)}`
    : `/requests/${encodeURIComponent(cleanId)}`;

  return {
    id: cleanId,
    title,
    description,
    authorName,
    imageUrl,
    canonicalUrl,
    imageWidth: attachedImage ? 1200 : 512,
    imageHeight: attachedImage ? 1200 : 512,
    imageType: attachedImage ? "image/jpeg" : "image/png",
  };
}

export async function renderJobRequestOgJpeg(
  requestId: string,
): Promise<{ jpeg: Buffer; width: number; height: number } | null> {
  const cleanId = parseShareUuid(requestId);
  if (!cleanId) return null;

  const { data: row, error } = await supabaseAdmin
    .from("job_requests")
    .select("service_details")
    .eq("id", cleanId)
    .maybeSingle();

  if (error || !row) return null;

  const imageUrl = firstRequestImageUrl(requestServiceDetails(row.service_details));
  if (!imageUrl) return null;

  const source = await loadShareImageBuffer(imageUrl);
  if (!source) return null;
  return toShareOgJpeg(source);
}

export function buildJobRequestOgHtml(meta: ShareOgMeta): string {
  return buildShareOgHtml(meta);
}
