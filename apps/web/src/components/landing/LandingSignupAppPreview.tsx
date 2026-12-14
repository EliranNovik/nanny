import { useTranslation } from "react-i18next";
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
}: {
  className?: string;
  large?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-2", className)}>
      <a
        href="https://testflight.apple.com/join/PesFrQ2m"
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "flex items-center bg-black text-left text-white transition hover:bg-zinc-900 active:scale-[0.98]",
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
      <a
        href="https://play.google.com/store/apps/details?id=com.tebnu.app"
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "flex items-center border border-white bg-black text-left text-white shadow-sm transition hover:bg-zinc-900 active:scale-[0.98]",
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
    </div>
  );
}

/** Phone mock showing the live app home under the embedded create-account form. */
export function LandingSignupAppPreview({
  className,
  badgesBeside = false,
  onRegisterClick,
  phoneClassName,
  downloadCopy = false,
}: {
  className?: string;
  badgesBeside?: boolean;
  onRegisterClick?: () => void;
  phoneClassName?: string;
  /** Headline and platform line beside the phone. Desktop hero only. */
  downloadCopy?: boolean;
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
                className="h-9 w-9 rounded-full object-cover shadow-sm ring-2 ring-[#FAF6EF] dark:ring-[#09090b]"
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
