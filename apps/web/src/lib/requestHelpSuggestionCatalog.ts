/** Chip catalog for the 4-step post-a-request wizard. Keys are service_type, or other_type when service_type is other_help. */

export type FollowUpKind = "text" | "chips" | "addresses";

export type FollowUpDef = {
  key: string;
  required?: boolean;
  multi?: boolean;
  options?: string[];
  kind?: FollowUpKind;
};

export type ChipDef = {
  slug: string;
  followUps?: FollowUpDef[];
};

const HOME_SIZE: FollowUpDef = {
  key: "home_size",
  required: true,
  options: ["studio", "one_bedroom", "two_bedrooms", "three_bedrooms", "four_plus"],
};

const PEOPLE_COUNT: FollowUpDef = {
  key: "people_count",
  required: true,
  options: ["people_1_2", "people_3_5", "people_6_10", "people_11_plus"],
};

export const CHILDREN_AGES: FollowUpDef = {
  key: "children_ages",
  required: true,
  multi: true,
  options: ["age_under_1", "age_1_2", "age_3_5", "age_6_9", "age_10_plus"],
};

const DURATION: FollowUpDef = {
  key: "duration",
  required: true,
  options: ["duration_1", "duration_2", "duration_3", "duration_4_plus", "duration_flexible"],
};

const ADDRESSES: FollowUpDef = {
  key: "pickup_dropoff",
  required: true,
  kind: "addresses",
};

