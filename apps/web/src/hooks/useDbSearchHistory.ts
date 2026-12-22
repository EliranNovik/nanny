import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type DbSearchHistoryItem = {
  id: string;
  query: string;
  lang?: string;
  offers_count: number;
  profiles_count: number;
  last_searched_at: string;
};

function normalizeSearchQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeLang(rawLang: string | undefined): string {
  const base = (rawLang || "en").trim().toLowerCase().split(/[-_]/)[0];
  return base || "en";
}

function localStorageKey(userId: string | undefined, lang: string): string {
  return userId
    ? `tebnu_search_history_${userId}_${lang}`
    : `tebnu_guest_search_history_v2_${lang}`;
}

function matchesLangScript(query: string, lang: string): boolean {
  const hasCyrillic = /[\u0400-\u04FF]/.test(query);
  const hasHebrew = /[\u0590-\u05FF]/.test(query);
  if (lang === "ru") return hasCyrillic || (!hasHebrew && /[a-zA-Z]/.test(query) === false);
  if (lang === "he") return hasHebrew;
  return !hasCyrillic && !hasHebrew;
}

function filterCompleteQueries(items: DbSearchHistoryItem[]): DbSearchHistoryItem[] {
  const valid = items.filter((item) => normalizeSearchQuery(item.query).length >= 3);
  return valid.filter((item) => {
    const norm = normalizeSearchQuery(item.query);
    return !valid.some((other) => {
      const otherNorm = normalizeSearchQuery(other.query);
      return otherNorm.length > norm.length && otherNorm.startsWith(norm);
    });
  });
}

function readLocalHistory(userId: string | undefined, lang: string): DbSearchHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const key = localStorageKey(userId, lang);
    const raw = window.localStorage.getItem(key);
    let parsedItems: DbSearchHistoryItem[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsedItems = parsed
          .filter(
            (item): item is DbSearchHistoryItem =>
              Boolean(item) &&
              typeof item.id === "string" &&
              typeof item.query === "string" &&
              (!item.lang || normalizeLang(item.lang) === lang) &&
              ((Number(item.offers_count) || 0) > 0 || (Number(item.profiles_count) || 0) > 0),
          )
          .sort(
            (a, b) =>
              new Date(b.last_searched_at).getTime() - new Date(a.last_searched_at).getTime(),
          )
          .slice(0, 10);
      }
    }
    if (parsedItems.length > 0) {
      return parsedItems;
    }
    if (userId) {
      const guestItems = readLocalHistory(undefined, lang);
      if (guestItems.length > 0) {
        writeLocalHistory(userId, lang, guestItems);
        return guestItems;
      }
    }
    const legacyKey = userId ? `tebnu_search_history_${userId}` : "tebnu_guest_search_history_v1";
    const legacyRaw = window.localStorage.getItem(legacyKey);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed)) {
        const migrated = legacyParsed
          .filter(
            (item): item is DbSearchHistoryItem =>
              Boolean(item) &&
              typeof item.id === "string" &&
              typeof item.query === "string" &&
              matchesLangScript(item.query, lang) &&
              ((Number(item.offers_count) || 0) > 0 || (Number(item.profiles_count) || 0) > 0),
          )
          .sort(
            (a, b) =>
              new Date(b.last_searched_at).getTime() - new Date(a.last_searched_at).getTime(),
          )
          .slice(0, 10);
        if (migrated.length > 0) {
          writeLocalHistory(userId, lang, migrated);
          return migrated;
        }
      }
    }
    return [];
  } catch {
    return [];
  }
}

