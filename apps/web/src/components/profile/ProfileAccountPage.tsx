import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound } from "lucide-react";
import { ProfileSubpageLayout } from "@/components/profile/ProfileSubpageLayout";
import { ProfileAccountDangerZone } from "@/components/profile/ProfileAccountDangerZone";
import { ProfileAccountIdentitySection } from "@/components/profile/ProfileAccountIdentitySection";
import { ProfilePushPreferences } from "@/components/profile/ProfilePushPreferences";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function ProfileAccountPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const email = user?.email?.trim() || "—";
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  return (
    <ProfileSubpageLayout
      title={t("profile.myAccount")}
      description={t("profile.myAccountDescription")}
      className="bg-white dark:bg-background"
    >
      <section
        className={cn(
          "mb-6 rounded-2xl border border-border/40 bg-card/30 px-4 py-5 sm:px-6",
          "dark:border-white/10",
        )}
      >
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/90">
          {t("profile.accountEmail")}
        </p>
        <p className="break-all text-[16px] leading-relaxed text-foreground">{email}</p>
      </section>
      <ProfileAccountIdentitySection />
      <ProfilePushPreferences />
      <section
        className={cn(
          "mb-6 flex flex-col gap-3 rounded-2xl border border-border/40 bg-card/30 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6",
          "dark:border-white/10",
        )}
      >
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/90">
            {t("account.passwordSectionLabel", { defaultValue: "Password" })}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("account.passwordSectionHint", {
              defaultValue: "Update or set a password for signing in with your email.",
            })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => setPasswordModalOpen(true)}
          className="w-fit shrink-0 rounded-full font-semibold"
        >
          <KeyRound className="mr-2 h-4 w-4" />
          {t("account.changePasswordTitle", { defaultValue: "Change password" })}
        </Button>
      </section>
      <ProfileAccountDangerZone />
      <ChangePasswordDialog
        open={passwordModalOpen}
        onOpenChange={setPasswordModalOpen}
      />
    </ProfileSubpageLayout>
  );
}
