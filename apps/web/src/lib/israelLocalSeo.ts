export type SeoLocale = "en" | "he" | "ru" | "fr";

export type IsraelSeoCity = {
  slug: string;
  en: string;
  he: string;
  ru: string;
  fr: string;
  lat: number;
  lng: number;
};

export const ISRAEL_SEO_CITIES: IsraelSeoCity[] = [
  { slug: "tel-aviv", en: "Tel Aviv", he: "תל אביב", ru: "Тель-Авив", fr: "Tel-Aviv", lat: 32.0853, lng: 34.7818 },
  { slug: "jerusalem", en: "Jerusalem", he: "ירושלים", ru: "Иерусалим", fr: "Jérusalem", lat: 31.7683, lng: 35.2137 },
  { slug: "haifa", en: "Haifa", he: "חיפה", ru: "Хайфа", fr: "Haïfa", lat: 32.794, lng: 34.9896 },
  { slug: "rishon-lezion", en: "Rishon LeZion", he: "ראשון לציון", ru: "Ришон-ле-Цион", fr: "Rishon LeZion", lat: 31.973, lng: 34.7925 },
  { slug: "petah-tikva", en: "Petah Tikva", he: "פתח תקווה", ru: "Петах-Тиква", fr: "Petah Tikva", lat: 32.084, lng: 34.8878 },
  { slug: "netanya", en: "Netanya", he: "נתניה", ru: "Нетания", fr: "Netanya", lat: 32.3215, lng: 34.8532 },
  { slug: "ashdod", en: "Ashdod", he: "אשדוד", ru: "Ашдод", fr: "Ashdod", lat: 31.8044, lng: 34.6553 },
  { slug: "beer-sheva", en: "Beer Sheva", he: "באר שבע", ru: "Беэр-Шева", fr: "Beer-Sheva", lat: 31.253, lng: 34.7915 },
  { slug: "herzliya", en: "Herzliya", he: "הרצליה", ru: "Герцлия", fr: "Herzliya", lat: 32.1624, lng: 34.8447 },
  { slug: "raanana", en: "Ra'anana", he: "רעננה", ru: "Раанана", fr: "Ra'anana", lat: 32.1848, lng: 34.8713 },
  { slug: "ramat-gan", en: "Ramat Gan", he: "רמת גן", ru: "Рамат-Ган", fr: "Ramat Gan", lat: 32.0684, lng: 34.8248 },
  { slug: "holon", en: "Holon", he: "חולון", ru: "Холон", fr: "Holon", lat: 32.0158, lng: 34.7874 },
];

export function findIsraelSeoCity(slug?: string | null): IsraelSeoCity | null {
  if (!slug) return null;
  const clean = slug.trim().toLowerCase();
  return ISRAEL_SEO_CITIES.find((c) => c.slug === clean) ?? null;
}

export function normalizeSeoLocale(raw?: string | null): SeoLocale {
  const base = (raw || "en").split(/[-_]/)[0].toLowerCase();
  if (base === "he" || base === "ru" || base === "fr") return base;
  return "en";
}

export function localizedCityName(city: IsraelSeoCity, locale: SeoLocale): string {
  return city[locale] || city.en;
}
