import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { cn } from "@/lib/utils";

const APP_SCREENSHOT = "/images/landing-app-home.webp?v=2";

const RAIL_AVATARS = [
  "/images/landing-hero-daniel.jpg?v=2",
  "/images/landing-hero-maya.jpg?v=2",
  "/images/helper_profile_1.png",
  "/images/helper_profile_2.png",
  "/images/helper_profile_4.png",
] as const;

export function LandingStoreBadges({
  className,
  large = false,
  showQr = false,
}: {
  className?: string;
  large?: boolean;
  showQr?: boolean;
}) {
  const { t } = useTranslation();

  const appleBadge = (
    <a
      href="https://apps.apple.com/il/app/tebnu/id6811976369"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center bg-black text-left text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-900 hover:shadow-lg active:scale-[0.98]",
        large
          ? "h-12 gap-2.5 rounded-[0.65rem] px-3.5"
          : "h-9 gap-1.5 rounded-[0.5rem] px-2",
      )}
    >
      <img
        src="/app-store-apple.svg"
        alt=""
        className={cn("shrink-0 object-contain", large ? "h-6 w-6" : "h-5 w-5")}
      />
      <span className="leading-none">
        <span
          className={cn(
            "block font-medium tracking-wide",
            large ? "text-[9px]" : "text-[7px]",
          )}
        >
          {t("landing.creamHero.appStoreOn")}
        </span>
        <span
          className={cn(
            "mt-0.5 block font-semibold tracking-[-0.02em]",
            large ? "text-[15px]" : "text-[12px]",
          )}
        >
          {t("landing.creamHero.appStoreName")}
        </span>
      </span>
    </a>
  );

  const googleBadge = (
    <a
      href="https://play.google.com/store/apps/details?id=com.tebnu.app"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center border border-white bg-black text-left text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-900 hover:shadow-lg active:scale-[0.98]",
        large
          ? "h-12 gap-2.5 rounded-[0.65rem] px-3.5"
          : "h-9 gap-1.5 rounded-[0.5rem] px-2",
      )}
    >
      <img
        src="/google-play-logo.svg"
        alt=""
        className={cn("shrink-0 object-contain", large ? "h-5 w-5" : "h-4 w-4")}
      />
      <span className="leading-none">
        <span
          className={cn(
            "block font-medium uppercase tracking-[0.04em]",
            large ? "text-[9px]" : "text-[7px]",
          )}
        >
          {t("landing.creamHero.playOn")}
        </span>
        <span
          className={cn(
            "mt-0.5 block font-semibold tracking-[-0.02em]",
            large ? "text-[15px]" : "text-[12px]",
          )}
        >
          {t("landing.creamHero.playName")}
        </span>
      </span>
    </a>
  );

  if (showQr) {
    return (
      <div className={cn("flex flex-wrap items-start gap-4 sm:gap-7", className)}>
        <div className="flex flex-col items-center gap-2.5">
          {appleBadge}
          <img
            src="/images/landing-qr-apple.svg?v=3"
            alt={t("landing.creamHero.appStoreName")}
            className="hidden h-24 w-24 rounded-xl bg-white p-1 shadow-sm dark:bg-white md:block"
            loading="lazy"
          />
        </div>
        <div className="flex flex-col items-center gap-2.5">
          {googleBadge}
          <img
            src="/images/landing-qr-google.svg?v=2"
            alt={t("landing.creamHero.playName")}
            className="hidden h-24 w-24 rounded-xl bg-white p-1 shadow-sm dark:bg-white md:block"
            loading="lazy"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-2", className)}>
      {appleBadge}
      {googleBadge}
    </div>
  );
}