export const REQUEST_HELP_CHIP_CATALOG: Record<string, ChipDef[]> = {
  cleaning: [
    { slug: "general_home_cleaning", followUps: [HOME_SIZE] },
    { slug: "kitchen" },
    { slug: "bathroom" },
    {
      slug: "laundry_ironing",
      followUps: [
        {
          key: "laundry_tasks",
          required: true,
          multi: true,
          options: ["wash", "fold", "iron"],
        },
      ],
    },
    { slug: "after_event" },
  ],
  cooking: [
    { slug: "cook_a_meal", followUps: [PEOPLE_COUNT] },
    { slug: "prepare_meals_week", followUps: [PEOPLE_COUNT] },
    { slug: "prep_ingredients" },
    {
      slug: "cook_for_guests",
      followUps: [
        {
          key: "guests_count",
          required: true,
          options: ["people_1_2", "people_3_5", "people_6_10", "people_11_plus"],
        },
      ],
    },
  ],
  nanny: [
    { slug: "babysitting", followUps: [CHILDREN_AGES, DURATION] },
    { slug: "after_school_care", followUps: [CHILDREN_AGES] },
    { slug: "overnight_care", followUps: [CHILDREN_AGES] },
    { slug: "newborn_care", followUps: [CHILDREN_AGES] },
    { slug: "school_pickup", followUps: [CHILDREN_AGES, ADDRESSES] },
    { slug: "extra_hands", followUps: [CHILDREN_AGES] },
  ],
  home_maintenance: [
    {
      slug: "assemble_furniture",
      followUps: [
        {
          key: "what_assembling",
          required: true,
          options: ["desk", "bed", "wardrobe", "shelving", "other"],
        },
      ],
    },
    {
      slug: "hang_install",
      followUps: [
        {
          key: "what_installing",
          required: true,
          options: ["shelf", "curtains", "mirror", "other"],
        },
      ],
    },
    {
      slug: "fix_something",
      followUps: [
        {
          key: "item_kind",
          required: true,
          options: [
            "leaking_pipe",
            "kitchen_sink",
            "faucet_tap",
            "toilet",
            "door_lock",
            "window",
            "light_fixture",
            "appliance",
            "other",
          ],
        },
      ],
    },
    {
      slug: "paint_touch_up",
      followUps: [
        {
          key: "how_much_paint",
          required: true,
          options: ["small_touch_up", "one_wall", "one_room"],
        },
      ],
    },
  ],
  pickup_delivery: [
    { slug: "package_documents", followUps: [ADDRESSES] },
    { slug: "groceries", followUps: [ADDRESSES] },
    { slug: "food_order", followUps: [ADDRESSES] },
    { slug: "furniture_bulky", followUps: [ADDRESSES] },
  ],
  beauty_personal_care: [
    {
      slug: "haircut_or_trim",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["adult_haircut", "child_haircut", "beard_trim"],
        },
      ],
    },
    {
      slug: "hair_styling",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["blow_dry", "braids", "curls_straightening", "updo"],
        },
      ],
    },
    {
      slug: "makeup",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["event_makeup", "bridal_makeup", "everyday_makeup_lesson"],
        },
      ],
    },
    {
      slug: "nails",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["manicure", "pedicure", "gel_polish", "gel_removal"],
        },
      ],
    },
    {
      slug: "brows_hair_removal",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["brow_shaping", "threading", "waxing"],
        },
      ],
    },
  ],
  heavy_lifting_moving: [
    { slug: "move_one_heavy_item", followUps: [{ key: "item_description", required: true, kind: "text" }] },
    { slug: "carry_boxes" },
    { slug: "load_unload_vehicle" },
    { slug: "move_furniture_in_home" },
    { slug: "pack_or_unpack" },
    { slug: "clear_bulky_items" },
  ],
  coaching_lessons: [
    {
      slug: "schoolwork_exam_prep",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["math", "english", "hebrew", "science", "another_subject"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
    {
      slug: "language_practice",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["conversation", "reading_writing", "beginner_lessons", "exam_practice"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
    {
      slug: "computer_skills",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["smartphone_basics", "computer_basics", "excel_sheets", "coding"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
    {
      slug: "music_lessons",
      followUps: [
        {
          key: "music_instrument",
          required: true,
          options: ["piano_keyboard", "guitar", "singing", "another_instrument"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
    {
      slug: "fitness_sports",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["personal_training", "running", "swimming", "learn_a_sport"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
    {
      slug: "career_interview",
      followUps: [
        {
          key: "moreSpecifically",
          required: true,
          options: ["mock_interview", "presentation_practice", "job_search_coaching"],
        },
        {
          key: "lesson_place",
          required: true,
          options: ["online", "in_person", "either_place"],
        },
      ],
    },
  ],
  shopping_errands: [
    { slug: "shop_for_groceries" },
    { slug: "buy_from_store" },
    { slug: "find_something_locally" },
    { slug: "return_or_exchange" },
    { slug: "post_something" },
    { slug: "run_several_errands" },
  ],
  pet_help: [
    { slug: "walk_my_dog" },
    { slug: "visit_and_feed" },
    { slug: "look_after_pet" },
    { slug: "groom_my_pet" },
    { slug: "take_pet_somewhere" },
    { slug: "help_with_training" },
  ],
  elderly_help: [
    { slug: "company_check_in" },
    { slug: "accompany_someone" },
    { slug: "everyday_errands" },
    { slug: "phone_or_device" },
    { slug: "everyday_tasks_home" },
    { slug: "read_organize_mail" },
  ],
  paperwork_bureaucracy: [
    { slug: "understand_a_letter" },
    { slug: "fill_out_a_form" },
    { slug: "book_change_appointment" },
    { slug: "prepare_submit_documents" },
    { slug: "contact_an_office" },
    { slug: "get_language_help" },
  ],
  event_help: [
    {
      slug: "plan_or_organize_event",
      followUps: [
        {
          key: "event_kind",
          multi: true,
          options: [
            "wedding",
            "birthday_party",
            "bar_bat_mitzvah",
            "corporate_event",
            "private_party",
            "something_else",
          ],
        },
      ],
    },
    { slug: "set_up_the_space" },
    { slug: "food_and_drinks" },
    { slug: "welcome_guide_guests" },
    { slug: "run_an_activity" },
    { slug: "help_during_event" },
    { slug: "pack_up_clean" },
  ],
  digital_creative: [
    { slug: "set_up_or_fix_device" },
    { slug: "move_organize_files" },
    { slug: "design_something" },
    { slug: "edit_photos_video" },
    { slug: "help_with_website" },
    { slug: "improve_a_document" },
  ],
  religious_community: [
    { slug: "prepare_for_holiday" },
    { slug: "help_with_service" },
    { slug: "learn_or_practice" },
    { slug: "find_community_resource" },
    { slug: "organize_volunteers" },
    { slug: "family_occasion" },
  ],
};

const SUGGESTION_SLUG_TO_CATALOG_KEY: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [key, chips] of Object.entries(REQUEST_HELP_CHIP_CATALOG)) {
    for (const chip of chips) {
      if (!map[chip.slug]) map[chip.slug] = key;
    }
  }
  return map;
})();

/** Legacy free-text / other_type values that map onto a catalog key. */
const HINT_ALIASES: Record<string, string> = {
  caregiving: "elderly_help",
  caregiver: "elderly_help",
  elderly: "elderly_help",
  elderly_care: "elderly_help",
  elder_care: "elderly_help",
  technical: "technical_help",
  tech: "technical_help",
  tech_help: "technical_help",
  computer: "technical_help",
  it_support: "technical_help",
  dog_walking: "pet_help",
  dog_walk: "pet_help",
  pets: "pet_help",
  shopping: "shopping_errands",
  grocery: "shopping_errands",
  groceries: "shopping_errands",
  moving: "heavy_lifting_moving",
  lifting: "heavy_lifting_moving",
  beauty: "beauty_personal_care",
  tutoring: "coaching_lessons",
  tutor: "coaching_lessons",
  coaching: "coaching_lessons",
  lessons: "coaching_lessons",
  paperwork: "paperwork_bureaucracy",
  event: "event_help",
  events: "event_help",
  creative: "digital_creative",
  digital: "digital_creative",
  religious: "religious_community",
};

function normalizeHint(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/** Catalog key (`home_maintenance`, `pet_help`, …) from a stored id or task slug. */
export function catalogKeyFromHint(value: string | null | undefined): string | null {
  const id = normalizeHint(value || "");
  if (!id) return null;
  if (REQUEST_HELP_CHIP_CATALOG[id]) return id;
  if (SUGGESTION_SLUG_TO_CATALOG_KEY[id]) return SUGGESTION_SLUG_TO_CATALOG_KEY[id];
  return HINT_ALIASES[id] ?? null;
}

/** Catalog key (`home_maintenance`, `pet_help`, …) inferred from wizard task chips. */
export function catalogKeyFromSuggestionSlugs(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const raw = (details as { suggestion_slugs?: unknown }).suggestion_slugs;
  if (!Array.isArray(raw)) return null;
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const key = catalogKeyFromHint(item);
    if (key) return key;
  }
  return null;
}

export const MAIN_REQUEST_SERVICE_TYPES = [
  "cleaning",
  "cooking",
  "pickup_delivery",
  "nanny",
  "home_maintenance",
] as const;

export const OTHER_REQUEST_SUBCATEGORIES = [
  "beauty_personal_care",
  "heavy_lifting_moving",
  "coaching_lessons",
  "shopping_errands",
  "pet_help",
  "elderly_help",
  "paperwork_bureaucracy",
  "event_help",
  "digital_creative",
  "religious_community",
] as const;

export type MainRequestServiceType = (typeof MAIN_REQUEST_SERVICE_TYPES)[number];
export type OtherRequestSubcategory = (typeof OTHER_REQUEST_SUBCATEGORIES)[number];

export function isMainRequestServiceType(value: string | null | undefined): value is MainRequestServiceType {
  return !!value && (MAIN_REQUEST_SERVICE_TYPES as readonly string[]).includes(value);
}

export function isOtherRequestSubcategory(value: string | null | undefined): value is OtherRequestSubcategory {
  return !!value && (OTHER_REQUEST_SUBCATEGORIES as readonly string[]).includes(value);
}

export function catalogKeyFor(serviceType: string, otherType?: string | null): string {
  if (serviceType === "other_help") return otherType?.trim() || "other_help";
  return serviceType;
}

export function chipsForCategory(serviceType: string, otherType?: string | null): ChipDef[] {
  return REQUEST_HELP_CHIP_CATALOG[catalogKeyFor(serviceType, otherType)] ?? [];
}

export function requiredFollowUpsForSlugs(
  serviceType: string,
  otherType: string | null | undefined,
  slugs: string[],
): FollowUpDef[] {
  const chips = chipsForCategory(serviceType, otherType);
  const selected = new Set(slugs);
  const seen = new Set<string>();
  const out: FollowUpDef[] = [];
  for (const chip of chips) {
    if (!selected.has(chip.slug) || !chip.followUps) continue;
    for (const followUp of chip.followUps) {
      if (!followUp.required) continue;
      if (seen.has(followUp.key)) continue;
      seen.add(followUp.key);
      out.push(followUp);
    }
  }
  return out;
}

export function followUpValueFilled(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some((item) => typeof item === "string" && item.trim());
  return false;
}

export type ResolvedRequestCategory = {
  service_type: string;
  other_type?: string;
};

/** Map URL `category` / `service` (and optional `sub`) to the wizard service type. */
export function resolveRequestCategoryPreset(
  raw: string | null | undefined,
  sub?: string | null,
): ResolvedRequestCategory | null {
  const value = raw?.trim() || "";
  if (!value) return null;
  if (isMainRequestServiceType(value)) return { service_type: value };
  if (isOtherRequestSubcategory(value)) {
    return { service_type: "other_help", other_type: value };
  }
  if (value === "other_help") {
    if (sub && isOtherRequestSubcategory(sub)) {
      return { service_type: "other_help", other_type: sub };
    }
    return { service_type: "other_help" };
  }
  return null;
}
