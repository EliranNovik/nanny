import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, Link2, Mail, Share2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WhatsAppIcon, TelegramIcon } from "@/components/BrandIcons";
import { copyTextToClipboard, shareViaNativeSheet } from "@/lib/profilePostShare";
import { cn } from "@/lib/utils";

export type ShareLinkPreview = {
  imageUrl?: string | null;
  eyebrow?: string | null;
  title?: string | null;
  subtitle?: string | null;
};

export type ShareLinkModalData = {
  url: string;
  title: string;
  text: string;
  autoCopied: boolean;
  preview?: ShareLinkPreview | null;
};

type ShareLinkModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  title: string;
  text: string;
  autoCopied?: boolean;
  preview?: ShareLinkPreview | null;
  /** Fires on an explicit copy or outbound share, not on auto-copy when the dialog opens. */
  onShared?: () => void;
};

export function ShareLinkModal({
  open,
  onOpenChange,
  url,
  title,
  text,
  autoCopied = false,
  preview = null,
  onShared,
}: ShareLinkModalProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(autoCopied);
  const [imageFailed, setImageFailed] = useState(false);

  const previewTitle = (preview?.title || title).trim();
  const previewSubtitle = (preview?.subtitle || "").trim();
  const showSubtitle =
    Boolean(previewSubtitle) &&
    previewSubtitle.toLocaleLowerCase() !== previewTitle.toLocaleLowerCase();
  const previewImage = preview?.imageUrl?.trim() || null;
  const previewEyebrow = preview?.eyebrow?.trim() || null;
  const previewLetter = (previewTitle || "T").slice(0, 1).toUpperCase();

  useEffect(() => {
    setCopied(autoCopied);
    setImageFailed(false);
  }, [autoCopied, open, url, previewImage]);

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
      onShared?.();
    }
  }

  async function handleNativeShare() {
    if (!canNativeShare) return;
    const native = await shareViaNativeSheet({ title, text, url });
    if (native === "shared") {
      onShared?.();
      onOpenChange(false);
    }
  }

  const socialTargets = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(text)}`,
      iconWrap: "bg-[#25D366]/15 text-[#128C7E] dark:text-[#4ADE80]",
      icon: <WhatsAppIcon className="h-5 w-5" />,
    },
    {
      key: "telegram",
      label: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareBodyWithoutUrl || title)}`,
      iconWrap: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
      icon: <TelegramIcon className="h-5 w-5" />,
    },
    {
      key: "facebook",
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      iconWrap: "bg-blue-600/15 text-blue-700 dark:text-blue-300",
      icon: (
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[11px] font-black text-white">
          f
        </span>
      ),
    },
    {
      key: "x",
      label: "X",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareBodyWithoutUrl || title)}&url=${encodeURIComponent(url)}`,
      iconWrap: "bg-zinc-900/10 text-zinc-900 dark:bg-white/10 dark:text-zinc-100",
      icon: <span className="text-[13px] font-black leading-none">𝕏</span>,
    },
    {
      key: "email",
      label: t("common.email", { defaultValue: "Email" }),
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`,
      iconWrap: "bg-zinc-500/10 text-zinc-700 dark:bg-white/10 dark:text-zinc-200",
      icon: <Mail className="h-5 w-5" />,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onClick={(e) => e.stopPropagation()}
        overlayClassName="bg-black/55 backdrop-blur-[8px]"
        className="max-w-[24.5rem] overflow-hidden rounded-[1.75rem] border border-zinc-200/80 bg-white p-0 shadow-[0_24px_80px_-24px_rgba(15,23,42,0.45)] dark:border-white/15 dark:bg-zinc-800"
      >
        <div className="relative overflow-hidden px-5 pb-5 pt-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 end-0 h-40 w-40 rounded-full bg-gradient-to-br from-orange-400/25 via-rose-400/10 to-transparent blur-2xl"
          />
          <DialogHeader className="relative space-y-0 text-start">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/25">
                <Link2 className="h-5 w-5" />
              </span>
              <div className="min-w-0 pt-0.5">
                <DialogTitle className="text-[17px] font-semibold tracking-tight text-zinc-950 dark:text-white">
                  {t("share.title", { defaultValue: "Share" })}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                  {t("share.anyoneWithLink", {
                    defaultValue: "Anyone with the link can view this post.",
                  })}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="relative mt-4 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-zinc-200/90 bg-zinc-50/90 p-2 pe-3 dark:border-white/10 dark:bg-white/[0.06]">
              <div className="h-[4.25rem] w-[4.25rem] shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800">
                {previewImage && !imageFailed ? (
                  <img
                    src={previewImage}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setImageFailed(true)}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-orange-500 to-rose-500 text-lg font-bold text-white">
                    {previewLetter}
                  </div>
                )}
              </div>
              <div className="min-w-0 py-0.5">
                {previewEyebrow ? (
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
                    {previewEyebrow}
                  </p>
                ) : null}
                <p className="line-clamp-2 text-[13px] font-semibold leading-snug tracking-tight text-zinc-950 dark:text-zinc-50">
                  {previewTitle || t("share.postFallback", { defaultValue: "Post on tebnu" })}
                </p>
                {showSubtitle ? (
                  <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {previewSubtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                {t("share.linkLabel", { defaultValue: "Link" })}
              </p>
              <div className="flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-sm dark:border-white/15 dark:bg-zinc-900/75">
                <input
                  type="text"
                  readOnly
                  value={url}
                  onClick={(e) => e.currentTarget.select()}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label={t("share.linkInput", { defaultValue: "Share URL" })}
                  className="min-w-0 flex-1 bg-transparent px-2.5 text-[12px] font-medium text-zinc-600 outline-none select-all dark:text-zinc-300"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition active:scale-[0.98]",
                    copied
                      ? "bg-emerald-600 text-white"
                      : "bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100",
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
            </div>

            <div className="space-y-2.5">
              <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                {t("share.shareVia", { defaultValue: "Share via" })}
              </p>
              <div className="grid grid-cols-3 gap-x-3 gap-y-3.5">
                {socialTargets.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target={item.key === "email" ? undefined : "_blank"}
                    rel={item.key === "email" ? undefined : "noopener noreferrer"}
                    onClick={() => onShared?.()}
                    className="flex flex-col items-center gap-2 rounded-2xl py-1 text-zinc-700 transition hover:opacity-80 active:scale-[0.96] dark:text-zinc-200"
                  >
                    <span
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-full",
                        item.iconWrap,
                      )}
                    >
                      {item.icon}
                    </span>
                    <span className="text-center text-[12px] font-medium leading-none">
                      {item.label}
                    </span>
                  </a>
                ))}
                {canNativeShare ? (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="flex flex-col items-center gap-2 rounded-2xl py-1 text-zinc-700 transition hover:opacity-80 active:scale-[0.96] dark:text-zinc-200"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">
                      <Share2 className="h-5 w-5" />
                    </span>
                    <span className="text-center text-[12px] font-medium leading-none">
                      {t("share.moreOptions", { defaultValue: "More" })}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
