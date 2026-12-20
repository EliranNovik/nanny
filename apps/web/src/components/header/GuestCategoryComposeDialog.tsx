import { useTranslation } from "react-i18next";
import { BadgeCheck, Heart, MessageCircle, Send, X } from "lucide-react";
import OnboardingPage from "@/pages/OnboardingPage";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { cn } from "@/lib/utils";

export type GuestComposeKind = "offer" | "request";

const PREVIEW_AVATAR: Record<GuestComposeKind, string> = {
  offer: "/images/helper_profile_1.png",
  request: "/images/helper_profile_2.png",
};

export function GuestCategoryComposeDialog({
  open,
  kind,
  imageCategoryId,
  categoryLabel,
  onOpenChange,
}: {
  open: boolean;
  kind: GuestComposeKind;
  categoryId: string;
  imageCategoryId: string;
  categoryLabel: string;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="z-[240] bg-zinc-950/45 backdrop-blur-[3px] dark:bg-black/70"
        className="z-[240] flex max-h-[min(92dvh,52rem)] w-[min(58rem,calc(100vw-1.25rem))] max-w-none flex-col gap-0 overflow-hidden rounded-[1.75rem] border-0 bg-white p-0 shadow-[0_32px_80px_-24px_rgba(24,24,27,0.55)] dark:bg-zinc-900 dark:ring-1 dark:ring-white/10"
      >
        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_19.5rem]">
          <div className="relative min-h-0 overflow-y-auto px-5 pb-5 pt-5">
            <DialogClose
              className="absolute end-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-800 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              aria-label={t("landing.signupPopup.close")}
            >
              <X className="h-4 w-4" strokeWidth={2.4} />
            </DialogClose>
            <DialogTitle className="pe-10 text-[1.45rem] font-black leading-tight tracking-[-0.03em] text-zinc-950 dark:text-white">
              {kind === "offer"
                ? t("discoverHome.headerMenu.guest.offerTitle")
                : t("discoverHome.headerMenu.guest.requestTitle")}
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-sm font-bold text-orange-600 dark:text-orange-400">
              {t("discoverHome.headerMenu.guest.stepsAway")}
            </DialogDescription>
            <div className="mt-4">
              <OnboardingPage
                embedded
                hideAppPreview
                flush
                idPrefix={kind === "offer" ? "guest-offer-" : "guest-request-"}
              />
            </div>
          </div>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-t border-zinc-100 bg-zinc-50 px-3 py-3 dark:border-white/10 dark:bg-zinc-950/50 md:border-s md:border-t-0">
            <PostPreview
              kind={kind}
              categoryLabel={categoryLabel}
              imageCategoryId={imageCategoryId}
            />
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PostPreview({
  kind,
  categoryLabel,
  imageCategoryId,
}: {
  kind: GuestComposeKind;
  categoryLabel: string;
  imageCategoryId: string;
}) {
  const { t } = useTranslation();
  const offer = kind === "offer";
  const title = offer
    ? t("discoverHome.headerMenu.guest.offerSampleTitle", { category: categoryLabel })
    : t("discoverHome.headerMenu.guest.requestSampleTitle", { category: categoryLabel });
  const body = offer
    ? t("discoverHome.headerMenu.guest.offerSampleBody")
    : t("discoverHome.headerMenu.guest.requestSampleBody");
  const price = offer ? "₪90/hr" : "₪120";
  const author = offer ? t("landing.creamHero.mayaName") : t("landing.creamHero.danielName");

  return (
    <article className="overflow-hidden rounded-2xl bg-white text-start shadow-[0_10px_28px_-16px_rgba(15,23,42,0.45)] ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-white/10">
      <div className="relative aspect-[5/4] overflow-hidden">
        <img
          src={categoryIllustrationSrc(imageCategoryId)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute end-2 top-2 flex items-center gap-1">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow-sm dark:bg-zinc-900/90 dark:text-zinc-100">
            <Heart className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow-sm dark:bg-zinc-900/90 dark:text-zinc-100">
            <MessageCircle className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow-sm dark:bg-zinc-900/90 dark:text-zinc-100">
            <Send className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
        </div>
      </div>

      <div className="px-3 pb-3 pt-2.5">
        <div className="flex items-center gap-2">
          <img
            src={PREVIEW_AVATAR[kind]}
            alt=""
            className="h-8 w-8 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[13px] font-bold leading-tight text-zinc-950 dark:text-white">
              <span className="truncate">{author}</span>
              <BadgeCheck className="h-3.5 w-3.5 shrink-0" fill="#0ea5e9" color="#ffffff" aria-hidden />
            </p>
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {t("discoverHome.headerMenu.guest.justNow")}
              <span aria-hidden> · </span>
              {t("discoverHome.headerMenu.guest.sampleCity")}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-lg border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide",
              offer
                ? "border-emerald-500 text-emerald-600 dark:border-emerald-400/70 dark:text-emerald-400"
                : "border-orange-500 text-orange-600 dark:border-orange-400/70 dark:text-orange-400",
            )}
          >
            {offer
              ? t("discoverHome.headerMenu.guest.offerBadge")
              : t("discoverHome.headerMenu.guest.requestBadge")}
          </span>
        </div>

        <h3 className="mt-2.5 text-[14px] font-bold leading-snug text-zinc-950 dark:text-white">{title}</h3>
        <p className="mt-1 text-[13px] leading-snug text-zinc-700 dark:text-zinc-300">{body}</p>

        <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1 border-t border-zinc-100 pt-2 text-[12px] dark:border-white/10">
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
            {t("discoverHome.headerMenu.guest.when")}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
            {offer
              ? t("discoverHome.headerMenu.guest.rate")
              : t("discoverHome.headerMenu.guest.budget")}
          </p>
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">{t("discoverHome.headerMenu.guest.today")}</p>
          <p className={cn("font-extrabold", offer ? "text-emerald-700 dark:text-emerald-400" : "text-orange-600 dark:text-orange-400")}>
            {price}
          </p>
        </div>

        <div className="mt-2.5 flex h-9 items-center justify-center rounded-full bg-orange-600 text-[13px] font-bold text-white">
          {offer
            ? t("discoverHome.headerMenu.guest.message")
            : t("discoverHome.headerMenu.guest.canHelp")}
        </div>
      </div>
    </article>
  );
}
