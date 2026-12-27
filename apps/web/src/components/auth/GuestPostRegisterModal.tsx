import { useTranslation } from "react-i18next";
import { Sparkles, X } from "lucide-react";
import OnboardingPage from "@/pages/OnboardingPage";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  preventDialogDismissForGooglePlacesPac,
  useGooglePlacesPacModalSupport,
} from "@/lib/googlePlacesPacModal";

export function GuestPostRegisterModal({
  open,
  kind,
  onOpenChange,
}: {
  open: boolean;
  kind: "request" | "offer";
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  useGooglePlacesPacModalSupport(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="z-[250] bg-zinc-950/50 backdrop-blur-[3px] dark:bg-black/75"
        className="z-[250] flex max-h-[min(92dvh,52rem)] w-[min(36rem,calc(100vw-1.25rem))] max-w-none flex-col gap-0 overflow-hidden rounded-[1.75rem] border-0 bg-white p-0 shadow-[0_32px_80px_-24px_rgba(24,24,27,0.55)] dark:bg-zinc-900 dark:ring-1 dark:ring-white/10"
        onPointerDownOutside={preventDialogDismissForGooglePlacesPac}
        onInteractOutside={preventDialogDismissForGooglePlacesPac}
      >
        <div className="relative min-h-0 flex-1 overflow-y-auto px-5 pb-0 pt-5 sm:px-7">
          <DialogClose
            className="absolute end-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-800 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            aria-label={t("landing.signupPopup.close", { defaultValue: "Close" })}
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </DialogClose>

          <div className="pe-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {t("guestPostRegister.badge", { defaultValue: "Almost done" })}
            </span>
            <DialogTitle className="mt-2.5 text-[1.35rem] font-black leading-tight tracking-[-0.025em] text-zinc-950 dark:text-white sm:text-[1.5rem]">
              {kind === "offer"
                ? t("guestPostRegister.offerTitle", {
                    defaultValue: "Sign up to post your offer",
                  })
                : t("guestPostRegister.requestTitle", {
                    defaultValue: "Sign up to post your request",
                  })}
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-sm font-medium leading-relaxed text-zinc-600 dark:text-zinc-300">
              {t("guestPostRegister.subtitle", {
                defaultValue:
                  "Complete these quick steps to register — your post is saved and will be ready to publish right away.",
              })}
            </DialogDescription>
          </div>

          <div className="mt-4">
            <OnboardingPage
              embedded
              hideAppPreview
              flush
              idPrefix={kind === "offer" ? "guest-post-offer-" : "guest-post-request-"}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
