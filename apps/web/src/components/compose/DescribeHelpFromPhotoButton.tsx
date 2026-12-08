import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AiIcon } from "@/components/ai/AiIcon";
import { useToast } from "@/components/ui/toast";
import {
  describeHelpFromPhoto,
  HelpPhotoDescribeError,
} from "@/lib/helpPhotoDescribe";
import { cn } from "@/lib/utils";

type Props = {
  category: string | null | undefined;
  onDescription: (description: string) => void;
  /** Called with the picked file so it can be attached as a photo, not only described. */
  onPhotoFile?: (file: File) => void;
  /** When true, ask before replacing typed text with the AI description. */
  hasExistingText?: boolean;
  disabled?: boolean;
  className?: string;
  variant?: "card" | "inline";
};

/**
 * Picks a photo, attaches it, and optionally fills the help-request description.
 * Never silently overwrites text the user already wrote.
 */
export function DescribeHelpFromPhotoButton({
  category,
  onDescription,
  onPhotoFile,
  hasExistingText = false,
  disabled,
  className,
  variant = "card",
}: Props) {
  const { i18n } = useTranslation();
  const { addToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onPick = async (file: File | undefined) => {
    if (!file || busy) return;
    onPhotoFile?.(file);
    setBusy(true);
    try {
      const result = await describeHelpFromPhoto({
        category: category || "",
        file,
        language: i18n.language,
      });
      const replace =
        !hasExistingText ||
        window.confirm(
          "Replace your description with one written from this photo?",
        );
      if (replace) {
        onDescription(result.description);
        addToast({
          title: "Description ready",
          description:
            result.remaining == null
              ? "You can edit it before posting."
              : result.remaining === 0
                ? "That was your last free photo description."
                : `${result.remaining} free photo description${result.remaining === 1 ? "" : "s"} left.`,
          variant: "success",
        });
      } else {
        addToast({
          title: "Photo added",
          description: "Kept your description. You can still edit it.",
          variant: "info",
        });
      }
    } catch (err) {
      const message =
        err instanceof HelpPhotoDescribeError
          ? err.message
          : "We couldn't describe that photo. Try another photo or write it yourself.";
      addToast({
        title:
          err instanceof HelpPhotoDescribeError && err.code === "limit"
            ? "Limit reached"
            : "Couldn't describe photo",
        description: hasExistingText
          ? `${message} Your photo was still added.`
          : message,
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const label = busy ? "Looking at your photo…" : "Write from a photo";
  const hint = category
    ? "Uses AI — your photo is also attached"
    : "Choose a category first";

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void onPick(file);
        }}
      />
      <button
        type="button"
        disabled={disabled || busy || !category}
        onClick={() => inputRef.current?.click()}
        className={cn(
          variant === "inline"
            ? "inline-flex items-center gap-2 rounded-full px-1 py-1 text-sm font-semibold text-orange-700 transition-colors hover:text-orange-800 disabled:cursor-not-allowed disabled:opacity-50 dark:text-orange-300 dark:hover:text-orange-200"
            : "inline-flex w-full items-center gap-3 rounded-2xl border border-orange-200/80 bg-orange-50/80 px-4 py-3 text-start transition-colors hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-orange-500/25 dark:bg-orange-500/10 dark:hover:bg-orange-500/15",
          className,
        )}
      >
        {busy ? (
          <Loader2
            className={cn(
              "shrink-0 animate-spin text-orange-600",
              variant === "inline" ? "h-4 w-4" : "h-8 w-8",
            )}
          />
        ) : variant === "inline" ? (
          <span className="relative shrink-0">
            <AiIcon className="h-5 w-5" />
            <Camera className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-white p-px text-orange-600 dark:bg-zinc-900" />
          </span>
        ) : (
          <span className="relative shrink-0">
            <AiIcon className="h-8 w-8" />
            <Camera className="absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full bg-white p-0.5 text-orange-600 dark:bg-zinc-900" />
          </span>
        )}
        {variant === "inline" ? (
          <span>{label}</span>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-zinc-900 dark:text-zinc-50">
              {label}
            </span>
            <span className="mt-0.5 block text-xs text-zinc-600 dark:text-zinc-400">
              {hint}
            </span>
          </span>
        )}
      </button>
    </>
  );
}
