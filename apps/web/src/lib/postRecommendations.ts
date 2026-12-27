import { apiGet, apiPost } from "@/lib/api";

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

export type RequestRecommendationsResponse = {
  items: RecommendedMatchForRequest[];
  offers?: RecommendedMatchForRequest[];
  helpers?: RecommendedMatchForRequest[];
  embeddingsReady: boolean;
};

export async function fetchRecommendationsForRequest(
  jobId: string,
  limit = 10,
): Promise<RequestRecommendationsResponse> {
  return apiGet<RequestRecommendationsResponse>(
    `/api/recommendations/for-request/${encodeURIComponent(jobId)}?limit=${limit}`,
  );
}

export async function fetchRecommendationsForOffer(
  postId: string,
  limit = 10,
): Promise<{ items: RecommendedRequestForOffer[]; embeddingsReady: boolean }> {
  return apiGet<{ items: RecommendedRequestForOffer[]; embeddingsReady: boolean }>(
    `/api/recommendations/for-offer/${encodeURIComponent(postId)}?limit=${limit}`,
  );
}

export function enqueuePostEmbedding(
  entityType: "job_request" | "profile_post" | "profile",
  entityId: string,
): void {
  void apiPost("/api/recommendations/enqueue-embedding", {
    entityType,
    entityId,
  }).catch(() => {
    /* Non-blocking: recommendations fall back to explicit service matching */
  });
}

export function logRecommendationAction(params: {
  logId?: string | null;
  sourceType: "job_request" | "profile_post";
  sourceId: string;
  candidateId: string;
  action: "view_offer" | "contact_helper" | "i_can_help" | "view_request";
}): void {
  void apiPost("/api/recommendations/log-action", params).catch(() => {
    /* Non-blocking analytics */
  });
}
