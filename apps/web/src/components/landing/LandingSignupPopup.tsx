import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import OnboardingPage from "@/pages/OnboardingPage";

const DISMISS_KEY = "tebnu.landingSignupPopup.dismissed";
const DELAY_MS = 5 * 60_000;

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function markDismissed() {
  try {
    sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* ignore private-mode storage errors */
  }
}

function isActivelyFillingForm(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.value.trim().length > 0;
  }
  return false;
}

function popupDelayMs(): number {
  try {
    if (new URLSearchParams(window.location.search).get("signupPopup") === "now") {
      return 400;
    }
  } catch {
    /* ignore */
  }
  return DELAY_MS;
}

export function LandingSignupPopup() {
  const { user, profile, loading } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loading || user || profile || wasDismissed()) return;

    let cancelled = false;
    let retryTimer = 0;
    const tryOpen = () => {
      if (cancelled) return;
      if (wasDismissed() || document.visibilityState === "hidden") {
        retryTimer = window.setTimeout(tryOpen, 4000);
        return;
      }
      if (isActivelyFillingForm()) {
        retryTimer = window.setTimeout(tryOpen, 8000);
        return;
      }
      setOpen(true);
    };

    const timer = window.setTimeout(tryOpen, popupDelayMs());
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
    };
  }, [loading, user, profile]);

  if (user || profile) return null;

  return (
    <LandingSignupDialog
      open={open}
      idPrefix="landing-popup-"
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) markDismissed();
      }}
    />
  );
}

/** Same register dialog as the landing page, opened on demand. */
export function LandingSignupDialog({
  open,
  onOpenChange,
  idPrefix = "signup-dialog-",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  idPrefix?: string;
}) {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  if (user || profile) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="z-[240] bg-zinc-950/60 backdrop-blur-[3px]"
        className="z-[240] flex max-h-[min(92dvh,50rem)] w-[min(26.5rem,calc(100vw-1.25rem))] max-w-none flex-col gap-0 overflow-y-auto overflow-x-hidden rounded-[1.85rem] border-0 bg-white p-0 shadow-[0_32px_80px_-24px_rgba(24,24,27,0.55)] dark:border dark:border-white/10 dark:bg-zinc-900"
      >
        <div className="relative shrink-0 bg-[#efe8dc] dark:bg-zinc-800">
          <img
            src="/images/landing-signup-popup-hero.jpg"
            alt=""
            width={1280}
            height={720}
            className="block h-auto w-full object-cover object-center"
          />
          <DialogClose
            className="absolute end-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-zinc-800 shadow-sm transition hover:bg-white dark:bg-zinc-900/90 dark:text-zinc-100 dark:hover:bg-zinc-900"
            aria-label={t("landing.signupPopup.close")}
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </DialogClose>
        </div>

        <div className="px-5 pb-1 pt-4">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-orange-500">
            tebnu
          </p>
          <DialogTitle className="mt-1 text-[1.7rem] font-black leading-[0.95] tracking-[-0.04em] text-zinc-950 dark:text-white">
            {t("landing.signupPopup.title")}
          </DialogTitle>
          <DialogDescription className="mt-1.5 max-w-sm text-sm font-medium leading-snug text-zinc-600 dark:text-zinc-300">
            {t("landing.signupPopup.subtitle")}
          </DialogDescription>
        </div>

        <div className="px-5 pb-5 pt-3">
          <OnboardingPage
            embedded
            hideAppPreview
            flush
            idPrefix={idPrefix}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
