import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import {
  canonicalJobServiceType,
  isServiceCategoryId,
  postServiceCategoryLabel,
} from "@/lib/serviceCategories";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import { publicProfileMediaUrl } from "@/lib/publicProfileMedia";
import { supabase } from "@/lib/supabase";
import { OTHER_HELP_SUBCATEGORY_UI } from "@/lib/discoverCategoryTileIcons";
import {
  withProfilePostTranslationOverlays,
  type ProfilePostTranslationOverlay,
} from "@/lib/profilePostTranslations";

export type DiscoverOfferForYou = {
  id: string;
  title: string;
  /** User free-text caption — shown under the localized listing title. */
  caption: string | null;
  /** English/generated title used to hide auto-copy from the notes line. */
  generatedTitle: string | null;
  generatedBody: string | null;
  original_language?: string | null;
  translation_overlay?: ProfilePostTranslationOverlay | null;
  categoryId: string | null;
  customCategory: string | null;
  categoryLabel: string;
  createdAt: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  authorVerified: boolean;
  imageUrl: string | null;
  locationLabel: string | null;
  locationLat: number | null;
  locationLng: number | null;
  budgetLabel: string | null;
  authorRating: number | null;
  authorRatingCount: number | null;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  is_verified: boolean | null;
  average_rating: number | null;
  total_ratings: number | null;
};

type ProfilePostRow = {
  id: string;
  author_id: string;
  caption: string | null;
  media_type: string | null;
  storage_path: string | null;
  created_at: string;
  post_metadata: Record<string, unknown> | null;
  custom_category: string | null;
  ai_generated_copy: unknown;
  original_language?: string | null;
};

