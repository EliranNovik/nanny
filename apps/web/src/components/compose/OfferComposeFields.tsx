import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DualLocationPicker } from "@/components/DualLocationPicker";
import { LocationPicker } from "@/components/LocationPicker";
import { cn, noFieldSpinnerClass } from "@/lib/utils";
import {
  chipLabel,
  followUpOptionLabel,
  followUpPrompt,
  type FollowUpAnswers,
} from "@/lib/createJobRequestSubmit";
import type { FollowUpDef } from "@/lib/requestHelpSuggestionCatalog";
import {
  chipsForOfferCategory,
  offerFollowUpsForSlugs,
} from "@/lib/offerServiceSuggestionCatalog";
import {
  offerRatePlaceholder,
  type OfferAvailability,
  type OfferAvailabilityWhen,
  type OfferRateType,
} from "@/lib/offerAvailability";

type LocationValue = {
  address: string;
  lat?: number;
  lng?: number;
};

const OFFER_WHEN_OPTIONS: { id: OfferAvailabilityWhen; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "flexible", label: "I’m flexible" },
];

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

function OfferChipButton({
  selected,
  onClick,
  disabled,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-full border px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50",
        selected
          ? "border-transparent bg-emerald-600 text-white"
          : "border-zinc-200 bg-white text-foreground hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-zinc-800",
      )}
    >
      {children}
    </button>
  );
}