/** Phone mock showing the live app home under the embedded create-account form. */
export function LandingSignupAppPreview({
  className,
  badgesBeside = false,
  onRegisterClick,
  onFindHelp,
  onOfferHelp,
  phoneClassName,
  downloadCopy = false,
  wideBanner = false,
}: {
  className?: string;
  badgesBeside?: boolean;
  onRegisterClick?: () => void;
  onFindHelp?: () => void;
  onOfferHelp?: () => void;
  phoneClassName?: string;
  /** Headline and platform line beside the phone. */
  downloadCopy?: boolean;
  /** Full-width colored commercial banner with phone preview on the right. */
  wideBanner?: boolean;
}) {
  const { t } = useTranslation();

  const phone = (
    <div
      className={cn(
        "relative shrink-0",
        phoneClassName ?? (badgesBeside ? "w-[11rem] sm:w-[12.5rem]" : "mx-auto w-[9.5rem]"),
      )}
    >
      <div
        className="pointer-events-none absolute -bottom-2 left-1/2 h-8 w-[78%] -translate-x-1/2 rounded-[50%] bg-zinc-900/18 blur-xl"
        aria-hidden
      />
      <div className="relative rounded-[1.85rem] bg-[linear-gradient(145deg,#f4f4f5_0%,#71717a_22%,#27272a_48%,#52525b_72%,#d4d4d8_100%)] p-[2px] shadow-[0_22px_40px_-22px_rgba(24,24,27,0.55),inset_0_0_0_1px_rgba(255,255,255,0.4)]">
        <span className="absolute -left-[2px] top-16 h-6 w-[2px] rounded-l bg-zinc-600" aria-hidden />
        <span className="absolute -left-[2px] top-[5.5rem] h-9 w-[2px] rounded-l bg-zinc-600" aria-hidden />
        <span className="absolute -right-[2px] top-[4.75rem] h-12 w-[2px] rounded-r bg-zinc-600" aria-hidden />
        <div className="overflow-hidden rounded-[1.7rem] bg-[#0b0b0d] p-[3px]">
          <div className="relative overflow-hidden rounded-[1.55rem] bg-white">
            <img
              src={APP_SCREENSHOT}
              alt={t("landing.creamHero.appPreviewAlt")}
              width={1170}
              height={2532}
              className="block h-auto w-full"
              loading="lazy"
              decoding="async"
            />
            <span
              className="pointer-events-none absolute inset-0 rounded-[1.55rem] bg-[linear-gradient(118deg,rgba(255,255,255,0.16)_0%,transparent_24%,transparent_72%,rgba(255,255,255,0.05)_100%)]"
              aria-hidden
            />
          </div>
        </div>
      </div>
    </div>
  );

  if (wideBanner) {
    return (
      <div className={cn("landing-reveal w-full", className)}>
        <div className="group relative grid overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,#c2410c_0%,#ea580c_52%,#f97316_100%)] text-white shadow-[0_35px_90px_-60px_rgba(194,65,12,0.75)] sm:rounded-[2.25rem] md:grid-cols-[1.15fr_0.85fr]">
          <div className="relative z-10 flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-10 md:px-12 md:py-12">
            <div className="flex items-center gap-3.5 sm:gap-4">
              <img
                src={BRAND_LOGO_SRC}
                alt=""
                className="h-12 w-12 shrink-0 rounded-2xl object-contain sm:h-14 sm:w-14"
              />
              <h2 className="max-w-lg text-[1.75rem] font-black leading-[1.02] tracking-[-0.04em] sm:text-4xl lg:text-[2.65rem]">
                {t("landing.creamHero.downloadTitle")}
              </h2>
            </div>
            <p className="mt-3.5 max-w-md text-[15px] font-medium leading-relaxed text-orange-50/90 sm:mt-4 sm:text-lg">
              {t("landing.creamHero.downloadSubtitle")} —{" "}
              {t("landing.creamHero.downloadCommercial", {
                defaultValue:
                  "post a request in seconds, chat with trusted neighbors, and get local help fast.",
              })}
            </p>
            {onFindHelp || onOfferHelp ? (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 md:hidden">
                {onFindHelp ? (
                  <button
                    type="button"
                    onClick={onFindHelp}
                    className="inline-flex h-11 w-fit items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-orange-700 shadow-md transition hover:bg-orange-50 active:scale-[0.98]"
                  >
                    {t("landing.creamHero.findHelp")}
                    <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={2.25} />
                  </button>
                ) : null}
                {onOfferHelp ? (
                  <button
                    type="button"
                    onClick={onOfferHelp}
                    className="text-sm font-semibold text-white underline decoration-white/80 decoration-[1.5px] underline-offset-[6px] transition hover:text-orange-100"
                  >
                    {t("landing.creamHero.offerHelp")}
                  </button>
                ) : null}
              </div>
            ) : null}
            <LandingStoreBadges large showQr className="mt-6 justify-start sm:mt-7" />
          </div>

          <div className="relative flex min-h-[18rem] items-end justify-center overflow-hidden bg-[radial-gradient(circle_at_55%_45%,rgba(255,255,255,0.22),transparent_60%)] px-6 pt-6 sm:min-h-[21rem] sm:pt-10 md:min-h-[24rem]">
            <div className="absolute right-[-4.5rem] top-[-4.5rem] h-64 w-64 rounded-full border border-white/20" aria-hidden />
            <div className="absolute right-[-0.5rem] top-[-0.5rem] h-44 w-44 rounded-full border border-white/15" aria-hidden />
            <div className="relative translate-y-5 transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-1 sm:translate-y-6">
              {phone}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (downloadCopy) {
    return (
      <div className={cn("landing-reveal mt-1", className)}>
        <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(165deg,#ffb067_0%,#f97316_46%,#e85d04_100%)] px-5 pb-6 pt-5 shadow-[0_24px_44px_-28px_rgba(234,88,12,0.8)]">
          <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/25 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-14 -left-10 h-32 w-32 rounded-full bg-orange-950/10 blur-2xl" aria-hidden />
          <div className="relative flex flex-col items-center">
            {phone}
            <LandingStoreBadges className="mt-4" />
            <div className="mt-4 max-w-[13.5rem] text-center">
              <p className="text-lg font-black leading-tight tracking-[-0.03em] text-white">
                {t("landing.creamHero.downloadTitle")}
              </p>
              <p className="mt-1.5 text-sm font-medium leading-snug text-white/90">
                {t("landing.creamHero.downloadSubtitle")}
              </p>
              <p className="mt-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">
                {t("landing.creamHero.downloadPlatforms")}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "landing-reveal mt-1 flex items-center",
        badgesBeside ? "flex-row justify-center gap-4 sm:gap-6" : "flex-col",
        className,
      )}
    >
      {phone}

      {badgesBeside ? (
        <div className="flex flex-col items-stretch gap-3">
          <LandingStoreBadges large className="flex-col items-stretch gap-3" />
          <div className="flex items-center justify-center -space-x-2.5 pt-0.5">
            {RAIL_AVATARS.map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                className="h-9 w-9 rounded-full object-cover shadow-sm ring-2 ring-[#FAF6EF] dark:ring-background"
                loading="lazy"
              />
            ))}
          </div>
          {onRegisterClick ? (
            <button
              type="button"
              onClick={onRegisterClick}
              className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-200/90 bg-white px-4 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            >
              {t("landing.creamHero.registerCta", { defaultValue: "Register now" })}
            </button>
          ) : null}
        </div>
      ) : (
        <LandingStoreBadges className="mt-4" />
      )}
    </div>
  );
}
