import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  apiTranslateContent,
  type TranslateContentKind,
  type TranslateContentResponse,
} from "@/lib/api";
import { normalizeAppLocale } from "@/i18n";
import { isTextLikelyInAppLocale } from "@/lib/detectTextLocale";

export type ContentTranslationMode = "original" | "translated";

const translationCache = new Map<string, TranslateContentResponse>();
const inFlightTranslations = new Map<string, Promise<TranslateContentResponse>>();
const translationQueue: Array<() => void> = [];
let activeTranslations = 0;
let rateLimitedUntil = 0;
const MAX_CONCURRENT_TRANSLATIONS = 2;

function enqueueTranslation<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeTranslations += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeTranslations -= 1;
          const next = translationQueue.shift();
          if (next) next();
        });
    };
    if (activeTranslations < MAX_CONCURRENT_TRANSLATIONS) {
      run();
    } else {
      translationQueue.push(run);
    }
  });
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const withStatus = err as { status?: number; message?: string };
  if (withStatus.status === 429) return true;
  return typeof withStatus.message === "string" && /429|too many/i.test(withStatus.message);
}

type PrecomputedTranslation = {
  translatedTitle?: string | null;
  translatedBody?: string | null;
};

type UseContentTranslationArgs = {
  contentKind: TranslateContentKind;
  contentId: string;
  title?: string | null;
  body?: string | null;
  enabled?: boolean;
  /** Precomputed feed overlay — do not call Google. */
  precomputed?: PrecomputedTranslation | null;
  /** Fetch on mount when text is not already in the UI language. */
  autoTranslate?: boolean;
};

export function useContentTranslation({
  contentKind,
  contentId,
  title,
  body,
  enabled = true,
  precomputed = null,
  autoTranslate = false,
}: UseContentTranslationArgs) {
  const { i18n, t } = useTranslation();
  const targetLocale = normalizeAppLocale(i18n.language);
  const hasPrecomputed = Boolean(
    precomputed?.translatedTitle?.trim() || precomputed?.translatedBody?.trim(),
  );
  const [mode, setMode] = useState<ContentTranslationMode>(
    hasPrecomputed ? "translated" : "original",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranslateContentResponse | null>(() =>
    hasPrecomputed
      ? {
          fields: {
            title: precomputed?.translatedTitle ?? undefined,
            body: precomputed?.translatedBody ?? undefined,
          },
          sourceLocale: null,
          targetLocale,
          cached: true,
          alreadyInTargetLanguage: false,
        }
      : null,
  );

  const hadPrecomputedRef = useRef(hasPrecomputed);
  useEffect(() => {
    if (!hasPrecomputed) return;
    setResult({
      fields: {
        title: precomputed?.translatedTitle ?? undefined,
        body: precomputed?.translatedBody ?? undefined,
      },
      sourceLocale: null,
      targetLocale,
      cached: true,
      alreadyInTargetLanguage: false,
    });
    if (!hadPrecomputedRef.current) {
      setMode("translated");
    }
    hadPrecomputedRef.current = true;
  }, [
    hasPrecomputed,
    precomputed?.translatedBody,
    precomputed?.translatedTitle,
    targetLocale,
  ]);

  const hasText = Boolean(title?.trim() || body?.trim());
  const canAttempt = enabled && hasText;

  const likelyAlreadyInLanguage = useMemo(
    () => isTextLikelyInAppLocale([title, body], targetLocale),
    [body, targetLocale, title],
  );

  const displayTitle = useMemo(() => {
    if (mode === "translated" && result?.fields.title) return result.fields.title;
    return title?.trim() || null;
  }, [mode, result?.fields.title, title]);

  const displayBody = useMemo(() => {
    if (mode === "translated" && result?.fields.body) return result.fields.body;
    return body?.trim() || null;
  }, [mode, result?.fields.body, body]);

  const showControl =
    canAttempt &&
    (hasPrecomputed ||
      (!likelyAlreadyInLanguage && !result?.alreadyInTargetLanguage));

  const fetchTranslation = useCallback(async (isAuto = false) => {
    if (hasPrecomputed) return result;
    if (!canAttempt) return null;
    const cacheKey = `${contentKind}:${contentId}:${targetLocale}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      if (!cached.skipped && !cached.alreadyInTargetLanguage && (cached.fields.body?.trim() || cached.fields.title?.trim())) {
        setMode("translated");
      }
      return cached;
    }
    if (isAuto && Date.now() < rateLimitedUntil) {
      return null;
    }
    setLoading(true);
    setError(null);
    try {
      let pending = inFlightTranslations.get(cacheKey);
      if (!pending) {
        pending = enqueueTranslation(async () => {
          if (isAuto && Date.now() < rateLimitedUntil) {
            throw Object.assign(new Error("Rate limited"), { status: 429 });
          }
          return apiTranslateContent({
            contentKind,
            contentId,
            targetLocale,
          });
        }).finally(() => {
          inFlightTranslations.delete(cacheKey);
        });
        inFlightTranslations.set(cacheKey, pending);
      }
      const response = await pending;
      translationCache.set(cacheKey, response);
      setResult(response);
      const translatedBody = response.fields.body?.trim() || "";
      const translatedTitle = response.fields.title?.trim() || "";
      const bodyChanged =
        Boolean(translatedBody) && translatedBody !== (body?.trim() ?? "");
      const titleChanged =
        Boolean(translatedTitle) && translatedTitle !== (title?.trim() ?? "");
      if (response.skipped) {
        setError(t("translate.error"));
        return response;
      }
      if (!translatedBody && !translatedTitle) {
        setError(t("translate.error"));
        return response;
      }
      if (response.alreadyInTargetLanguage && !bodyChanged && !titleChanged) {
        return response;
      }
      setMode("translated");
      return response;
    } catch (err) {
      if (isRateLimitError(err)) {
        rateLimitedUntil = Date.now() + 30_000;
        if (isAuto) return null;
      }
      const message =
        err instanceof Error ? err.message : t("translate.error");
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [body, canAttempt, contentId, contentKind, hasPrecomputed, result, t, targetLocale, title]);

  const autoTriedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoTranslate || hasPrecomputed) return;
    autoTriedKeyRef.current = null;
    setResult(null);
    setMode("original");
    setError(null);
  }, [autoTranslate, contentId, hasPrecomputed, targetLocale]);

  useEffect(() => {
    if (!autoTranslate) return;
    if (!canAttempt || hasPrecomputed || likelyAlreadyInLanguage) return;
    const key = `${contentKind}:${contentId}:${targetLocale}`;
    if (autoTriedKeyRef.current === key) return;
    autoTriedKeyRef.current = key;
    void fetchTranslation(true);
  }, [
    autoTranslate,
    canAttempt,
    contentId,
    contentKind,
    fetchTranslation,
    hasPrecomputed,
    likelyAlreadyInLanguage,
    targetLocale,
  ]);

  const toggle = useCallback(async () => {
    if (mode === "translated") {
      setMode("original");
      setError(null);
      return;
    }
    if (result && !result.alreadyInTargetLanguage) {
      setMode("translated");
      setError(null);
      return;
    }
    await fetchTranslation();
  }, [fetchTranslation, mode, result]);

  const controlLabel =
    mode === "translated" ? t("translate.seeOriginal") : t("translate.seeTranslation");

  return {
    mode,
    loading,
    error,
    result,
    displayTitle,
    displayBody,
    showControl,
    controlLabel,
    toggle,
  };
}