function OfferComposeFieldsInner({
  categoryId,
  otherType,
  suggestionSlugs,
  onSuggestionSlugsChange,
  followUp,
  onFollowUpChange,
  availability,
  onAvailabilityChange,
  location,
  onLocationChange,
  pickupFrom,
  pickupTo,
  onPickupFromChange,
  onPickupToChange,
  rate,
  onRateChange,
  rateType,
  onRateTypeChange,
  submitting,
  showLocationAndRate = true,
}: {
  categoryId: string;
  otherType?: string | null;
  suggestionSlugs: string[];
  onSuggestionSlugsChange: (next: string[]) => void;
  followUp: FollowUpAnswers;
  onFollowUpChange: (next: FollowUpAnswers) => void;
  availability: OfferAvailability;
  onAvailabilityChange: (next: OfferAvailability) => void;
  location: LocationValue;
  onLocationChange: (next: LocationValue) => void;
  pickupFrom: LocationValue;
  pickupTo: LocationValue;
  onPickupFromChange: (next: LocationValue) => void;
  onPickupToChange: (next: LocationValue) => void;
  rate: string;
  onRateChange: (next: string) => void;
  rateType: OfferRateType;
  onRateTypeChange: (next: OfferRateType) => void;
  submitting?: boolean;
  showLocationAndRate?: boolean;
}) {
  const { t } = useTranslation();
  const catalogKey = categoryId === "other_help" ? otherType || "other_help" : categoryId;
  const chips = useMemo(
    () => chipsForOfferCategory(categoryId, otherType),
    [categoryId, otherType],
  );
  const followUps = useMemo(
    () => offerFollowUpsForSlugs(categoryId, otherType, suggestionSlugs),
    [categoryId, otherType, suggestionSlugs],
  );

  function toggleChip(slug: string) {
    const selected = suggestionSlugs.includes(slug);
    const next = selected
      ? suggestionSlugs.filter((item) => item !== slug)
      : [...suggestionSlugs, slug];
    const keep = new Set(offerFollowUpsForSlugs(categoryId, otherType, next).map((item) => item.key));
    const nextFollowUp: FollowUpAnswers = {};
    for (const [key, value] of Object.entries(followUp)) {
      if (keep.has(key)) nextFollowUp[key] = value;
    }
    onSuggestionSlugsChange(next);
    onFollowUpChange(nextFollowUp);
  }

  function setFollowUp(key: string, value: string | string[]) {
    onFollowUpChange({ ...followUp, [key]: value });
  }

  function toggleFollowUpOption(item: FollowUpDef, option: string) {
    const current = followUp[item.key];
    if (item.multi) {
      const list = Array.isArray(current) ? current : current ? [current] : [];
      setFollowUp(item.key, toggleId(list, option));
      return;
    }
    setFollowUp(item.key, current === option ? "" : option);
  }

  return (
    <div className="space-y-4">
      {chips.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[13px] font-bold text-foreground">
            {t("composePost.offerService.chipsHint", {
              defaultValue: "What can you help with?",
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <OfferChipButton
                key={chip.slug}
                selected={suggestionSlugs.includes(chip.slug)}
                onClick={() => toggleChip(chip.slug)}
                disabled={submitting}
              >
                {chipLabel(chip.slug)}
              </OfferChipButton>
            ))}
          </div>
        </div>
      ) : null}

      {followUps.map((item) => {
        if (item.kind === "addresses") return null;
        const current = followUp[item.key];
        const selected = Array.isArray(current) ? current : current ? [current] : [];
        return (
          <div key={item.key} className="space-y-2">
            <label className="text-[13px] font-bold text-foreground">
              {followUpPrompt(item.key)}
            </label>
            {item.options?.length ? (
              <div className="flex flex-wrap gap-2">
                {item.options.map((option) => (
                  <OfferChipButton
                    key={option}
                    selected={selected.includes(option)}
                    onClick={() => toggleFollowUpOption(item, option)}
                    disabled={submitting}
                  >
                    {followUpOptionLabel(option)}
                  </OfferChipButton>
                ))}
              </div>
            ) : (
              <textarea
                value={typeof current === "string" ? current : ""}
                onChange={(e) => setFollowUp(item.key, e.target.value)}
                placeholder={followUpPrompt(item.key)}
                disabled={submitting}
                rows={3}
                className="min-h-[72px] w-full resize-none rounded-xl border border-input bg-muted/40 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 dark:bg-zinc-800/60"
              />
            )}
          </div>
        );
      })}

      <div className="space-y-2">
        <label className="text-[13px] font-bold text-foreground">
          {t("composePost.offerService.availabilityLabel", {
            defaultValue: "When are you available?",
          })}
        </label>
        <div className="flex flex-wrap gap-2">
          {OFFER_WHEN_OPTIONS.map((option) => (
            <OfferChipButton
              key={option.id}
              selected={availability.when === option.id}
              onClick={() =>
                onAvailabilityChange({
                  when: availability.when === option.id ? null : option.id,
                })
              }
              disabled={submitting}
            >
              {t(
                option.id === "now"
                  ? "feed.filters.whenNow"
                  : "createJob.when.options.not_sure",
                { defaultValue: option.label },
              )}
            </OfferChipButton>
          ))}
        </div>
      </div>

      {showLocationAndRate && catalogKey === "pickup_delivery" ? (
        <DualLocationPicker
          fromLabel={t("composePost.offerService.pickupFromCity", {
            defaultValue: "Pick up from city",
          })}
          toLabel={t("composePost.offerService.pickupToCity", {
            defaultValue: "Deliver to city",
          })}
          fromPlaceholder={t("composePost.searchCity", {
            defaultValue: "Search for a city",
          })}
          toPlaceholder={t("composePost.searchCity", {
            defaultValue: "Search for a city",
          })}
          fromValue={pickupFrom}
          toValue={pickupTo}
          onFromChange={onPickupFromChange}
          onToChange={onPickupToChange}
          requireSelection={false}
          citiesOnly
          hideSharedMap
        />
      ) : showLocationAndRate ? (
        <LocationPicker
          label={t("composePost.location")}
          labelClassName="text-[13px] font-bold text-foreground"
          inputClassName="h-12 rounded-xl border-input bg-muted/40 text-sm font-medium dark:bg-zinc-800/60"
          placeholder={t("composePost.searchCity", {
            defaultValue: "Search for a city",
          })}
          value={location}
          onChange={onLocationChange}
          requireSelection
          citiesOnly
        />
      ) : null}

      {showLocationAndRate ? (
      <div className="space-y-2">
        <label className="text-[13px] font-bold text-foreground">
          {t("composePost.rateOptional")}
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
            ₪
          </span>
          <input
            type="number"
            placeholder={offerRatePlaceholder(catalogKey)}
            value={rate}
            onChange={(e) => onRateChange(e.target.value)}
            className={cn(
              "h-12 w-full rounded-xl border border-input bg-muted/40 pl-8 pr-4 text-sm font-medium text-foreground outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 dark:bg-zinc-800/60",
              noFieldSpinnerClass,
            )}
            disabled={submitting}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "per_hour" as const, label: t("feed.budget.perHour") },
              { id: "per_treatment" as const, label: t("feed.budget.perTreatment", { defaultValue: "per treatment" }) },
              { id: "fixed" as const, label: t("feed.budget.fixedPrice") },
            ] as const
          ).map((option) => (
            <OfferChipButton
              key={option.id}
              selected={rateType === option.id}
              onClick={() => onRateTypeChange(option.id)}
              disabled={submitting}
            >
              {option.label}
            </OfferChipButton>
          ))}
        </div>
      </div>
      ) : null}
    </div>
  );
}

export const OfferComposeFields = memo(OfferComposeFieldsInner);
