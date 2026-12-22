import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export const CREATE_GUIDE_ATTR = "create-button";

export const createActionButtonClassName = cn(
  "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5",
  "text-[13px] font-semibold tracking-tight text-white",
  "bg-gradient-to-b from-[#FB923C] to-[#EA580C] ring-1 ring-inset ring-white/20",
  "shadow-[0_2px_10px_-2px_rgba(234,88,12,0.55)]",
  "transition-all hover:brightness-105 hover:shadow-[0_4px_14px_-2px_rgba(234,88,12,0.65)] active:scale-[0.98]",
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
        hero && "h-11 px-5 text-base shadow-lg shadow-orange-500/35",
        decorative && "pointer-events-none cursor-default hover:brightness-100 hover:shadow-md active:scale-100",
        className,
      )}
    >
      <Plus className={hero ? "h-5 w-5 shrink-0" : "h-4 w-4 shrink-0"} strokeWidth={2.6} aria-hidden />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}
