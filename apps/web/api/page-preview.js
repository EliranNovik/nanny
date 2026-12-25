const SITE_ORIGIN = "https://www.tebnu.com";
const DEFAULT_IMAGE = `${SITE_ORIGIN}/images/landing-hero-og-v3.jpg`;

const ISRAEL_CITIES = [
  { slug: "tel-aviv", en: "Tel Aviv", he: "תל אביב", ru: "Тель-Авив", fr: "Tel-Aviv" },
  { slug: "jerusalem", en: "Jerusalem", he: "ירושלים", ru: "Иерусалим", fr: "Jérusalem" },
  { slug: "haifa", en: "Haifa", he: "חיפה", ru: "Хайфа", fr: "Haïfa" },
  { slug: "rishon-lezion", en: "Rishon LeZion", he: "ראשון לציון", ru: "Ришон-ле-Цион", fr: "Rishon LeZion" },
  { slug: "petah-tikva", en: "Petah Tikva", he: "פתח תקווה", ru: "Петах-Тиква", fr: "Petah Tikva" },
  { slug: "netanya", en: "Netanya", he: "נתניה", ru: "Нетания", fr: "Netanya" },
  { slug: "ashdod", en: "Ashdod", he: "אשדוד", ru: "Ашдод", fr: "Ashdod" },
  { slug: "beer-sheva", en: "Beer Sheva", he: "באר שבע", ru: "Беэр-Шева", fr: "Beer-Sheva" },
  { slug: "herzliya", en: "Herzliya", he: "הרצליה", ru: "Герцлия", fr: "Herzliya" },
  { slug: "raanana", en: "Ra'anana", he: "רעננה", ru: "Раанана", fr: "Ra'anana" },
  { slug: "ramat-gan", en: "Ramat Gan", he: "רמת גן", ru: "Рамат-Ган", fr: "Ramat Gan" },
  { slug: "holon", en: "Holon", he: "חולון", ru: "Холон", fr: "Holon" },
];

const CATEGORY_LABELS = {
  cleaning: { en: "Cleaning", he: "ניקיון", ru: "Уборка", fr: "Ménage" },
  cooking: { en: "Cooking & Home Meals", he: "בישול ביתי", ru: "Домашняя готовка", fr: "Cuisine à domicile" },
  pickup_delivery: { en: "Pick up & delivery", he: "איסוף ומשלוחים", ru: "Доставка и поручения", fr: "Livraison et courses" },
  nanny: { en: "Nanny & Babysitting", he: "בייביסיטר ומטפלות", ru: "Няня и бебиситтер", fr: "Nounou et baby-sitting" },
  home_maintenance: { en: "Home Maintenance & Handyman", he: "תיקונים והנדימן", ru: "Мелкий ремонт и мастер", fr: "Bricolage et entretien" },
  beauty_personal_care: { en: "Beauty & Personal Care", he: "יופי וטיפוח", ru: "Красота и уход", fr: "Beauté et soins" },
  heavy_lifting_moving: { en: "Moving & Heavy Lifting", he: "הובלות והרמת ציוד", ru: "Переезд и грузчики", fr: "Déménagement et manutention" },
  coaching_lessons: { en: "Coaching & Lessons", he: "שיעורים פרטיים ואימון", ru: "Репетиторы и обучение", fr: "Cours particuliers et coaching" },
  shopping_errands: { en: "Shopping & Errands", he: "קניות וסידורים", ru: "Покупки и поручения", fr: "Courses et commissions" },
  pet_help: { en: "Pet Sitting & Dog Walking", he: "טיפול בחיות מחמד ודוגיסיטר", ru: "Выгул и уход за питомцами", fr: "Garde d'animaux et promenade" },
  elderly_help: { en: "Elderly Support", he: "עזרה וליווי לקשישים", ru: "Помощь пожилым", fr: "Aide aux seniors" },
  paperwork_bureaucracy: { en: "Paperwork & Bureaucracy Help", he: "עזרה בטפסים ובירוקרטיה", ru: "Помощь с документами", fr: "Aide administrative" },
  event_help: { en: "Event Help", he: "עזרה באירועים", ru: "Помощь на мероприятиях", fr: "Aide événementielle" },
  technical_help: { en: "Technical & Computer Help", he: "תמיכה טכנית ומחשבים", ru: "Техподдержка и компьютеры", fr: "Assistance technique" },
  digital_creative: { en: "Digital & Creative Help", he: "עיצוב, וידאו ושיווק דיגיטלי", ru: "Дизайн и digital-услуги", fr: "Création et digital" },
  religious_community: { en: "Community & Holiday Help", he: "עזרה קהילתית וחגים", ru: "Помощь в общине", fr: "Aide communautaire" },
  other_help: { en: "Local Help", he: "עזרה מקומית", ru: "Помощь рядом", fr: "Aide locale" },
};

