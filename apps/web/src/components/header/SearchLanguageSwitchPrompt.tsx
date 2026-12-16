import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Globe, X } from "lucide-react";
import { markLocaleChosen, normalizeAppLocale } from "@/i18n";
import {
  detectQueryLanguage,
  type AppSearchLocale,
} from "@/lib/categorySearchTerms";

const PROMPT_COPY: Record<
  AppSearchLocale,
  { flag: string; message: string; button: string; dir?: "rtl" | "ltr" }
> = {
  en: {
    flag: "🇬🇧",
    message: "Searching in English? Switch app language to English",
    button: "Switch",
  },
  he: {
    flag: "🇮🇱",
    message: "מחפשים בעברית? לעבור לממשק בעברית?",
    button: "עבור לעברית",
    dir: "rtl",
  },
  fr: {
    flag: "🇫🇷",
    message: "Vous cherchez en français ? Passer en français ?",
    button: "Passer",
  },
  ru: {
    flag: "🇷🇺",
    message: "Ищете на русском? Переключить язык на русский?",
    button: "Переключить",
  },
};

const SESSION_KEY = "tebnu_search_lang_dismissed";

function readDismissed(): Set<AppSearchLocale> {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as AppSearchLocale[]);
  } catch {
    return new Set();
  }
}

export function SearchLanguageSwitchPrompt({ query }: { query: string }) {
  const { i18n } = useTranslation();
  const [dismissed, setDismissed] = useState<Set<AppSearchLocale>>(readDismissed);

  const detected = detectQueryLanguage(query);
  const current = normalizeAppLocale(i18n.language ?? "en");

  if (!detected || detected === current || dismissed.has(detected)) {
    return null;
  }

  const copy = PROMPT_COPY[detected];

  const handleDismiss = () => {
    const next = new Set(dismissed);
    next.add(detected);
    setDismissed(next);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify([...next]));
    } catch {
      // ignore storage errors
    }
  };

  const handleSwitch = () => {
    void i18n.changeLanguage(detected);
    markLocaleChosen(detected);
  };

  return (
    <div
      dir={copy.dir}
      className="mb-2.5 flex items-center justify-between gap-2.5 rounded-2xl border border-orange-200/80 bg-orange-50/90 px-3 py-2 text-xs shadow-2xs dark:border-orange-500/30 dark:bg-orange-500/10"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-sm shadow-2xs dark:bg-zinc-900">
          {copy.flag}
        </span>
        <span className="truncate font-medium text-zinc-800 dark:text-zinc-100">
          {copy.message}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={handleSwitch}
          className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-orange-600 active:scale-95"
        >
          <Globe className="h-3 w-3" aria-hidden />
          <span>{copy.button}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 transition hover:bg-black/5 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
