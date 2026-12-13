import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import { OTHER_HELP_SUBCATEGORIES, SERVICE_CATEGORIES } from "@/lib/serviceCategories";

const MAIN_CATEGORIES = SERVICE_CATEGORIES.filter((category) => category.id !== "other_help");

/** Category menu for the landing search field. Guests go straight to the category page. */
export function LandingCategorySearchButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const openCategory = (categoryId: string, sub?: string | null) => {
    setOpen(false);
    navigate(discoverCategoryBrowsePath(categoryId, "hire", sub));
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={t("categoryBrowse.category")}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-zinc-700 shadow-sm ring-1 ring-black/5 transition hover:bg-zinc-50 active:scale-[0.97]",
          "dark:bg-zinc-900 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-zinc-800",
          open && "ring-2 ring-orange-500/40",
        )}
      >
        <ChevronDown className={cn("h-5 w-5 transition-transform", open && "rotate-180")} strokeWidth={2.2} aria-hidden />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={t("categoryBrowse.category")}
          className="absolute end-0 top-[calc(100%+0.45rem)] z-[130] max-h-[min(70vh,28rem)] w-[18rem] overflow-y-auto rounded-2xl border border-zinc-200/80 bg-white p-1.5 shadow-lg [scrollbar-width:thin] dark:border-white/10 dark:bg-zinc-900"
        >
          {MAIN_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="option"
              onClick={() => openCategory(category.id)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <img
                src={categoryIllustrationSrc(category.id)}
                alt=""
                className="h-9 w-9 shrink-0 rounded-full object-cover"
              />
              <span className="min-w-0 truncate">{t(`feed.categories.${category.id}`)}</span>
            </button>
          ))}
          {OTHER_HELP_SUBCATEGORIES.map((sub) => (
            <button
              key={sub.id}
              type="button"
              role="option"
              onClick={() => openCategory("other_help", sub.id)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <img
                src={categoryIllustrationSrc(sub.id)}
                alt=""
                className="h-9 w-9 shrink-0 rounded-full object-cover"
              />
              <span className="min-w-0 truncate">
                {t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label })}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
