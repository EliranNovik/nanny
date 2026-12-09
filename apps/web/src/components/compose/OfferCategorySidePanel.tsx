import { Check, ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { cn } from "@/lib/utils";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";

export const OFFER_CATEGORY_CUSTOM_VALUE = "__custom__";

const MAIN_CATEGORY_IDS = SERVICE_CATEGORIES.filter((c) => c.id !== "other_help").map(
  (c) => c.id,
);

export type OfferCategoryPick = {
  offerServiceCategory: string;
  customCategory: string;
};

function tileSelected(
  id: string,
  kind: "main" | "sub" | "custom",
  selectedMain: string,
  selectedCustom: string,
): boolean {
  if (kind === "main") {
    return selectedMain === id && selectedMain !== "other_help";
  }
  if (kind === "custom") {
    return selectedMain === "other_help" && selectedCustom === OFFER_CATEGORY_CUSTOM_VALUE;
  }
  return selectedMain === "other_help" && selectedCustom === id;
}

function CategoryBadgeTile({
  id,
  label,
  selected,
  onSelect,
}: {
  id: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="group flex flex-col items-center gap-2 bg-transparent p-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/65 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span
        className={cn(
          "relative h-[4.5rem] w-[4.5rem] shrink-0 rounded-full transition-all duration-200 sm:h-20 sm:w-20",
          selected
            ? "scale-[1.04] ring-2 ring-emerald-500 ring-offset-2 ring-offset-background"
            : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
        )}
      >
        <span className="relative isolate block h-full w-full overflow-hidden rounded-full bg-transparent">
          <img
            src={categoryIllustrationSrc(id)}
            alt=""
            className="absolute inset-0 h-full w-full origin-center scale-[1.22] object-cover object-center"
            draggable={false}
          />
        </span>
        {selected ? (
          <span className="absolute -end-0.5 -top-0.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "max-w-[6.5rem] text-[12px] font-semibold leading-tight sm:max-w-[7.5rem] sm:text-[13px]",
          selected
            ? "font-bold text-emerald-700 dark:text-emerald-400"
            : "text-zinc-700 dark:text-zinc-300",
        )}
      >
        {label}
      </span>
    </button>
  );
}

export function OfferCategorySidePanel({
  open,
  onClose,
  selectedMain,
  selectedCustom,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  selectedMain: string;
  selectedCustom: string;
  onSelect: (pick: OfferCategoryPick) => void;
}) {
  const { t } = useTranslation();
  if (!open) return null;

  function pickMain(id: string) {
    onSelect({ offerServiceCategory: id, customCategory: "" });
    onClose();
  }

  function pickSub(id: string) {
    onSelect({ offerServiceCategory: "other_help", customCategory: id });
    onClose();
  }

  return (
    <div className="absolute inset-0 z-40">
      <button
        type="button"
        aria-label={t("composePost.close")}
        className="absolute inset-0 bg-zinc-950/35 backdrop-blur-[2px] animate-in fade-in duration-200 dark:bg-black/50"
        onClick={onClose}
      />
      <aside
        className={cn(
          "absolute inset-0 flex w-full flex-col overflow-hidden",
          "bg-background",
          "animate-in fade-in duration-200",
          "dark:bg-[#141416]",
        )}
        role="dialog"
        aria-labelledby="offer-category-panel-title"
      >
        <div className="relative shrink-0 overflow-hidden border-b border-zinc-200/70 px-3 pb-3.5 pt-3 dark:border-zinc-800">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_100%_-20%,rgba(16,185,129,0.18),transparent_55%),radial-gradient(90%_70%_at_0%_120%,rgba(251,146,60,0.12),transparent_50%)]"
          />
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted/70 active:scale-95"
              aria-label={t("composePost.close")}
            >
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={2.25} />
            </button>
            <div className="min-w-0 flex-1 pe-2">
              <p
                id="offer-category-panel-title"
                className="text-[16px] font-bold tracking-tight text-foreground"
              >
                {t("composePost.offerService.panelTitle")}
              </p>
              <p className="text-[12px] font-medium text-muted-foreground">
                {t("composePost.offerService.categoryLabel")}
              </p>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4">
          <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {t("composePost.offerService.popular")}
          </p>
          <div className="grid grid-cols-3 gap-x-2 gap-y-5">
            {MAIN_CATEGORY_IDS.map((id) => {
              const cat = SERVICE_CATEGORIES.find((c) => c.id === id);
              return (
                <CategoryBadgeTile
                  key={id}
                  id={id}
                  label={t(`feed.categories.${id}`, { defaultValue: cat?.label ?? id })}
                  selected={tileSelected(id, "main", selectedMain, selectedCustom)}
                  onSelect={() => pickMain(id)}
                />
              );
            })}
          </div>

          <p className="mb-2 mt-5 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {t("composePost.offerService.moreHelp")}
          </p>
          <div className="grid grid-cols-3 gap-x-2 gap-y-5">
            {OTHER_HELP_SUBCATEGORIES.map((sub) => (
              <CategoryBadgeTile
                key={sub.id}
                id={sub.id}
                label={t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label })}
                selected={tileSelected(sub.id, "sub", selectedMain, selectedCustom)}
                onSelect={() => pickSub(sub.id)}
              />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export function offerCategoryDisplay(
  offerServiceCategory: string,
  customCategory: string,
  customCategoryText: string,
  t: TFunction,
): { id: string | null; label: string | null } {
  if (!offerServiceCategory) return { id: null, label: null };
  if (offerServiceCategory === "other_help") {
    if (customCategory === OFFER_CATEGORY_CUSTOM_VALUE) {
      const typed = customCategoryText.trim();
      return {
        id: "other_help",
        label: typed || t("otherHelpSubcategories.customOption"),
      };
    }
    if (customCategory) {
      return {
        id: customCategory,
        label: t(`otherHelpSubcategories.${customCategory}`),
      };
    }
    return { id: "other_help", label: t("feed.categories.other_help") };
  }
  return {
    id: offerServiceCategory,
    label: t(`feed.categories.${offerServiceCategory}`),
  };
}