const LOCALIZED_PAGES = {
  "/": {
    en: {
      title: "Tebnu · Find Trusted Local Help & Services Near You in Israel",
      description:
        "Tebnu is a local help marketplace in Israel. Find trusted helpers for cleaning, cooking, babysitting, home repairs, and delivery — or offer your skills nearby.",
      heading: "Help is closer than you think.",
      body: "Ask once. Nearby helpers respond. Find local help for cleaning, cooking, babysitting, home maintenance, and pickup & delivery across Israel.",
    },
    he: {
      title: "Tebnu (תבנו) · עזרה מקומית אמינה ליד הבית בישראל",
      description:
        "תבנו היא פלטפורמה לעזרה מקומית בישראל. מצאו עוזרים אמינים לניקיון, בישול ביתי, בייביסיטר, תיקונים ומשלוחים — או הציעו את השירותים שלכם.",
      heading: "עזרה קרובה יותר ממה שנדמה.",
      body: "שואלים פעם אחת, ועוזרים קרובים מגיבים. מצאו עזרה מקומית לניקיון, בישול, בייביסיטר, אחזקת בית ומשלוחים בכל רחבי ישראל.",
    },
    ru: {
      title: "Tebnu · Надёжная помощь рядом с домом в Израиле",
      description:
        "Tebnu — маркетплейс локальной помощи в Израиле. Находите проверенных помощников для уборки, готовки, няни, ремонта и доставки рядом с вами.",
      heading: "Помощь ближе, чем кажется.",
      body: "Опубликуйте запрос один раз — и помощники рядом откликнутся. Уборка, готовка, няня, мелкий ремонт и доставка по всему Израилю.",
    },
    fr: {
      title: "Tebnu · Trouvez une aide locale de confiance en Israël",
      description:
        "Tebnu connecte les voisins en Israël pour l'aide à domicile : ménage, cuisine, baby-sitting, bricolage, courses et livraison.",
      heading: "L'aide est plus proche que vous ne le pensez.",
      body: "Publiez une demande une fois et recevez des réponses d'aides locales en Israël pour le ménage, la cuisine, la garde d'enfants et le bricolage.",
    },
  },
  "/searchpage": {
    en: {
      title: "Browse Local Help Offers Near You in Israel · Tebnu",
      description:
        "Browse active local help offers from trusted neighbors across Israel on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
      heading: "Browse Local Help Offers Near You",
      body: "Explore active offers from local helpers near you across cleaning, cooking, babysitting, home maintenance, and delivery on Tebnu.",
    },
    he: {
      title: "עיון בהצעות עזרה מקומיות בישראל · Tebnu",
      description:
        "עיינו בהצעות פעילות של עוזרים אמינים לידכם בישראל — ניקיון, בישול ביתי, בייביסיטר, תיקונים ומשלוחים באתר Tebnu.",
      heading: "הצעות עזרה מקומיות לידכם",
      body: "גלו הצעות זמינות של עוזרים מקומיים בתחומי הניקיון, הבישול, הבייביסיטר, התיקונים והמשלוחים.",
    },
    ru: {
      title: "Предложения локальной помощи в Израиле · Tebnu",
      description:
        "Смотрите активные предложения помощников рядом в Израиле — уборка, готовка, няня, ремонт и доставка на Tebnu.",
      heading: "Предложения помощи рядом с вами",
      body: "Изучите актуальные предложения от местных помощников в Израиле.",
    },
    fr: {
      title: "Parcourir les offres d'aide locale en Israël · Tebnu",
      description:
        "Découvrez les offres d'aides locales en Israël sur Tebnu : ménage, cuisine, baby-sitting, bricolage et livraison.",
      heading: "Offres d'aide locale près de chez vous",
      body: "Découvrez les offres disponibles d'aides locales en Israël.",
    },
  },
  "/browse-requests": {
    en: {
      title: "Browse Help Requests Near You in Israel · Tebnu",
      description:
        "Browse open local help requests from neighbors across Israel on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
      heading: "Browse Help Requests Near You",
      body: "Explore open help requests posted by neighbors near you and offer a helping hand on Tebnu.",
    },
    he: {
      title: "בקשות עזרה פתוחות לידכם בישראל · Tebnu",
      description:
        "צפו בבקשות עזרה פתוחות של שכנים בישראל והציעו עזרה — ניקיון, בישול, בייביסיטר, הנדימן ומשלוחים.",
      heading: "בקשות עזרה פתוחות לידכם",
      body: "גלו בקשות עזרה עדכניות באזורכם והציעו עזרה ישירות באתר Tebnu.",
    },
    ru: {
      title: "Открытые запросы на помощь рядом в Израиле · Tebnu",
      description:
        "Смотрите открытые запросы на помощь в Израиле — уборка, готовка, няня, ремонт и доставка на Tebnu.",
      heading: "Открытые запросы на помощь рядом",
      body: "Найдите актуальные запросы от соседей и откликнитесь на Tebnu.",
    },
    fr: {
      title: "Demandes d'aide ouvertes près de chez vous en Israël · Tebnu",
      description:
        "Parcourez les demandes d'aide locales ouvertes en Israël sur Tebnu : ménage, cuisine, baby-sitting, bricolage et livraison.",
      heading: "Demandes d'aide ouvertes près de chez vous",
      body: "Découvrez les demandes d'aide locales et proposez votre aide sur Tebnu.",
    },
  },
  "/register": {
    en: {
      title: "Register on Tebnu · Create Your Free Account",
      description:
        "Create your free Tebnu account in 3 quick steps to find trusted local helpers or offer your skills nearby.",
      heading: "Register on Tebnu",
      body: "Join Tebnu for free. Sign up with Google or email to ask for local help or offer your skills nearby.",
    },
    he: {
      title: "הרשמה ל-Tebnu · פתיחת חשבון חינם",
      description: "הירשמו חינם ל-Tebnu ב-3 צעדים פשוטים כדי למצוא עוזרים מקומיים או להציע את השירותים שלכם.",
      heading: "הרשמה ל-Tebnu",
      body: "הצטרפו בחינם עם Google או אימייל כדי למצוא עזרה קרובה או לעזור לאחרים.",
    },
    ru: {
      title: "Регистрация в Tebnu · Бесплатный аккаунт",
      description: "Создайте бесплатный аккаунт Tebnu за 3 шага, чтобы находить помощников или предлагать услуги рядом.",
      heading: "Регистрация в Tebnu",
      body: "Присоединяйтесь бесплатно через Google или email.",
    },
    fr: {
      title: "Inscription sur Tebnu · Compte gratuit",
      description: "Créez votre compte Tebnu gratuit en 3 étapes pour trouver de l'aide ou proposer vos services.",
      heading: "S'inscrire sur Tebnu",
      body: "Rejoignez Tebnu gratuitement avec Google ou votre e-mail.",
    },
  },
};