function generatedTitle(raw: unknown): string | null {
  const parsed = parseGeneratedPostCopy(raw);
  if (parsed?.title?.trim()) return parsed.title.trim();
  if (raw && typeof raw === "object") {
    const title = (raw as { title?: unknown }).title;
    if (typeof title === "string" && title.trim()) return title.trim();
  }
  return null;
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

function categoryFromMeta(
  meta: Record<string, unknown> | null,
  customCategory: string | null,
): { id: string | null; custom: string | null } {
  const custom =
    (typeof meta?.custom_category === "string" && meta.custom_category.trim()) ||
    customCategory?.trim() ||
    null;
  const raw =
    (typeof meta?.service === "string" && meta.service) ||
    (typeof meta?.category === "string" && meta.category) ||
    custom ||
    null;
  const details = {
    ...(meta ?? {}),
    ...(custom ? { custom_category: custom } : {}),
  };
  const resolved = canonicalJobServiceType(raw, details);
  const id =
    resolved && resolved !== "other_help"
      ? resolved
      : raw;
  return { id, custom };
}

export function offerMatchesCategoryFilter(
  categoryId: string | null | undefined,
  customCategory: string | null | undefined,
  categoryFilter: string = "all",
  otherSubFilter: string | null = null,
): boolean {
  if (!categoryFilter || categoryFilter === "all") return true;
  const id = (categoryId ?? "").toLowerCase();
  const custom = (customCategory ?? "").toLowerCase();
  const filter = categoryFilter.toLowerCase();
  const sub = (otherSubFilter ?? "").trim().toLowerCase();
  if (filter === "other_help") {
    if (sub) return id === sub || custom === sub;
    if (id && isServiceCategoryId(id) && id !== "other_help") return false;
    if (custom && isServiceCategoryId(custom) && custom !== "other_help") {
      return false;
    }
    return (
      id === "other_help" ||
      Boolean(OTHER_HELP_SUBCATEGORY_UI[id] || OTHER_HELP_SUBCATEGORY_UI[custom])
    );
  }
  const idHint = catalogKeyFromHint(id);
  const customHint = catalogKeyFromHint(custom);
  const filterHint = catalogKeyFromHint(filter);
  return (
    id === filter ||
    custom === filter ||
    (idHint != null && idHint === filter) ||
    (customHint != null && customHint === filter) ||
    (filterHint != null && (id === filterHint || custom === filterHint || idHint === filterHint || customHint === filterHint))
  );
}

export async function fetchDiscoverOffersForYou(
  excludeUserId?: string | null,
  limit = 10,
  categoryFilter: string = "all",
  otherSubFilter: string | null = null,
  viewerLocale?: string | null,
): Promise<DiscoverOfferForYou[]> {
  const needsCategoryScan = categoryFilter !== "all";
  const queryLimit = needsCategoryScan
    ? Math.min(Math.max(limit * 6, 200), 500)
    : Math.max(1, Math.min(Math.max(limit * 5, 100), 500));
  let query = supabase
    .from("profile_posts")
    .select(
      "id, author_id, caption, media_type, storage_path, created_at, post_metadata, custom_category, ai_generated_copy, original_language",
    )
    .eq("post_type_id", "offer_service")
    .order("created_at", { ascending: false })
    .limit(queryLimit);

  if (excludeUserId) {
    query = query.neq("author_id", excludeUserId);
  }

  const { data, error } = await query;
  if (error) {
    console.warn("[fetchDiscoverOffersForYou] profile_posts", error);
    return [];
  }

  const rows = (data ?? []) as ProfilePostRow[];
  if (rows.length === 0) return [];

  const authorIds = [...new Set(rows.map((r) => r.author_id).filter(Boolean))];
  let profileMap = new Map<string, ProfileRow>();
  if (authorIds.length > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, photo_url, is_verified, average_rating, total_ratings")
      .in("id", authorIds);
    if (profileError) {
      console.warn("[fetchDiscoverOffersForYou] profiles", profileError);
    } else {
      profileMap = new Map(
        ((profiles ?? []) as ProfileRow[]).map((p) => [p.id, p]),
      );
    }
  }

  const offers: DiscoverOfferForYou[] = [];
  for (const row of rows) {
    if (offers.length >= limit) break;
    const { id: categoryId, custom } = categoryFromMeta(
      row.post_metadata,
      row.custom_category,
    );
    if (
      !offerMatchesCategoryFilter(
        categoryId,
        custom,
        categoryFilter,
        otherSubFilter,
      )
    ) {
      continue;
    }
    const categoryLabel = postServiceCategoryLabel(categoryId, custom);
    const caption = (row.caption ?? "").trim() || null;
    const generatedCopy = parseGeneratedPostCopy(row.ai_generated_copy);
    const generated = generatedCopy?.title?.trim() || generatedTitle(row.ai_generated_copy);
    const generatedBody = generatedCopy?.short_text?.trim() || null;
    const title = generated || caption || categoryLabel;
    const profile = profileMap.get(row.author_id);
    const authorName = profile?.full_name?.trim() || "Member";
    const ratingRaw = profile?.average_rating;
    const ratingNum = typeof ratingRaw === "number" ? ratingRaw : Number(ratingRaw);
    const countRaw = profile?.total_ratings;
    const countNum = typeof countRaw === "number" ? countRaw : Number(countRaw);
    const hasImage =
      row.media_type === "image" && Boolean(row.storage_path?.trim());
    const imageUrl = hasImage
      ? publicProfileMediaUrl(row.storage_path!, {
          width: 900,
          quality: 82,
          resize: "contain",
        })
      : null;
    const meta = row.post_metadata;
    const locationRaw =
      typeof meta?.location === "string" ? meta.location.trim() : "";
    const locationLabel = locationRaw.split(",")[0]?.trim() || locationRaw || null;
    const latRaw = meta?.location_lat;
    const lngRaw = meta?.location_lng;
    const lat = typeof latRaw === "number" ? latRaw : Number(latRaw);
    const lng = typeof lngRaw === "number" ? lngRaw : Number(lngRaw);

    offers.push({
      id: row.id,
      title,
      caption,
      generatedTitle: generated,
      generatedBody,
      original_language: row.original_language ?? null,
      categoryId,
      customCategory: custom,
      categoryLabel,
      createdAt: row.created_at,
      authorId: row.author_id,
      authorName,
      authorPhotoUrl: profile?.photo_url ?? null,
      authorVerified: profile?.is_verified === true,
      imageUrl,
      locationLabel,
      locationLat: Number.isFinite(lat) ? lat : null,
      locationLng: Number.isFinite(lng) ? lng : null,
      budgetLabel: offerBudgetLabel(meta),
      authorRating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null,
      authorRatingCount: Number.isFinite(countNum) ? countNum : null,
    });
  }

  if (!viewerLocale) return offers;
  return withProfilePostTranslationOverlays(offers, viewerLocale);
}
