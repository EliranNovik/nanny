import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";

export const MAGIC_LINK_PASSWORD_PROMPT_KEY = "tebnu:prompt-password-change";

export function MagicLinkPasswordPrompt() {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    try {
      if (sessionStorage.getItem(MAGIC_LINK_PASSWORD_PROMPT_KEY) === "1") {
        setOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [user, loading]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      try {
        sessionStorage.removeItem(MAGIC_LINK_PASSWORD_PROMPT_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    setOpen(next);
  };

  if (!user) return null;

  return (
    <ChangePasswordDialog
      open={open}
      onOpenChange={handleOpenChange}
      fromMagicLink
    />
  );
}