function writeLocalHistory(
  userId: string | undefined,
  lang: string,
  items: DbSearchHistoryItem[],
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      localStorageKey(userId, lang),
      JSON.stringify(items.slice(0, 10)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function upsertLocalHistory(
  userId: string | undefined,
  lang: string,
  trimmedQuery: string,
  counts: { offersCount: number; profilesCount: number },
): DbSearchHistoryItem[] {
  const normalized = normalizeSearchQuery(trimmedQuery);
  const nowIso = new Date().toISOString();
  const existing = readLocalHistory(userId, lang);
  const filtered = existing.filter(
    (item) => normalizeSearchQuery(item.query) !== normalized,
  );
  const next: DbSearchHistoryItem[] = [
    {
      id: `local:${lang}:${normalized}`,
      query: trimmedQuery,
      lang,
      offers_count: counts.offersCount,
      profiles_count: counts.profilesCount,
      last_searched_at: nowIso,
    },
    ...filtered,
  ].slice(0, 10);
  writeLocalHistory(userId, lang, next);
  return next;
}

export function useDbSearchHistory(userId: string | undefined, language?: string) {
  const lang = normalizeLang(language);
  const [items, setItems] = useState<DbSearchHistoryItem[]>(() =>
    readLocalHistory(userId, lang),
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setItems(readLocalHistory(userId, lang));
  }, [userId, lang]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data: sharedData, error: sharedError } = await supabase.rpc(
        "get_recent_community_searches",
        { p_lang: lang, p_limit: 10 },
      );

      if (!sharedError && Array.isArray(sharedData)) {
        const cleaned = filterCompleteQueries(sharedData as DbSearchHistoryItem[]).slice(0, 10);
        setItems(cleaned);
        writeLocalHistory(userId, lang, cleaned);
        return;
      }

      if (!userId) {
        setItems(filterCompleteQueries(readLocalHistory(undefined, lang)));
        return;
      }

      const { data, error } = await supabase
        .from("user_search_history")
        .select("id, query, lang, offers_count, profiles_count, last_searched_at")
        .eq("user_id", userId)
        .eq("lang", lang)
        .or("offers_count.gt.0,profiles_count.gt.0")
        .order("last_searched_at", { ascending: false })
        .limit(10);

      if (!error && Array.isArray(data)) {
        const rows = filterCompleteQueries(data as DbSearchHistoryItem[]);
        const localRows = filterCompleteQueries(readLocalHistory(userId, lang));
        if (rows.length > 0) {
          setItems(rows);
          writeLocalHistory(userId, lang, rows);
        } else if (localRows.length > 0) {
          setItems(localRows);
          // Sync any guest-carried searches into the signed-in user's DB table
          for (const item of localRows.slice(0, 10)) {
            const normalized = normalizeSearchQuery(item.query);
            void supabase.from("user_search_history").upsert(
              {
                user_id: userId,
                lang,
                query: item.query,
                normalized_query: normalized,
                offers_count: item.offers_count,
                profiles_count: item.profiles_count,
                last_searched_at: item.last_searched_at,
              },
              { onConflict: "user_id,lang,normalized_query" },
            );
          }
        } else {
          setItems([]);
        }
      } else {
        setItems(filterCompleteQueries(readLocalHistory(userId, lang)));
      }
    } catch {
      setItems(filterCompleteQueries(readLocalHistory(userId, lang)));
    } finally {
      setLoading(false);
    }
  }, [userId, lang]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const recordSearch = useCallback(
    async (
      rawQuery: string,
      counts: { offersCount: number; profilesCount: number },
    ) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < 3) return;
      if (counts.offersCount <= 0 && counts.profilesCount <= 0) return;

      const nextLocal = filterCompleteQueries(
        upsertLocalHistory(userId, lang, trimmed, counts),
      );
      setItems(nextLocal);

      try {
        const { error: rpcError } = await supabase.rpc("record_community_search", {
          p_lang: lang,
          p_query: trimmed,
          p_offers_count: counts.offersCount,
          p_profiles_count: counts.profilesCount,
        });
        if (!rpcError) {
          void refresh();
          return;
        }
      } catch {
        // Fall back to direct user_search_history upsert for signed-in users
      }

      if (!userId) return;

      const normalized = normalizeSearchQuery(trimmed);
      const nowIso = new Date().toISOString();

      try {
        const { error } = await supabase.from("user_search_history").upsert(
          {
            user_id: userId,
            lang,
            query: trimmed,
            normalized_query: normalized,
            offers_count: counts.offersCount,
            profiles_count: counts.profilesCount,
            last_searched_at: nowIso,
          },
          { onConflict: "user_id,lang,normalized_query" },
        );
        if (!error) {
          void refresh();
        }
      } catch {
        // Local fallback already updated items
      }
    },
    [userId, lang, refresh],
  );

  const removeSearch = useCallback(
    async (id: string) => {
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalHistory(userId, lang, next);
        return next;
      });
      if (!userId || id.startsWith("local:")) return;
      try {
        await supabase
          .from("user_search_history")
          .delete()
          .eq("id", id)
          .eq("user_id", userId);
      } catch {
        // Ignore
      }
    },
    [userId, lang],
  );

  return { items, loading, refresh, recordSearch, removeSearch };
}
