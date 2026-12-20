import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ChangePasswordDialog({
  open,
  onOpenChange,
  fromMagicLink = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fromMagicLink?: boolean;
}) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleClose = (next: boolean) => {
    if (!next) {
      setPassword("");
      setConfirmPassword("");
      setError("");
      setShowPassword(false);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError(
        t("account.passwordTooShort", {
          defaultValue: "Password must be at least 6 characters.",
        }),
      );
      return;
    }
    if (password !== confirmPassword) {
      setError(
        t("account.passwordMismatch", {
          defaultValue: "Passwords do not match.",
        }),
      );
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      addToast({
        title: t("account.passwordUpdatedTitle", { defaultValue: "Password updated" }),
        description: t("account.passwordUpdatedBody", {
          defaultValue: "Your new password has been saved.",
        }),
        variant: "success",
      });
      handleClose(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md rounded-2xl border border-zinc-200 bg-white p-6 dark:border-white/10 dark:bg-zinc-900">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <DialogTitle className="text-xl font-bold text-zinc-950 dark:text-white">
            {fromMagicLink
              ? t("account.setNewPasswordPromptTitle", {
                  defaultValue: "Change your password?",
                })
              : t("account.changePasswordTitle", {
                  defaultValue: "Change password",
                })}
          </DialogTitle>
          <DialogDescription className="text-sm text-zinc-600 dark:text-zinc-400">
            {fromMagicLink
              ? t("account.setNewPasswordPromptBody", {
                  defaultValue:
                    "You signed in via your email link. Would you like to set a new password for this account?",
                })
              : t("account.changePasswordBody", {
                  defaultValue: "Enter a new password for your Tebnu account.",
                })}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-400">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="new-account-password" className="text-sm font-semibold">
              {t("account.newPassword", { defaultValue: "New password" })}
            </Label>
            <div className="relative">
              <Input
                id="new-account-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                required
                disabled={saving}
                className="h-11 rounded-xl pe-11 dark:border-white/15 dark:bg-zinc-800/80"
              />
              <button
                type="button"
                aria-label={showPassword ? t("onboarding.hidePassword") : t("onboarding.showPassword")}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-account-password" className="text-sm font-semibold">
              {t("onboarding.confirmPassword", { defaultValue: "Confirm password" })}
            </Label>
            <Input
              id="confirm-account-password"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
              disabled={saving}
              className="h-11 rounded-xl dark:border-white/15 dark:bg-zinc-800/80"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => handleClose(false)}
              className="rounded-full"
            >
              {fromMagicLink
                ? t("common.skipForNow", { defaultValue: "Skip for now" })
                : t("common.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-full bg-orange-600 px-5 font-semibold text-white hover:bg-orange-700"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t("account.savePassword", { defaultValue: "Update password" })}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
