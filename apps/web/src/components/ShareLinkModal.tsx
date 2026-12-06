import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, Mail, Share2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WhatsAppIcon, TelegramIcon } from "@/components/BrandIcons";
import { copyTextToClipboard } from "@/lib/profilePostShare";
import { cn } from "@/lib/utils";

type ShareLinkModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  title: string;
  text: string;
  autoCopied?: boolean;
};

export function ShareLinkModal({
  open,
  onOpenChange,
  url,
  title,
  text,
  autoCopied = false,
}: ShareLinkModalProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(autoCopied);

  useEffect(() => {
    setCopied(autoCopied);
  }, [autoCopied, open, url]);

  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const shareBodyWithoutUrl = text
    .split("\n")
    .filter((line) => line.trim() !== url.trim())
    .join("\n")
    .trim();

  async function handleCopy() {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopied(true);
    }
  }

  async function handleNativeShare() {
    if (!canNativeShare) return;
    try {
      await navigator.share({ title, text, url });
      onOpenChange(false);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
    }
  }

  const socialTargets = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(text)}`,
      className:
        "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300",
      icon: <WhatsAppIcon className="h-4 w-4 shrink-0" />,
    },
    {
      key: "telegram",
      label: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareBodyWithoutUrl || title)}`,
      className:
        "border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300",
      icon: <TelegramIcon className="h-4 w-4 shrink-0" />,
    },
    {
      key: "facebook",
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      className:
        "border-blue-600/35 bg-blue-600/10 text-blue-700 hover:bg-blue-600/15 dark:text-blue-300",
      icon: (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-black text-white">
          f
        </span>
      ),
    },
    {
      key: "x",
      label: "X",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareBodyWithoutUrl || title)}&url=${encodeURIComponent(url)}`,
      className:
        "border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200/80 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
      icon: <span className="text-xs font-black">𝕏</span>,
    },
    {
      key: "email",
      label: t("common.email", { defaultValue: "Email" }),
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`,
      className:
        "border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200/80 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
      icon: <Mail className="h-4 w-4 shrink-0" />,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onClick={(e) => e.stopPropagation()}
        className="max-w-md rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold text-zinc-950 dark:text-zinc-50">
            {t("share.title", { defaultValue: "Share link" })}
          </DialogTitle>
          <DialogDescription className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
            {title}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-1.5 dark:border-zinc-700 dark:bg-zinc-800/80">
            <input
              type="text"
              readOnly
              value={url}
              onClick={(e) => e.currentTarget.select()}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={t("share.linkInput", { defaultValue: "Share URL" })}
              className="min-w-0 flex-1 bg-transparent px-2 text-xs font-medium text-zinc-800 outline-none select-all dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition active:scale-[0.98]",
                copied
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white",
              )}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>{t("share.copied", { defaultValue: "Copied" })}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{t("share.copy", { defaultValue: "Copy" })}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {socialTargets.map((item) => (
              <a
                key={item.key}
                href={item.href}
                target={item.key === "email" ? undefined : "_blank"}
                rel={item.key === "email" ? undefined : "noopener noreferrer"}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition active:scale-[0.98]",
                  item.className,
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </a>
            ))}
            {canNativeShare ? (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-300 bg-zinc-100 px-3.5 text-xs font-bold text-zinc-900 transition hover:bg-zinc-200/80 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t("share.moreOptions", { defaultValue: "More" })}</span>
              </button>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
