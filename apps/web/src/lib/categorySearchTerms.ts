import { postServiceCategoryLabel } from "@/lib/serviceCategories";

/** Everyday words across EN, HE, FR, RU that should find the same category. */
const CATEGORY_ALIASES: { categoryId: string; words: string[] }[] = [
  {
    categoryId: "nanny",
    words: [
      "nanny",
      "childcare",
      "child care",
      "babysitting",
      "babysitter",
      "babysit",
      "baby sitting",
      "au pair",
      "daycare",
      "day care",
      "няня",
      "бебиситтер",
      "дети",
      "ребенок",
      "בייביסיטר",
      "מטפלת",
      "שמרטף",
      "שמרטפית",
      "ילדים",
      "תינוק",
      "nounou",
      "garde d'enfants",
      "garde enfant",
      "assistante maternelle",
    ],
  },
  {
    categoryId: "cooking",
    words: [
      "cooking",
      "cook",
      "chef",
      "catering",
      "caterer",
      "meal",
      "meals",
      "kitchen",
      "готовка",
      "повар",
      "готовить",
      "еда",
      "кухня",
      "кейтеринг",
      "обеды",
      "ужин",
      "בישול",
      "טבח",
      "טבחית",
      "שף",
      "אוכל",
      "קייטרינג",
      "ארוחות",
      "לבשל",
      "cuisine",
      "cuisinier",
      "cuisinière",
      "traiteur",
      "repas",
      "cuisiner",
    ],
  },
  {
    categoryId: "cleaning",
    words: [
      "clean",
      "cleaning",
      "cleaner",
      "cleaners",
      "housekeeping",
      "house keeping",
      "housekeeper",
      "maid",
      "tidy",
      "уборка",
      "уборщица",
      "уборщик",
      "клининг",
      "помыть",
      "чистка",
      "домработница",
      "убрать",
      "ניקיון",
      "נקיון",
      "מנקה",
      "עוזרת",
      "עוזר",
      "לנקות",
      "שטיפה",
      "ménage",
      "nettoyage",
      "femme de ménage",
      "aide ménagère",
      "nettoyer",
      "propreté",
    ],
  },
  {
    categoryId: "pickup_delivery",
    words: [
      "pickup",
      "pick up",
      "delivery",
      "courier",
      "driver",
      "errand",
      "errands",
      "доставка",
      "курьер",
      "водитель",
      "посылка",
      "забрать",
      "привезти",
      "перевозка",
      "משלוח",
      "משלוחים",
      "שליח",
      "שליחויות",
      "איסוף",
      "נהג",
      "הובלה",
      "livraison",
      "livreur",
      "coursier",
      "chauffeur",
      "colis",
      "course",
    ],
  },
  {
    categoryId: "home_maintenance",
    words: [
      "handyman",
      "plumber",
      "electrician",
      "repair",
      "repairs",
      "maintenance",
      "fix",
      "ремонт",
      "мастер",
      "сантехник",
      "электрик",
      "починить",
      "муж на час",
      "сборка мебели",
      "תיקונים",
      "תיקון",
      "הנדימן",
      "אינסטלטור",
      "חשמלאי",
      "אחזקה",
      "שיפוצים",
      "לתקן",
      "bricolage",
      "bricoleur",
      "réparation",
      "plombier",
      "électricien",
      "entretien",
      "dépannage",
    ],
  },
  {
    categoryId: "beauty_personal_care",
    words: [
      "beauty",
      "haircut",
      "hair",
      "nail",
      "nails",
      "manicure",
      "pedicure",
      "makeup",
      "barber",
      "salon",
      "massage",
      "lash",
      "lashes",
      "brow",
      "brows",
      "waxing",
      "facial",
      "красота",
      "маникюр",
      "педикюр",
      "ногти",
      "стрижка",
      "парикмахер",
      "волосы",
      "макияж",
      "массаж",
      "брови",
      "ресницы",
      "эпиляция",
      "יופי",
      "ציפורניים",
      "מניקור",
      "פדיקור",
      "תספורת",
      "ספר",
      "שיער",
      "איפור",
      "עיסוי",
      "גבות",
      "ריסים",
      "שעווה",
      "beauté",
      "ongles",
      "manucure",
      "pédicure",
      "coiffure",
      "coiffeur",
      "cheveux",
      "maquillage",
      "sourcils",
      "cils",
      "épilation",
    ],
  },
  {
    categoryId: "pet_help",
    words: [
      "pet",
      "dog",
      "cat",
      "dog walker",
      "petsitter",
      "pet sitter",
      "vet",
      "животные",
      "собака",
      "кошка",
      "выгул",
      "передержка",
      "חיות",
      "כלב",
      "חתול",
      "דוגווקר",
      "פנסיון",
      "animaux",
      "chien",
      "chat",
      "promenade",
    ],
  },
  {
    categoryId: "elderly_help",
    words: [
      "elderly",
      "senior",
      "elder care",
      "caregiver",
      "grandparent",
      "пожилые",
      "сиделка",
      "уход за пожилыми",
      "קשישים",
      "סיעוד",
      "מטפל",
      "מבוגרים",
      "personnes âgées",
      "aide aux seniors",
      "auxiliaire de vie",
    ],
  },
  {
    categoryId: "coaching_lessons",
    words: [
      "tutor",
      "tutoring",
      "teacher",
      "lesson",
      "lessons",
      "coach",
      "coaching",
      "english",
      "репетитор",
      "урок",
      "уроки",
      "учитель",
      "обучение",
      "английский",
      "מורה",
      "שיעור",
      "שיעורים",
      "שיעורים פרטיים",
      "אנגלית",
      "אימון",
      "cours",
      "professeur",
      "tuteur",
      "soutien scolaire",
      "anglais",
    ],
  },
  {
    categoryId: "shopping_errands",
    words: [
      "shopping",
      "groceries",
      "grocery",
      "покупки",
      "продукты",
      "магазин",
      "קניות",
      "סופר",
      "מצרכים",
      "courses",
      "achats",
      "supermarché",
    ],
  },
  {
    categoryId: "heavy_lifting_moving",
    words: [
      "moving",
      "mover",
      "lifting",
      "furniture",
      "переезд",
      "грузчик",
      "грузчики",
      "мебель",
      "הובלות",
      "סבל",
      "סבלות",
      "רהיטים",
      "מעבר דירה",
      "déménagement",
      "déménageur",
      "meubles",
    ],
  },
  {
    categoryId: "technical_help",
    words: [
      "computer",
      "wifi",
      "laptop",
      "it support",
      "tech help",
      "компьютер",
      "ноутбук",
      "вайфай",
      "техпомощь",
      "מחשב",
      "לפטופ",
      "טכנאי",
      "אינטרנט",
      "informatique",
      "ordinateur",
      "dépannage informatique",
    ],
  },
  {
    categoryId: "digital_creative",
    words: [
      "designer",
      "design",
      "marketing",
      "logo",
      "photographer",
      "дизайнер",
      "дизайн",
      "маркетинг",
      "логотип",
      "фотограф",
      "עיצוב",
      "מעצב",
      "שיווק",
      "לוגו",
      "צלם",
      "design",
      "graphiste",
      "photographe",
    ],
  },
  {
    categoryId: "paperwork_bureaucracy",
    words: [
      "paperwork",
      "bureaucracy",
      "forms",
      "documents",
      "документы",
      "бумаги",
      "перевод",
      "битуах",
      "מסמכים",
      "טפסים",
      "בירוקרטיה",
      "תרגום",
      "papiers",
      "documents",
      "formulaires",
      "administratif",
    ],
  },
  {
    categoryId: "event_help",
    words: [
      "party",
      "wedding",
      "host",
      "праздник",
      "свадьба",
      "мероприятие",
      "ведущий",
      "אירוע",
      "אירועים",
      "חתונה",
      "מסיבה",
      "événement",
      "fête",
      "mariage",
    ],
  },
];