const PAGES = {
  "/register": {
    title: "Register on Tebnu · Create Your Free Account",
    description:
      "Create your free Tebnu account in 3 quick steps to find trusted local helpers or offer your skills nearby.",
    heading: "Register on Tebnu",
    body: "Join Tebnu for free. Sign up with Google or email to ask for local help or offer your skills nearby across cleaning, cooking, childcare, home repairs, and delivery.",
  },
  "/about": {
    title: "About Tebnu · Local Help for Home & Life in Israel",
    description:
      "Learn how Tebnu connects neighbors across Israel for trusted local help — from home maintenance, cleaning, and cooking to childcare, errands, and pickup & delivery.",
    heading: "About Tebnu",
    body: "Tebnu is a local help marketplace in Israel that makes it easy to ask for a hand or offer your skills nearby. Find trusted helpers for cleaning, cooking, babysitting, home repairs, errands, and delivery — or post your own offer in minutes.",
  },
  "/contact": {
    title: "Contact Tebnu · Support & Inquiries",
    description:
      "Get in touch with the Tebnu team for support, feedback, partnerships, or account questions.",
    heading: "Contact Tebnu",
    body: "Have a question, suggestion, or need help with your Tebnu account? Reach out to our support team at info@tebnu.com.",
  },
  "/stories": {
    title: "Stories · Tebnu Community & Guides",
    description:
      "Watch stories, community highlights, and guides from helpers and neighbors using Tebnu.",
    heading: "Tebnu Stories",
    body: "Explore real stories, tips, and short videos showing how neighbors help each other every day on Tebnu.",
  },
  "/public/posts": {
    title: "Local Help Offers & Posts in Israel · Tebnu",
    description:
      "Browse local help offers from trusted neighbors across Israel on Tebnu — home maintenance, cooking, cleaning, childcare, pickup & delivery, and more.",
    heading: "Local Help Offers & Posts",
    body: "Browse active offers from local helpers near you across cleaning, cooking, babysitting, home repairs, errands, and pickup & delivery.",
  },
  "/searchpage": {
    title: "Browse Local Help Offers Near You in Israel · Tebnu",
    description:
      "Browse active local help offers from trusted neighbors across Israel on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
    heading: "Browse Local Help Offers Near You",
    body: "Explore active offers from local helpers near you across cleaning, cooking, babysitting, home maintenance, and delivery on Tebnu.",
  },
  "/browse-requests": {
    title: "Browse Help Requests Near You in Israel · Tebnu",
    description:
      "Browse open local help requests from neighbors across Israel on Tebnu — cleaning, cooking, babysitting, home repairs, pickup & delivery, and more.",
    heading: "Browse Help Requests Near You",
    body: "Explore open help requests posted by neighbors near you and offer a helping hand on Tebnu.",
  },
  "/community/feed": {
    title: "Community Feed · Local Offers & Help Requests · Tebnu",
    description:
      "Explore local help offers and open requests from neighbors in Israel on Tebnu — cooking, cleaning, babysitting, home repairs, errands, and more.",
    heading: "Tebnu Community Feed",
    body: "Discover live offers and open help requests in your neighborhood. Connect directly with helpers or respond to someone who needs a hand today.",
  },
  "/client/helpers": {
    en: {
      title: "Find Trusted Local Helpers Near You in Israel · Tebnu",
      description:
        "Search and filter verified local helpers near you in Israel for cleaning, cooking, babysitting, home repairs, and delivery on Tebnu.",
      heading: "Find Helpers Near You",
      body: "Discover trusted helpers nearby by category, city, rating, and availability on Tebnu.",
    },
    he: {
      title: "מצאו עוזרים אמינים לידכם בישראל · Tebnu",
      description:
        "חפשו וסננו עוזרים מקומיים אמינים בישראל לניקיון, בישול, בייביסיטר, תיקונים ומשלוחים באתר Tebnu.",
      heading: "מצאו עוזרים קרובים אליכם",
      body: "גלו עוזרים זמינים לפי קטגוריה, עיר, דירוג וזמינות.",
    },
    ru: {
      title: "Найти надёжных помощников рядом в Израиле · Tebnu",
      description:
        "Ищите проверенных помощников рядом в Израиле для уборки, готовки, няни, ремонта и доставки на Tebnu.",
      heading: "Найти помощников рядом",
      body: "Проверенные помощники рядом по категориям, городам и отзывам.",
    },
    fr: {
      title: "Trouver des aides locales de confiance en Israël · Tebnu",
      description:
        "Recherchez des aides locales vérifiées près de chez vous en Israël sur Tebnu.",
      heading: "Trouver des aides près de chez vous",
      body: "Découvrez des aides locales disponibles par catégorie, ville et avis.",
    },
  },
  "/terms": {
    title: "Terms of Service · Tebnu",
    description: "Read the Tebnu Terms of Service governing use of the Tebnu platform.",
    heading: "Terms of Service",
    body: "Terms of Service for using Tebnu.",
  },
  "/privacy": {
    title: "Privacy Policy · Tebnu",
    description: "Read the Tebnu Privacy Policy explaining how we handle and protect your information.",
    heading: "Privacy Policy",
    body: "Privacy Policy for Tebnu.",
  },
  "/disclaimer": {
    title: "Disclaimer · Tebnu",
    description: "Read the Tebnu platform disclaimer and safety information.",
    heading: "Disclaimer",
    body: "Platform disclaimer for Tebnu.",
  },
};

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function normalizeLang(raw) {
  const base = String(raw || "en").split(/[-_]/)[0].toLowerCase();
  if (base === "he" || base === "ru" || base === "fr") return base;
  return "en";
}

