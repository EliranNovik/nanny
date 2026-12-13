import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { i18n as I18n } from "i18next";
import { BadgeCheck, MapPin, Star } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { feedCategoryLabel, feedLocationDisplayLabel } from "@/lib/globalFeedPostUi";
import { storageImageUrl } from "@/lib/imageTransform";
import { catalogKeyFromHint } from "@/lib/requestHelpSuggestionCatalog";
import { OTHER_HELP_SUBCATEGORIES, SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { personInitials } from "@/lib/personInitials";
import { supabase } from "@/lib/supabase";

type CategoryMatch = {
  categoryId: string;
  otherSub: string | null;
};

type HelperCard = {
  id: string;
  fullName: string;
  photoUrl: string | null;
  city: string | null;
  rating: number;
  ratingCount: number;
  verified: boolean;
};

const LOCALES = ["en", "he", "fr", "ru"] as const;
const OTHER_SUB_IDS = new Set(OTHER_HELP_SUBCATEGORIES.map((item) => item.id));

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function scoreLabel(query: string, label: string): number {
  const q = normalize(query);
  const text = normalize(label);
  if (!q || !text || q.length < 3) return 0;
  if (q === text) return 100;
  const words = text.split(" ").filter(Boolean);
  if (words.some((word) => word === q && q.length >= 4)) return 92;
  if (text.startsWith(q)) return 80 + Math.min(q.length, 12);
  if (q.startsWith(text) && text.length >= 4) return 78;
  if (words.some((word) => word.startsWith(q) && q.length >= 4)) return 70;
  return 0;
}

function labelsFor(i18n: I18n, key: string, english: string): string[] {
  const labels = new Set<string>([english]);
  for (const lng of LOCALES) {
    const value = i18n.t(key, { lng, defaultValue: "" });
    if (typeof value === "string" && value.trim() && value !== key) labels.add(value);
  }
  return [...labels];
}

export function matchSearchCategory(query: string, i18n: I18n): CategoryMatch | null {
  const trimmed = query.trim();
  if (trimmed.length < 3) return null;
  const candidates: { match: CategoryMatch; score: number }[] = [];
  for (const category of SERVICE_CATEGORIES) {
    if (category.id === "other_help") continue;
    const labels = labelsFor(i18n, `feed.categories.${category.id}`, category.label);
    const score = Math.max(...labels.map((label) => scoreLabel(trimmed, label)));
    if (score > 0) candidates.push({ match: { categoryId: category.id, otherSub: null }, score });
  }
  for (const sub of OTHER_HELP_SUBCATEGORIES) {
    const labels = labelsFor(i18n, `otherHelpSubcategories.${sub.id}`, sub.label);
    const score = Math.max(...labels.map((label) => scoreLabel(trimmed, label)));
    if (score > 0) {
      candidates.push({ match: { categoryId: "other_help", otherSub: sub.id }, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 70) return null;
  const next = candidates[1];
  if (next && best.score < 100 && best.score - next.score < 8) return null;
  return best.match;
}

function profileMatchesCategory(
  categories: string[],
  categoryId: string,
  otherSub: string | null,
): boolean {
  const keys = new Set<string>();
  for (const raw of categories) {
    const value = raw.trim().toLowerCase();
    if (!value) continue;
    keys.add(value);
    const hint = catalogKeyFromHint(value);
    if (hint) keys.add(hint);
  }
  if (otherSub) return keys.has(otherSub);
  if (categoryId === "other_help") {
    if (keys.has("other_help")) return true;
    return [...keys].some((key) => OTHER_SUB_IDS.has(key));
  }
  return keys.has(categoryId);
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = next[index];
    next[index] = next[swap]!;
    next[swap] = current!;
  }
  return next;
}

function mapRow(row: {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  city: string | null;
  categories: string[] | null;
  average_rating: number | null;
  total_ratings: number | null;
  is_verified: boolean | null;
}): HelperCard & { categories: string[] } {
  const rating = Number(row.average_rating);
  return {
    id: row.id,
    fullName: row.full_name?.trim() || "",
    photoUrl: row.photo_url,
    city: row.city?.trim() || null,
    categories: Array.isArray(row.categories) ? row.categories : [],
    rating: Number.isFinite(rating) ? rating : 0,
    ratingCount: Number(row.total_ratings) || 0,
    verified: row.is_verified === true,
  };
}

export function SearchDropdownCategoryProfiles({
  query,
  onOpen,
}: {
  query: string;
  onOpen?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const match = useMemo(() => matchSearchCategory(query, i18n), [query, i18n]);

  const { data, isLoading } = useQuery({
    queryKey: ["searchDropdownCategoryProfiles", match?.categoryId, match?.otherSub, user?.id ?? null],
    enabled: Boolean(match),
    staleTime: 60_000,
    queryFn: async (): Promise<{ headingMode: "top" | "fresh"; profiles: HelperCard[] }> => {
      if (!match) return { headingMode: "top", profiles: [] };
      const key = match.otherSub ?? match.categoryId;
      const select =
        "id, full_name, photo_url, city, categories, average_rating, total_ratings, is_verified";
      const reviewedQuery = supabase
        .from("profiles")
        .select(select)
        .eq("role", "freelancer")
        .contains("categories", [key])
        .gt("total_ratings", 0)
        .order("average_rating", { ascending: false })
        .limit(12);
      const freshQuery = supabase
        .from("profiles")
        .select(select)
        .eq("role", "freelancer")
        .contains("categories", [key])
        .or("total_ratings.is.null,total_ratings.eq.0")
        .limit(24);
      const [reviewedRes, freshRes] = await Promise.all([reviewedQuery, freshQuery]);
      if (reviewedRes.error) throw reviewedRes.error;
      if (freshRes.error) throw freshRes.error;

      const keep = (row: ReturnType<typeof mapRow>) =>
        row.fullName.length > 0 &&
        row.id !== user?.id &&
        profileMatchesCategory(row.categories, match.categoryId, match.otherSub);

      const reviewed = (reviewedRes.data ?? []).map(mapRow).filter(keep);
      if (reviewed.length > 0) {
        return {
          headingMode: "top",
          profiles: reviewed
            .sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount)
            .slice(0, 4)
            .map(({ categories: _categories, ...profile }) => profile),
        };
      }

      const fresh = (freshRes.data ?? []).map(mapRow).filter(keep);
      const verified = shuffle(fresh.filter((profile) => profile.verified));
      const others = shuffle(fresh.filter((profile) => !profile.verified));
      return {
        headingMode: "fresh",
        profiles: [...verified, ...others]
          .slice(0, 4)
          .map(({ categories: _categories, ...profile }) => profile),
      };
    },
  });

  if (!match) return null;
  const title = feedCategoryLabel(t, match.categoryId, match.otherSub);
  const heading =
    data?.headingMode === "fresh"
      ? title
      : t(`categoryBrowse.top.${match.otherSub ?? match.categoryId}`, {
          defaultValue: t("categoryBrowse.top.fallback", { title }),
        });
  const profiles = data?.profiles ?? [];
  if (!isLoading && profiles.length === 0) return null;

  return (
    <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-white/10">
      <h3 className="px-2 pb-2 text-xs font-semibold tracking-wide text-zinc-500 md:px-3 md:text-sm">
        {heading}
      </h3>
      {isLoading ? (
        <div className="flex gap-2 overflow-hidden px-1">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="h-[9.5rem] w-[8.5rem] shrink-0 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800"
            />
          ))}
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {profiles.map((profile) => {
            const photo = storageImageUrl(profile.photoUrl, {
              width: 320,
              height: 240,
              quality: 80,
              resize: "cover",
            });
            const city = feedLocationDisplayLabel(t, profile.city);
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => {
                  onOpen?.();
                  navigate(`/profile/${profile.id}`);
                }}
                className="flex w-[8.75rem] shrink-0 flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] outline-none transition hover:-translate-y-0.5 dark:bg-[#1d1f21] dark:shadow-none"
              >
                <span className="relative aspect-[4/3] w-full bg-zinc-200 dark:bg-zinc-800">
                  {photo ? (
                    <img src={photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-lg font-black text-zinc-500">
                      {personInitials(profile.fullName)}
                    </span>
                  )}
                  {profile.verified ? (
                    <BadgeCheck
                      className="absolute end-1.5 top-1.5 h-4 w-4 text-sky-500 drop-shadow"
                      aria-label={t("feed.global.verified")}
                    />
                  ) : null}
                </span>
                <span className="flex min-w-0 flex-col px-2.5 py-2">
                  <span className="truncate text-[13px] font-bold text-zinc-900 dark:text-white">
                    {profile.fullName}
                  </span>
                  {profile.ratingCount > 0 ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                      <span className="tabular-nums">{profile.rating.toFixed(1)}</span>
                      <span className="font-medium text-zinc-500">({profile.ratingCount})</span>
                    </span>
                  ) : null}
                  {city ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{city}</span>
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