const STOP_WORDS = new Set([
  "i",
  "im",
  "need",
  "want",
  "looking",
  "for",
  "a",
  "an",
  "the",
  "someone",
  "somebody",
  "to",
  "help",
  "with",
  "me",
  "find",
  "can",
  "you",
  "get",
  "some",
  "my",
  "in",
  "on",
  "at",
  "of",
  "and",
  "or",
  "мне",
  "нужен",
  "нужна",
  "нужно",
  "ищу",
  "хочу",
  "найти",
  "помощь",
  "помогите",
  "для",
  "на",
  "в",
  "с",
  "אני",
  "מחפש",
  "מחפשת",
  "צריך",
  "צריכה",
  "רוצה",
  "למצוא",
  "עזרה",
  "עם",
  "של",
  "את",
  "je",
  "cherche",
  "besoin",
  "veux",
  "trouver",
  "aide",
  "pour",
  "un",
  "une",
  "des",
  "de",
  "du",
  "la",
  "le",
  "avec",
]);

function stemToken(token: string): string {
  const w = token.toLowerCase().trim();
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(?:shes|ches|xes|ses|zes)$/.test(w) && w.length > 4) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) return w.slice(0, -1);
  return w;
}

function levenshteinWithin(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let rowMin = i;
    const curr = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
    for (let j = 0; j < curr.length; j += 1) prev[j] = curr[j]!;
  }
  return prev[b.length]! <= maxDist;
}