function buildCategoryMeta(categoryId, cityObj, lang) {
  const labels = CATEGORY_LABELS[categoryId] || {
    en: categoryId.replace(/[_-]+/g, " "),
    he: categoryId.replace(/[_-]+/g, " "),
    ru: categoryId.replace(/[_-]+/g, " "),
    fr: categoryId.replace(/[_-]+/g, " "),
  };
  const label = labels[lang] || labels.en;
  const cityLabel = cityObj ? cityObj[lang] || cityObj.en : null;

  if (lang === "he") {
    return {
      label,
      cityLabel,
      title: cityLabel
        ? `${label} ב${cityLabel}, ישראל · עוזרים והצעות קרובות | תבנו`
        : `${label} קרוב אליי בישראל · עוזרים והצעות | תבנו`,
      description: cityLabel
        ? `מצאו ${label} ב${cityLabel} ובסביבה — עוזרים מומלצים, הצעות זמינות להיום ובקשות עזרה פתוחות באתר Tebnu.`
        : `מצאו ${label} קרוב אליכם בישראל — עוזרים זמינים עכשיו, מחירים ברורים ובקשות עזרה פתוחות באתר Tebnu.`,
      heading: cityLabel ? `${label} ב${cityLabel}` : `${label} בישראל`,
      body: cityLabel
        ? `עיינו בעוזרים מומלצים, הצעות פעילות ובקשות עזרה פתוחות בתחום ${label} ב${cityLabel}, ישראל.`
        : `עיינו בעוזרים מומלצים, הצעות פעילות ובקשות עזרה פתוחות בתחום ${label} ברחבי ישראל.`,
    };
  }
  if (lang === "ru") {
    return {
      label,
      cityLabel,
      title: cityLabel
        ? `${label} — ${cityLabel}, Израиль · Помощники рядом | Tebnu`
        : `${label} рядом в Израиле · Помощники и заказы | Tebnu`,
      description: cityLabel
        ? `Найдите проверенных помощников (${label}) в городе ${cityLabel}, Израиль на Tebnu.`
        : `Найдите проверенных помощников (${label}) рядом с вами в Израиле на Tebnu.`,
      heading: cityLabel ? `${label} — ${cityLabel}` : `${label} в Израиле`,
      body: `Смотрите активные предложения и открытые запросы (${label})${cityLabel ? ` в городе ${cityLabel}` : " в Израиле"} на Tebnu.`,
    };
  }
  if (lang === "fr") {
    return {
      label,
      cityLabel,
      title: cityLabel
        ? `${label} à ${cityLabel}, Israël · Aides locales | Tebnu`
        : `${label} près de chez vous en Israël · Tebnu`,
      description: cityLabel
        ? `Trouvez des aides de confiance (${label}) à ${cityLabel}, Israël sur Tebnu.`
        : `Trouvez des aides de confiance (${label}) près de chez vous en Israël sur Tebnu.`,
      heading: cityLabel ? `${label} à ${cityLabel}` : `${label} en Israël`,
      body: `Découvrez les aides disponibles et les demandes ouvertes (${label})${cityLabel ? ` à ${cityLabel}` : " en Israël"} sur Tebnu.`,
    };
  }

  return {
    label,
    cityLabel,
    title: cityLabel
      ? `${label} in ${cityLabel}, Israel · Helpers & Offers Near You | Tebnu`
      : `${label} Near Me in Israel · Helpers & Offers | Tebnu`,
    description: cityLabel
      ? `Find trusted ${label.toLowerCase()} helpers, local offers, and open help requests today in ${cityLabel}, Israel on Tebnu.`
      : `Find trusted ${label.toLowerCase()} helpers, local offers, and open help requests near you across Israel on Tebnu.`,
    heading: cityLabel ? `${label} in ${cityLabel}, Israel` : `${label} Near You in Israel`,
    body: cityLabel
      ? `Browse verified ${label.toLowerCase()} helpers, active offers, and open requests today in ${cityLabel}, Israel.`
      : `Browse verified ${label.toLowerCase()} helpers, active offers, and open requests near you across Israel.`,
  };
}

