import {
  CHILDREN_AGES,
  chipsForCategory,
  catalogKeyFor,
  type ChipDef,
  type FollowUpDef,
} from "@/lib/requestHelpSuggestionCatalog";

const FIRST_AID: FollowUpDef = {
  key: "first_aid",
  options: ["first_aid_yes", "first_aid_no"],
};

const OFFER_LANGUAGES: FollowUpDef = {
  key: "offer_languages",
  multi: true,
  options: ["lang_hebrew", "lang_english", "lang_arabic", "lang_russian", "lang_french", "lang_other"],
};

const EXPERIENCE_YEARS: FollowUpDef = {
  key: "experience_years",
  options: ["exp_under_1", "exp_1_3", "exp_3_5", "exp_5_plus"],
};

const CERTIFICATIONS: FollowUpDef = {
  key: "certifications",
  multi: true,
  options: ["cert_cpr", "cert_first_aid", "cert_childcare", "cert_none"],
};

const NANNY_OFFER_CHIPS: ChipDef[] = [
  { slug: "babysitting", followUps: [CHILDREN_AGES] },
  { slug: "after_school_care", followUps: [CHILDREN_AGES] },
  { slug: "overnight_care", followUps: [CHILDREN_AGES] },
  { slug: "newborn_care", followUps: [CHILDREN_AGES] },
  { slug: "homework_help", followUps: [CHILDREN_AGES] },
  { slug: "school_pickup", followUps: [CHILDREN_AGES] },
  { slug: "extra_hands", followUps: [CHILDREN_AGES] },
];

function withMultiFollowUps(chips: ChipDef[]): ChipDef[] {
  return chips.map((chip) => {
    if (!chip.followUps?.length) return chip;
    return {
      ...chip,
      followUps: chip.followUps.map((followUp) =>
        followUp.key === "moreSpecifically" && followUp.options?.length
          ? { ...followUp, multi: true }
          : followUp,
      ),
    };
  });
}

export function chipsForOfferCategory(
  serviceType: string,
  otherType?: string | null,
): ChipDef[] {
  const key = catalogKeyFor(serviceType, otherType);
  if (key === "nanny") return NANNY_OFFER_CHIPS;
  return withMultiFollowUps(chipsForCategory(serviceType, otherType));
}

export function extraOfferFollowUps(
  serviceType: string,
  otherType?: string | null,
): FollowUpDef[] {
  const key = catalogKeyFor(serviceType, otherType);
  if (key === "nanny") {
    return [FIRST_AID, OFFER_LANGUAGES, EXPERIENCE_YEARS, CERTIFICATIONS];
  }
  return [];
}

export function offerFollowUpsForSlugs(
  serviceType: string,
  otherType: string | null | undefined,
  slugs: string[],
): FollowUpDef[] {
  const chips = chipsForOfferCategory(serviceType, otherType);
  const selected = new Set(slugs);
  const seen = new Set<string>();
  const out: FollowUpDef[] = [];
  for (const chip of chips) {
    if (!selected.has(chip.slug) || !chip.followUps) continue;
    for (const followUp of chip.followUps) {
      if (seen.has(followUp.key)) continue;
      seen.add(followUp.key);
      out.push(followUp);
    }
  }
  for (const extra of extraOfferFollowUps(serviceType, otherType)) {
    if (seen.has(extra.key)) continue;
    seen.add(extra.key);
    out.push(extra);
  }
  return out;
}