function tokensMatchFuzzy(a: string, b: string): boolean {
  if (a === b) return true;
  const stemA = stemToken(a);
  const stemB = stemToken(b);
  if (stemA === stemB) return true;
  if (stemA.length >= 4 && stemB.length >= 4) {
    if (stemA.startsWith(stemB) || stemB.startsWith(stemA)) {
      if (Math.abs(stemA.length - stemB.length) <= 2) return true;
    }
    const maxDist = Math.max(stemA.length, stemB.length) >= 7 ? 2 : 1;
    return levenshteinWithin(stemA, stemB, maxDist);
  }
  return false;
}

function meaningfulTokens(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function queryHasWord(query: string, word: string) {
  const q = query.toLowerCase();
  const needle = word.toLowerCase().trim();
  if (needle.length < 2) return false;
  if (needle.includes(" ")) return q.includes(needle);
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:[^\\p{L}\\p{N}]|$)`, "iu").test(q)) {
    return true;
  }
  const tokens = meaningfulTokens(q);
  return tokens.some((token) => tokensMatchFuzzy(token, needle));
}

export type AppSearchLocale = "en" | "he" | "fr" | "ru";

const FRENCH_HINT_WORDS = new Set([
  "ménage",
  "nettoyage",
  "nounou",
  "bricolage",
  "bricoleur",
  "livraison",
  "livreur",
  "coiffure",
  "coiffeur",
  "ongles",
  "manucure",
  "cuisine",
  "cuisinier",
  "plombier",
  "électricien",
  "déménagement",
  "cherche",
  "besoin",
  "bonjour",
  "coursier",
  "traiteur",
]);

/** Detect which of the 4 supported app languages the user is typing in, if clear. */
export function detectQueryLanguage(query: string): AppSearchLocale | null {
  const trimmed = query.trim();
  if (trimmed.length < 2) return null;
  if (/[\u0590-\u05FF]/.test(trimmed)) return "he";
  if (/[\u0400-\u04FF]/.test(trimmed)) return "ru";
  const lower = trimmed.toLowerCase();
  if (/[àâçéèêëîïôùûüÿœæ]/i.test(lower)) return "fr";
  const tokens = lower.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (tokens.some((t) => FRENCH_HINT_WORDS.has(t))) return "fr";
  if (/[a-z]{3,}/i.test(lower)) {
    const englishHits = CATEGORY_ALIASES.some((a) =>
      a.words.some((w) => /^[a-z\s]+$/.test(w) && queryHasWord(lower, w)),
    );
    if (englishHits || /\b(?:need|looking|help|near me|find)\b/i.test(lower)) {
      return "en";
    }
  }
  return null;
}

export function matchedCategoryIds(query: string): string[] {
  const ids = new Set<string>();
  for (const alias of CATEGORY_ALIASES) {
    if (alias.words.some((word) => queryHasWord(query, word))) {
      ids.add(alias.categoryId);
    }
  }
  return [...ids];
}

/** Words to look for in captions, plus the official category name. */
export function searchNeedles(query: string): string[] {
  const q = query.toLowerCase().trim();
  const needles = new Set<string>();
  const tokens = meaningfulTokens(q);
  for (const token of tokens) {
    if (token.length >= 2) {
      needles.add(token);
      const stemmed = stemToken(token);
      if (stemmed.length >= 2) needles.add(stemmed);
    }
  }
  for (const alias of CATEGORY_ALIASES) {
    for (const word of alias.words) {
      if (!word.includes(" ") && tokens.some((token) => tokensMatchFuzzy(token, word))) {
        needles.add(word);
        const stemmed = stemToken(word);
        if (stemmed.length >= 2) needles.add(stemmed);
      }
    }
  }
  if (tokens.length <= 2 && q.length >= 2) needles.add(q);
  for (const id of matchedCategoryIds(q)) {
    needles.add(id.replace(/_/g, " "));
    const label = postServiceCategoryLabel(id)?.toLowerCase();
    if (label && label.length >= 2) needles.add(label);
  }
  return [...needles];
}

export function textHitsNeedles(hay: string, needles: string[]) {
  const value = hay.toLowerCase();
  if (needles.some((needle) => needle.length >= 2 && value.includes(needle))) return true;
  const hayTokens = meaningfulTokens(value);
  return needles.some(
    (needle) =>
      needle.length >= 4 &&
      !needle.includes(" ") &&
      hayTokens.some((token) => tokensMatchFuzzy(token, needle)),
  );
}