async function fetchSearchPageSnippets({ includeRequests = false } = {}) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key) return { posts: [], requests: [], helpers: [] };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const base = supabaseUrl.replace(/\/$/, "");
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const postLimit = includeRequests ? 100 : 40;
    const reqs = [
      fetch(
        `${base}/rest/v1/profile_posts?select=id,caption,post_type_id,custom_category,post_metadata,ai_generated_copy&order=created_at.desc&limit=${postLimit}`,
        { headers, signal: controller.signal },
      ),
      fetch(
        `${base}/rest/v1/profiles?full_name=not.is.null&select=id,full_name,city,bio&order=updated_at.desc.nullslast&limit=25`,
        { headers, signal: controller.signal },
      ),
    ];
    if (includeRequests) {
      reqs.push(
        fetch(
          `${base}/rest/v1/job_requests?status=in.(ready,notifying,confirmations_closed)&select=id,notes,service_type,location_city,ai_generated_copy&order=created_at.desc&limit=100`,
          { headers, signal: controller.signal },
        ),
      );
    }
    const [postsRes, helpersRes, reqRes] = await Promise.all(reqs);
    const posts = postsRes.ok ? await postsRes.json() : [];
    const helpers = helpersRes.ok ? await helpersRes.json() : [];
    const requests = reqRes && reqRes.ok ? await reqRes.json() : [];
    return {
      posts: Array.isArray(posts) ? posts : [],
      requests: Array.isArray(requests) ? requests : [],
      helpers: Array.isArray(helpers) ? helpers : [],
    };
  } catch {
    return { posts: [], requests: [], helpers: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBrowseRequestsSnippets() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const base = supabaseUrl.replace(/\/$/, "");
    const res = await fetch(
      `${base}/rest/v1/job_requests?status=in.(ready,notifying,confirmations_closed)&select=id,notes,service_type,location_city&order=created_at.desc&limit=25`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: controller.signal },
    );
    const data = res.ok ? await res.json() : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCategorySnippets(categoryId, cityEn) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !key) return { helpers: [], posts: [], requests: [] };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const base = supabaseUrl.replace(/\/$/, "");
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const safeCat = encodeURIComponent(categoryId);
    const cityFilter = cityEn ? `&city=ilike.*${encodeURIComponent(cityEn)}*` : "";
    const reqCityFilter = cityEn ? `&location_city=ilike.*${encodeURIComponent(cityEn)}*` : "";
    const postCityFilter = cityEn
      ? `&or=(post_metadata->>city.ilike.*${encodeURIComponent(cityEn)}*,post_metadata->>location.ilike.*${encodeURIComponent(cityEn)}*,post_metadata->>location_city.ilike.*${encodeURIComponent(cityEn)}*)`
      : "";
    const [helpersRes, postsRes, reqRes] = await Promise.all([
      fetch(
        `${base}/rest/v1/profiles?categories=cs.%7B${safeCat}%7D&full_name=not.is.null${cityFilter}&select=id,full_name,bio,city&limit=20`,
        { headers, signal: controller.signal },
      ),
      fetch(
        `${base}/rest/v1/profile_posts?or=(post_metadata->>category.eq.${safeCat},custom_category.eq.${safeCat},post_type_id.eq.${safeCat})${postCityFilter}&select=id,caption,post_metadata,ai_generated_copy&order=created_at.desc&limit=40`,
        { headers, signal: controller.signal },
      ),
      fetch(
        `${base}/rest/v1/job_requests?status=in.(ready,notifying,confirmations_closed)&service_type=eq.${safeCat}${reqCityFilter}&select=id,notes,location_city,ai_generated_copy&order=created_at.desc&limit=40`,
        { headers, signal: controller.signal },
      ),
    ]);
    const helpers = helpersRes.ok ? await helpersRes.json() : [];
    const posts = postsRes.ok ? await postsRes.json() : [];
    const requests = reqRes.ok ? await reqRes.json() : [];
    return {
      helpers: Array.isArray(helpers) ? helpers : [],
      posts: Array.isArray(posts) ? posts : [],
      requests: Array.isArray(requests) ? requests : [],
    };
  } catch {
    return { helpers: [], posts: [], requests: [] };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const rawPath = String(req.query.path || "").trim();
  const normalizedPath = rawPath.startsWith("/") ? rawPath.replace(/\/+$/, "") || "/" : `/${rawPath}`;
  const lang = normalizeLang(req.query.lang);
  const dir = lang === "he" ? "rtl" : "ltr";

  const localizedEntry = LOCALIZED_PAGES[normalizedPath];
  let meta = localizedEntry
    ? localizedEntry[lang] || localizedEntry.en
    : PAGES[normalizedPath];
  let categoryId = null;
  let cityObj = null;

  if (!meta && normalizedPath.startsWith("/browse/")) {
    const parts = normalizedPath.slice("/browse/".length).split("/").filter(Boolean);
    categoryId = decodeURIComponent(parts[0] || "").trim();
    const citySlug = decodeURIComponent(parts[1] || "").trim().toLowerCase();
    if (citySlug) {
      cityObj = ISRAEL_CITIES.find((c) => c.slug === citySlug) || null;
      if (!cityObj) return res.status(404).send("Not found");
    }
    meta = buildCategoryMeta(categoryId, cityObj, lang);
  }

  if (!meta) return res.status(404).send("Not found");

  const canonical =
    lang === "en"
      ? `${SITE_ORIGIN}${normalizedPath}`
      : `${SITE_ORIGIN}${normalizedPath}?lang=${lang}`;

  const hreflangTags = [
    `<link rel="alternate" hreflang="en-IL" href="${escapeHtml(`${SITE_ORIGIN}${normalizedPath}`)}" />`,
    `<link rel="alternate" hreflang="he-IL" href="${escapeHtml(`${SITE_ORIGIN}${normalizedPath}?lang=he`)}" />`,
    `<link rel="alternate" hreflang="ru-IL" href="${escapeHtml(`${SITE_ORIGIN}${normalizedPath}?lang=ru`)}" />`,
    `<link rel="alternate" hreflang="fr-IL" href="${escapeHtml(`${SITE_ORIGIN}${normalizedPath}?lang=fr`)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(`${SITE_ORIGIN}${normalizedPath}`)}" />`,
  ].join("\n");

  const navLinks = [
    ["Home", "/"],
    ["Cleaning", "/browse/cleaning"],
    ["Cooking", "/browse/cooking"],
    ["Pick up & delivery", "/browse/pickup_delivery"],
    ["Nanny", "/browse/nanny"],
    ["Home Maintenance", "/browse/home_maintenance"],
    ["Browse Requests", "/browse-requests"],
    ["Find Helpers", "/client/helpers"],
    ["Community Feed", "/community/feed"],
    ["Local Posts", "/public/posts"],
    ["Stories", "/stories"],
    ["About", "/about"],
    ["Register", "/register"],
  ]
    .map(([label, href]) => `<a href="${SITE_ORIGIN}${href}">${escapeHtml(label)}</a>`)
    .join(" · ");

  let dynamicListHtml = "";
  if (categoryId) {
    const { helpers, posts, requests } = await fetchCategorySnippets(categoryId, cityObj?.en);
    const helperItems = helpers
      .filter((h) => h?.id && h?.full_name)
      .map((h) => {
        const label = [h.full_name, h.city, h.bio].filter(Boolean).join(" — ");
        return `<li><a href="${SITE_ORIGIN}/profile/${encodeURIComponent(h.id)}">${escapeHtml(String(label).slice(0, 140))}</a></li>`;
      });
    const requestItems = requests
      .filter((r) => r?.id)
      .map((r) => {
        const ai = r.ai_generated_copy && typeof r.ai_generated_copy === "object" ? r.ai_generated_copy : {};
        const label = [ai.title, r.notes, r.location_city].filter(Boolean).join(" — ") || `${meta.label} request`;
        return `<li><a href="${SITE_ORIGIN}/requests/${encodeURIComponent(r.id)}">${escapeHtml(String(label).slice(0, 220))}</a></li>`;
      });
    const postItems = posts
      .filter((p) => p?.id)
      .map((p) => {
        const pm = p.post_metadata && typeof p.post_metadata === "object" ? p.post_metadata : {};
        const ai = p.ai_generated_copy && typeof p.ai_generated_copy === "object" ? p.ai_generated_copy : {};
        const city = pm.city || pm.location_city || pm.location || "";
        const label = [ai.title || pm.event_name || pm.title, p.caption || ai.short_text, city].filter(Boolean).join(" — ") || `${meta.label} offer on Tebnu`;
        return `<li><a href="${SITE_ORIGIN}/offers/${encodeURIComponent(p.id)}">${escapeHtml(String(label).slice(0, 220))}</a></li>`;
      });
    const cityLinks = ISRAEL_CITIES.map(
      (c) => `<a href="${SITE_ORIGIN}/browse/${encodeURIComponent(categoryId)}/${c.slug}">${escapeHtml(c[lang] || c.en)}</a>`,
    ).join(" · ");

    const sections = [];
    if (helperItems.length > 0) {
      sections.push(`<section><h2>Top ${escapeHtml(meta.label)} Helpers</h2><ul>${helperItems.join("")}</ul></section>`);
    }
    if (postItems.length > 0) {
      sections.push(`<section><h2>${escapeHtml(meta.label)} Offers</h2><ul>${postItems.join("")}</ul></section>`);
    }
    if (requestItems.length > 0) {
      sections.push(`<section><h2>Open ${escapeHtml(meta.label)} Requests</h2><ul>${requestItems.join("")}</ul></section>`);
    }
    sections.push(`<section><h2>${escapeHtml(meta.label)} in Israeli Cities</h2><p>${cityLinks}</p></section>`);
    dynamicListHtml = sections.join("\n");
  } else if (
    normalizedPath === "/searchpage" ||
    normalizedPath === "/public/posts" ||
    normalizedPath === "/community/feed" ||
    normalizedPath === "/client/helpers"
  ) {
    const includeRequests = normalizedPath === "/community/feed" || normalizedPath === "/public/posts";
    const { posts, requests, helpers } = await fetchSearchPageSnippets({ includeRequests });
    const postItems = posts
      .filter((p) => p?.id)
      .map((p) => {
        const pm = p.post_metadata && typeof p.post_metadata === "object" ? p.post_metadata : {};
        const ai = p.ai_generated_copy && typeof p.ai_generated_copy === "object" ? p.ai_generated_copy : {};
        const cat = String(pm.category || pm.service_type || p.custom_category || p.post_type_id || "local help").replace(/[_-]+/g, " ");
        const city = pm.city || pm.location_city || pm.location || "";
        const headline = ai.title || pm.event_name || pm.title || "";
        const snippet = p.caption || ai.short_text || ai.feed_preview || "";
        const label = [headline, snippet, cat, city].filter(Boolean).join(" — ");
        return `<li><a href="${SITE_ORIGIN}/offers/${encodeURIComponent(p.id)}">${escapeHtml(String(label).slice(0, 220))}</a></li>`;
      });
    const requestItems = requests
      .filter((r) => r?.id)
      .map((r) => {
        const ai = r.ai_generated_copy && typeof r.ai_generated_copy === "object" ? r.ai_generated_copy : {};
        const cat = String(r.service_type || "local help").replace(/[_-]+/g, " ");
        const label = [ai.title, r.notes, cat, r.location_city].filter(Boolean).join(" — ");
        return `<li><a href="${SITE_ORIGIN}/requests/${encodeURIComponent(r.id)}">${escapeHtml(String(label).slice(0, 220))}</a></li>`;
      });
    const helperItems = helpers
      .filter((h) => h?.id && h?.full_name)
      .map((h) => {
        const label = [h.full_name, h.city, h.bio].filter(Boolean).join(" — ");
        return `<li><a href="${SITE_ORIGIN}/profile/${encodeURIComponent(h.id)}">${escapeHtml(String(label).slice(0, 140))}</a></li>`;
      });
    const catLinks = Object.entries(CATEGORY_LABELS)
      .map(
        ([id, labels]) =>
          `<a href="${SITE_ORIGIN}/browse/${encodeURIComponent(id)}">${escapeHtml(labels[lang] || labels.en)}</a>`,
      )
      .join(" · ");
    const sections = [`<section><h2>Browse by Category</h2><p>${catLinks}</p></section>`];
    if (postItems.length > 0) {
      sections.push(`<section><h2>Latest Local Help Offers</h2><ul>${postItems.join("")}</ul></section>`);
    }
    if (requestItems.length > 0) {
      sections.push(`<section><h2>Open Help Requests</h2><ul>${requestItems.join("")}</ul></section>`);
    }
    if (helperItems.length > 0) {
      sections.push(`<section><h2>Featured Helpers in Israel</h2><ul>${helperItems.join("")}</ul></section>`);
    }
    dynamicListHtml = sections.join("\n");
  } else if (normalizedPath === "/browse-requests") {
    const requests = await fetchBrowseRequestsSnippets();
    const requestItems = requests
      .filter((r) => r?.id)
      .map((r) => {
        const cat = String(r.service_type || "local help").replace(/[_-]+/g, " ");
        const label = [r.notes, r.location_city, cat].filter(Boolean).join(" — ");
        return `<li><a href="${SITE_ORIGIN}/requests/${encodeURIComponent(r.id)}">${escapeHtml(String(label).slice(0, 140))}</a></li>`;
      });
    if (requestItems.length > 0) {
      dynamicListHtml = `<section><h2>Open Help Requests</h2><ul>${requestItems.join("")}</ul></section>`;
    }
  }

  const areaServed = cityObj
    ? {
        "@type": "City",
        name: cityObj.en,
        containedInPlace: { "@type": "Country", name: "Israel" },
      }
    : { "@type": "Country", name: "Israel" };

  const jsonLd = categoryId
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "CollectionPage",
            name: meta.heading,
            description: meta.description,
            url: canonical,
            inLanguage: lang,
            isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
          },
          {
            "@type": "Service",
            serviceType: meta.label,
            provider: { "@type": "Organization", name: "Tebnu", url: SITE_ORIGIN },
            areaServed,
          },
        ],
      }
    : {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: meta.heading,
        description: meta.description,
        url: canonical,
        inLanguage: lang,
        isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
      };

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=1800");
  res.status(200).send(`<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(meta.title)}</title>
<meta name="description" content="${escapeHtml(meta.description)}" />
<meta name="robots" content="index, follow" />
<link rel="canonical" href="${escapeHtml(canonical)}" />
${hreflangTags}
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Tebnu" />
<meta property="og:title" content="${escapeHtml(meta.title)}" />
<meta property="og:description" content="${escapeHtml(meta.description)}" />
<meta property="og:url" content="${escapeHtml(canonical)}" />
<meta property="og:image" content="${escapeHtml(DEFAULT_IMAGE)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(meta.title)}" />
<meta name="twitter:description" content="${escapeHtml(meta.description)}" />
<meta name="twitter:image" content="${escapeHtml(DEFAULT_IMAGE)}" />
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <header><nav>${navLinks}</nav></header>
  <main>
    <h1>${escapeHtml(meta.heading)}</h1>
    <p>${escapeHtml(meta.body)}</p>
    ${dynamicListHtml}
    <p><a href="${escapeHtml(canonical)}">Open ${escapeHtml(meta.heading)} on Tebnu</a></p>
  </main>
</body>
</html>`);
}
