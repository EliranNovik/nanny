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
  disabled?: boolean;
  className?: string;
};

/**
 * Picks a photo and fills the help-request description from it.
 * Shows a short, plain error if the limit is hit or the AI is unavailable.
 */
export function DescribeHelpFromPhotoButton({
  category,
  onDescription,
  disabled,
  className,
}: Props) {
  const { i18n } = useTranslation();
  const { addToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onPick = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const result = await describeHelpFromPhoto({
        category: category || "",
        file,
        language: i18n.language,
      });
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
        description: message,
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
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
          "inline-flex w-full items-center gap-3 rounded-2xl border border-orange-200/80 bg-orange-50/80 px-4 py-3 text-start transition-colors hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-orange-500/25 dark:bg-orange-500/10 dark:hover:bg-orange-500/15",
          className,
        )}
      >
        {busy ? (
          <Loader2 className="h-8 w-8 shrink-0 animate-spin text-orange-600" />
        ) : (
          <span className="relative shrink-0">
            <AiIcon className="h-8 w-8" />
            <Camera className="absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full bg-white p-0.5 text-orange-600 dark:bg-zinc-900" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-zinc-900 dark:text-zinc-50">
            {busy ? "Looking at your photo…" : "Describe from a photo"}
          </span>
          <span className="mt-0.5 block text-xs text-zinc-600 dark:text-zinc-400">
            {category
              ? "Snap or pick a photo of what you need help with"
              : "Choose a category first"}
          </span>
        </span>
      </button>
    </>
  );
}
