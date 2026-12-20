import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isRtlLocale, normalizeAppLocale } from "@/i18n";

/** Keeps `<html lang dir>` in sync with the active i18n locale (Hebrew → RTL) and honors `?lang=`. */
export function DocumentLocaleSync() {
  const { i18n } = useTranslation();
  const { search } = useLocation();

  useEffect(() => {
    const raw = new URLSearchParams(search).get("lang");
    if (!raw) return;
    const normalized = normalizeAppLocale(raw);
    if (normalizeAppLocale(i18n.language) !== normalized) {
      void i18n.changeLanguage(normalized);
    }
  }, [i18n, search]);

  useEffect(() => {
    const apply = (lng: string) => {
      const locale = normalizeAppLocale(lng);
      const rtl = isRtlLocale(locale);
      document.documentElement.lang = locale;
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.body.classList.toggle("app-rtl", rtl);
    };

    apply(i18n.language);
    const onChange = (lng: string) => apply(lng);
    i18n.on("languageChanged", onChange);
    return () => {
      i18n.off("languageChanged", onChange);
    };
  }, [i18n]);

  return null;
}
