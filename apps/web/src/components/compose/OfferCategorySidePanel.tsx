import { Check, ChevronLeft, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { cn } from "@/lib/utils";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
} from "@/lib/serviceCategories";
import {
  categoryBadgeBoxClass,
  categoryIllustrationSrc,
} from "@/lib/discoverCategoryTileIcons";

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
  fallbackIcon,
}: {
  id: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
  fallbackIcon?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "group flex flex-col items-center gap-2 rounded-2xl px-1.5 py-2.5 text-center transition-all",
        "hover:bg-zinc-100/80 active:scale-[0.97] dark:hover:bg-zinc-800/70",
        selected && "bg-emerald-50/80 dark:bg-emerald-950/30",
      )}
    >
      <span
        className={cn(
          "relative flex h-[4.4rem] w-[4.4rem] items-center justify-center rounded-full",
          "shadow-[0_10px_22px_-12px_rgba(15,23,42,0.45)] transition-transform duration-200",
          "group-hover:scale-[1.04] group-active:scale-[0.98]",
          categoryBadgeBoxClass(fallbackIcon ? "other_help" : id, false),
          selected &&
            "ring-[3px] ring-emerald-500 ring-offset-2 ring-offset-background dark:ring-emerald-400",
        )}
      >
        {fallbackIcon ? (
          <Pencil className="h-7 w-7 text-zinc-700 dark:text-zinc-200" strokeWidth={2} />
        ) : (
          <img
            src={categoryIllustrationSrc(id)}
            alt=""
            className="h-[68%] w-[68%] object-contain drop-shadow-sm"
            draggable={false}
          />
        )}
        {selected ? (
          <span className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-background">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "line-clamp-2 min-h-[2.1rem] text-[11.5px] font-semibold leading-tight tracking-tight",
          selected ? "text-emerald-800 dark:text-emerald-200" : "text-foreground",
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

  function pickCustom() {
    onSelect({
      offerServiceCategory: "other_help",
      customCategory: OFFER_CATEGORY_CUSTOM_VALUE,
    });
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
          "absolute inset-y-0 end-0 flex w-full flex-col overflow-hidden",
          "bg-background shadow-[-18px_0_40px_-18px_rgba(15,23,42,0.35)]",
          "animate-in fade-in slide-in-from-right duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "dark:bg-[#141416] dark:shadow-[-18px_0_40px_-12px_rgba(0,0,0,0.65)]",
          "sm:w-[22.5rem] sm:rounded-s-3xl sm:border-s sm:border-zinc-200/80 sm:dark:border-zinc-800",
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
          <div className="grid grid-cols-2 gap-x-1 gap-y-1">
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
          <div className="grid grid-cols-2 gap-x-1 gap-y-1">
            {OTHER_HELP_SUBCATEGORIES.map((sub) => (
              <CategoryBadgeTile
                key={sub.id}
                id={sub.id}
                label={t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label })}
                selected={tileSelected(sub.id, "sub", selectedMain, selectedCustom)}
                onSelect={() => pickSub(sub.id)}
              />
            ))}
            <CategoryBadgeTile
              id="other_help"
              label={t("otherHelpSubcategories.customOption")}
              selected={tileSelected("custom", "custom", selectedMain, selectedCustom)}
              onSelect={pickCustom}
              fallbackIcon
            />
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
