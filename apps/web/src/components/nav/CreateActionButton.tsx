import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export const CREATE_GUIDE_ATTR = "create-button";

export const createActionButtonClassName = cn(
  "inline-flex items-center gap-2 rounded-full py-1 pl-3.5 pr-1",
  "text-sm font-bold text-white",
  "bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500",
  "shadow-md shadow-orange-500/25",
  "transition-all hover:brightness-105 hover:shadow-lg hover:shadow-orange-500/35 active:scale-[0.98]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/70",
);

export function CreateActionButton({
  label,
  onClick,
  expanded,
  className,
  size = "header",
  decorative = false,
}: {
  label: string;
  onClick?: () => void;
  expanded?: boolean;
  className?: string;
  size?: "header" | "hero";
  decorative?: boolean;
}) {
  const hero = size === "hero";
  return (
    <button
      type="button"
      onClick={onClick}
      tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative || undefined}
      aria-expanded={expanded}
      aria-haspopup={onClick && !decorative ? "menu" : undefined}
      aria-label={label}
      className={cn(
        createActionButtonClassName,
        hero && "py-1.5 pl-5 pr-1.5 text-base shadow-lg shadow-orange-500/35",
        decorative && "pointer-events-none cursor-default hover:brightness-100 hover:shadow-md active:scale-100",
        className,
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "flex items-center justify-center rounded-full bg-white text-orange-600 shadow-sm",
          hero ? "h-10 w-10" : "h-8 w-8",
        )}
      >
        <Plus className={hero ? "h-5 w-5" : "h-4 w-4"} strokeWidth={2.8} aria-hidden />
      </span>
    </button>
  );
}
