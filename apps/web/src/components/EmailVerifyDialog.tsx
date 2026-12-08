import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { resendSignupConfirmation } from "@/lib/emailVerified";

export function EmailVerifyDialog({
  open,
  email,
  onOpenChange,
}: {
  open: boolean;
  email?: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function resend() {
    if (!email?.trim()) return;
    setBusy(true);
    setError("");
    const { error: resendError } = await resendSignupConfirmation(email);
    setBusy(false);
    if (resendError) {
      setError(resendError.message);
      return;
    }
    setSent(true);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl border-0 p-6 shadow-2xl">
        <DialogTitle className="text-2xl font-black tracking-tight">
          {t("onboarding.verifyEmail.title", { defaultValue: "Confirm your email" })}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
          {t("onboarding.verifyEmail.body", {
            defaultValue:
              "Please confirm your email before posting. Open the link we sent, then try again.",
          })}
        </DialogDescription>
        {email ? (
          <p className="mt-3 text-sm font-semibold text-foreground">{email}</p>
        ) : null}
        {error ? (
          <p className="mt-3 text-sm font-medium text-destructive">{error}</p>
        ) : null}
        {sent ? (
          <p className="mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {t("onboarding.verifyEmail.sent", { defaultValue: "Email sent. Check your inbox." })}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-2">
          <Button
            type="button"
            className="h-11 rounded-full font-bold"
            disabled={busy || !email}
            onClick={() => void resend()}
          >
            {busy
              ? t("common.loading")
              : t("onboarding.verifyEmail.resend", { defaultValue: "Resend email" })}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-full font-semibold"
            onClick={() => onOpenChange(false)}
          >
            {t("onboarding.verify.reminder.notNow")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
