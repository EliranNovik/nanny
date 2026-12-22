import { HeartHandshake, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { DiscoverHomeIntent } from "@/lib/discoverHomeIntent";

type Props = {
  mode: DiscoverHomeIntent;
  onModeChange: (mode: DiscoverHomeIntent) => void;
  /** Kept for callers. Both placements render the header tab switch. */
  variant?: "page" | "header";
  className?: string;
};

export function DiscoverHomeModeSegmentedControl({
  mode,
  onModeChange,
  variant = "page",
  className,
}: Props) {
  const { t } = useTranslation();

  const options = [
    {
      id: "hire" as const,
      label: t("explore.getHelpQuestion").replace(/\?|\s\?/g, "").trim(),
      Icon: HeartHandshake,
    },
    {
      id: "work" as const,
      label: t("explore.helpOthersQuestion").replace(/\?|\s\?/g, "").trim(),
      Icon: UsersRound,
    },
  ];

  if (variant === "header") {
    return (
      <div
        role="tablist"
        aria-label="Mode"
        className={cn("inline-flex max-w-full items-center gap-5", className)}
      >
        {options.map((option) => {
          const active = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(option.id)}
              className={cn(
                "min-w-0 truncate py-1 text-[14px] font-bold tracking-[-0.01em] transition-colors",
                active
                  ? cn(
                      "text-zinc-900 underline decoration-2 underline-offset-[6px] dark:text-white",
                      option.id === "hire"
                        ? "decoration-orange-500"
                        : "decoration-emerald-500",
                    )
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Mode"
      className={cn(
        "inline-flex h-11 max-w-full items-center rounded-full border border-zinc-300/90 bg-white p-1 shadow-md dark:border-white/15 dark:bg-zinc-900",
        className,
      )}
    >
      {options.map((option) => {
        const active = mode === option.id;
        const Icon = option.Icon;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onModeChange(option.id)}
            className={cn(
              "inline-flex h-full min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-bold tracking-[-0.01em] transition-colors sm:px-4 sm:text-[14px]",
              active
                ? option.id === "hire"
                  ? "bg-orange-700 text-white shadow-sm"
                  : "bg-emerald-800 text-white shadow-sm"
                : "text-zinc-500 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-white/10",
            )}
          >
            <Icon className="h-6 w-6 shrink-0" strokeWidth={2.25} aria-hidden />
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
