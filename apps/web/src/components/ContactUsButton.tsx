import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, Mail, MessageCircle } from "lucide-react";
import { WhatsAppIcon } from "@/components/BrandIcons";
import { cn } from "@/lib/utils";

interface ContactUsButtonProps {
  phoneNumber?: string;
  className?: string;
  message?: string;
  /** `dock` sits inside the scrolled desktop CTA bar. `badge` sits inline as a Need help pill. */
  variant?: "floating" | "dock" | "badge";
}

const TEBNU_WHATSAPP_CHAT = "https://chat.whatsapp.com/HcXggYu7iD47kldkMbfzYb";

export function ContactUsButton({
  className,
  variant = "floating",
}: ContactUsButtonProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isDock = variant === "dock";
  const isBadge = variant === "badge";

  return (
    <div
      ref={rootRef}
      className={cn(
        isDock
          ? "relative z-10"
          : isBadge
            ? "relative z-20 w-fit"
            : "fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-[100] flex items-center md:bottom-8 md:right-6",
        className,
      )}
    >
      <div
        className={cn(
          "absolute rounded-2xl border border-zinc-200/80 bg-white/95 p-2 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.28)] backdrop-blur-xl transition-all duration-200 dark:border-white/10 dark:bg-zinc-900/95",
          isBadge
            ? "right-full top-0 mr-2.5 w-60 origin-top-right"
            : "bottom-full right-0 mb-3 w-52 origin-bottom-right",
          open
            ? "pointer-events-auto translate-x-0 translate-y-0 opacity-100"
            : isBadge
              ? "pointer-events-none translate-x-2 opacity-0"
              : "pointer-events-none translate-y-2 opacity-0",
        )}
      >
        {isBadge ? (
          <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
            {t("landing.contactUs")}
          </p>
        ) : null}
        <a
          href={TEBNU_WHATSAPP_CHAT}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpen(false)}
          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-zinc-800 transition-colors hover:bg-emerald-50/80 dark:text-zinc-100 dark:hover:bg-emerald-500/10"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15">
            <WhatsAppIcon size={18} className="text-[#25D366]" />
          </span>
          {t("landing.contactWhatsApp")}
        </a>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            navigate({ pathname: "/contact", hash: "contact-form" });
          }}
          className="mt-0.5 flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-zinc-800 transition-colors hover:bg-orange-50/80 dark:text-zinc-100 dark:hover:bg-orange-500/10"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15">
            <Mail className="h-4 w-4 text-orange-500" strokeWidth={2.25} />
          </span>
          {t("landing.contactForm")}
        </button>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex items-center justify-center transition-all active:scale-95",
          isBadge
            ? "gap-2 whitespace-nowrap rounded-full bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-800 ring-1 ring-zinc-950/[0.06] hover:bg-white hover:shadow-sm dark:bg-zinc-900 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-zinc-800"
            : isDock
              ? cn(
                  "relative h-12 w-12 rounded-full bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 text-white shadow-[0_8px_20px_rgba(234,88,12,0.35)] ring-2 ring-white/80 hover:scale-105 hover:shadow-[0_10px_24px_rgba(234,88,12,0.5)] dark:ring-white/15",
                  open && "scale-105 ring-orange-200",
                )
              : "h-12 w-12 rounded-full bg-orange-600 text-white shadow-[0_10px_28px_rgba(234,88,12,0.4)] hover:scale-110 hover:bg-orange-700 hover:shadow-[0_10px_28px_rgba(234,88,12,0.55)]",
        )}
        aria-label={t("landing.contactUs")}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {isBadge ? (
          <>
            <span className="inline-flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-orange-500" strokeWidth={2.25} aria-hidden />
              <span>{t("findHelpersPage.needHelpContact", "Need help? Contact us")}</span>
            </span>
            <ChevronDown
              className={cn("h-4 w-4 text-zinc-400 transition-transform", open && "rotate-180")}
              aria-hidden
            />
          </>
        ) : (
          <>
            {isDock ? (
              <span
                className="pointer-events-none absolute inset-0 rounded-full bg-white/15"
                aria-hidden
              />
            ) : null}
            <MessageCircle className="relative h-6 w-6" strokeWidth={2.25} aria-hidden />
          </>
        )}
      </button>
    </div>
  );
}
