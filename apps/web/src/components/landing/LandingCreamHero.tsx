import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { cn } from "@/lib/utils";
import { LandingSignupAppPreview } from "@/components/landing/LandingSignupAppPreview";
import OnboardingPage from "@/pages/OnboardingPage";

export const LANDING_CREAM_BG = "bg-[#FAF6EF] dark:bg-[#09090b]";

const STORY_PEOPLE = [
  {
    id: "daniel",
    photo: "/images/landing-hero-daniel.jpg?v=2",
    nameKey: "landing.creamHero.danielName",
    roleKey: "landing.creamHero.danielRole",
    timeKey: "landing.creamHero.danielPushTime",
    bodyKey: "landing.creamHero.danielPushBody",
  },
  {
    id: "maya",
    photo: "/images/landing-hero-maya.jpg?v=2",
    nameKey: "landing.creamHero.mayaName",
    roleKey: "landing.creamHero.mayaRole",
    timeKey: "landing.creamHero.mayaPushTime",
    bodyKey: "landing.creamHero.mayaPushBody",
  },
] as const;

const HERO_CATEGORIES = [
  {
    key: "cleaning",
    image: "/images/landing-cat-cleaning.png?v=4",
    labelKey: "landing.creamHero.catCleaning",
    defaultLabel: "Cleaning",
  },
  {
    key: "childcare",
    image: "/images/landing-cat-childcare.png?v=4",
    labelKey: "landing.creamHero.catChildcare",
    defaultLabel: "Childcare",
  },
  {
    key: "repairs",
    image: "/images/landing-cat-repairs.png?v=4",
    labelKey: "landing.creamHero.catRepairs",
    defaultLabel: "Home repairs",
  },
  {
    key: "delivery",
    image: "/images/landing-cat-delivery.png?v=4",
    labelKey: "landing.creamHero.catDelivery",
    defaultLabel: "Pickup & delivery",
  },
] as const;

const HERO_MEDIA = [
  STORY_PEOPLE[0].photo,
  STORY_PEOPLE[1].photo,
  BRAND_LOGO_SRC,
] as const;

type Props = {
  onFindHelp: () => void;
  onOfferHelp: () => void;
  /** Observed by the page to show sticky CTAs once the hero buttons scroll away. */
  ctaRef?: Ref<HTMLDivElement>;
  className?: string;
  showSignupForm?: boolean;
};

function useHeroMediaReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setReady(true);
    };
    const cap = window.setTimeout(finish, 2800);
    let pending = HERO_MEDIA.length;
    const tick = () => {
      pending -= 1;
      if (pending <= 0) finish();
    };
    for (const src of HERO_MEDIA) {
      const img = new Image();
      img.onload = tick;
      img.onerror = tick;
      img.src = src;
    }
    return () => {
      settled = true;
      window.clearTimeout(cap);
    };
  }, []);
  return ready;
}

function splitPushBody(fullBody: string): { title: string; body: string } {
  const sepIndex = fullBody.indexOf(". ");
  if (sepIndex === -1) {
    return { title: fullBody, body: "" };
  }
  return {
    title: fullBody.slice(0, sepIndex),
    body: fullBody.slice(sepIndex + 2),
  };
}

function StoryPersonCard({
  person,
  className,
  style,
}: {
  person: (typeof STORY_PEOPLE)[number];
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useTranslation();
  const { title: pushTitle, body: pushBody } = splitPushBody(t(person.bodyKey));

  return (
    <figure className={cn("min-w-0", className)} style={style}>
      <div className="relative overflow-hidden rounded-[1.25rem] bg-zinc-200/70 shadow-[0_24px_50px_-30px_rgba(24,24,27,0.5)] ring-1 ring-black/[0.05] sm:rounded-[1.4rem]">
        <img
          src={person.photo}
          alt=""
          width={864}
          height={1152}
          className="aspect-[3/4] w-full object-cover object-[center_20%]"
          loading="eager"
          decoding="async"
          {...{ fetchpriority: "high" }}
        />

        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/40 via-black/10 to-transparent"
          aria-hidden
        />

        {/* iOS-style push notification */}
        <div className="absolute inset-x-1.5 bottom-1.5 z-20 sm:inset-x-3 sm:bottom-3">
          <div className="rounded-[0.85rem] border border-white/80 bg-white/95 px-2 py-1.5 shadow-[0_14px_32px_-14px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:rounded-[1.15rem] sm:px-3.5 sm:py-2.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <img
                src={BRAND_LOGO_SRC}
                alt=""
                className="h-4 w-4 shrink-0 rounded-full object-contain sm:h-6 sm:w-6 lg:h-7 lg:w-7"
              />
              <p className="truncate text-[9px] font-bold uppercase tracking-[0.06em] text-zinc-500 sm:text-[11px]">
                tebnu
                <span className="mx-1 font-semibold text-zinc-400">·</span>
                <span className="tabular-nums font-semibold text-zinc-500">{t(person.timeKey)}</span>
              </p>
            </div>
            <p className="mt-0.5 truncate text-[10.5px] font-bold leading-snug text-zinc-950 sm:mt-1 sm:text-[13.5px]">
              {pushTitle}
            </p>
            {pushBody ? (
              <p className="mt-0.5 line-clamp-2 text-[9.5px] font-medium leading-snug text-zinc-600 sm:text-[12px]">
                {pushBody}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <figcaption className="mt-2.5 text-center text-[13px] font-bold tracking-tight text-zinc-950 sm:mt-3 sm:text-base dark:text-zinc-100">
        {t(person.nameKey)}
        <span className="mx-1.5 font-semibold text-zinc-400">·</span>
        <span className="font-semibold text-zinc-700 dark:text-zinc-300">{t(person.roleKey)}</span>
      </figcaption>
    </figure>
  );
}

export function LandingCreamHero({ onFindHelp, onOfferHelp, ctaRef, className, showSignupForm = true }: Props) {
  const { t } = useTranslation();
  const mediaReady = useHeroMediaReady();
  const registerFormRef = useRef<HTMLDivElement>(null);
  const reveal = (delayMs: number) =>
    mediaReady
      ? { className: "landing-reveal", style: { animationDelay: `${delayMs}ms` } as const }
      : { className: "opacity-0", style: undefined };

  return (
    <div className={cn("relative overflow-hidden", LANDING_CREAM_BG, className)}>
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_85%_80%_at_50%_45%,black_40%,transparent_100%)]"
        aria-hidden
      >
        <div
          className="h-full w-full opacity-[0.42] dark:opacity-[0.14]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(161, 136, 112, 0.28) 1.25px, transparent 1.25px), radial-gradient(rgba(249, 115, 22, 0.14) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            backgroundPosition: "0 0, 14px 14px",
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-[100svh] flex-col justify-between gap-6 px-4 pb-6 pt-20 sm:px-10 sm:pb-8 sm:pt-24 md:w-[calc(100%-min(400px,34vw))] md:px-[2.8vw] md:pt-[5.25rem]">
        <div className="flex flex-1 flex-col justify-center gap-8 xl:flex-row xl:items-center xl:justify-center xl:gap-10 2xl:gap-14">
          <div className="min-w-0 w-full max-w-2xl xl:max-w-[28rem] xl:shrink-0 2xl:max-w-[33rem]">
            <p
              className={cn(
                "mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-orange-600 sm:mb-4",
                reveal(0).className,
              )}
              style={reveal(0).style}
            >
              <img
                src={BRAND_LOGO_SRC}
                alt=""
                className="h-6 w-6 shrink-0 rounded-full object-contain md:hidden"
              />
              <span>tebnu</span>
            </p>
            <h1 className="w-full max-w-[16ch] whitespace-normal break-words text-[2.45rem] font-black leading-[0.98] tracking-[-0.045em] text-zinc-950 min-[430px]:text-[2.85rem] sm:text-5xl md:text-[clamp(2.85rem,4.1vw,5.25rem)] md:leading-[0.95]">
              {t("landing.creamHero.title")}
            </h1>
            <p className="mt-3 max-w-md text-base font-medium leading-snug text-zinc-600 sm:mt-4 sm:text-lg md:text-[clamp(1.05rem,1.25vw,1.45rem)]">
              {t("landing.creamHero.subtitle")}
            </p>

            <div
              ref={ctaRef}
              className="pointer-events-auto mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 sm:mt-7 sm:gap-x-8"
            >
              <button
                type="button"
                onClick={onFindHelp}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#F97316] px-7 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(249,115,22,0.9)] transition hover:-translate-y-0.5 hover:bg-orange-600 active:scale-[0.98] sm:h-14 sm:px-8 sm:text-lg"
              >
                {t("landing.creamHero.findHelp")}
                <ArrowUpRight className="h-5 w-5 rtl:-scale-x-100" strokeWidth={2.25} />
              </button>
              <button
                type="button"
                onClick={onOfferHelp}
                className="text-base font-medium text-zinc-900 underline decoration-zinc-900 decoration-[1.5px] underline-offset-[7px] transition hover:text-orange-600 hover:decoration-orange-600 sm:text-base"
              >
                {t("landing.creamHero.offerHelp")}
              </button>
            </div>

            {/* Desktop QR codes for Apple & Google Play */}
            <div className="mt-7 hidden items-center gap-10 xl:gap-12 md:flex">
              {[
                {
                  key: "apple",
                  qr: "/images/landing-qr-apple.svg?v=2",
                  icon: "/app-store-apple.svg",
                  iconClass: "rounded-md bg-black p-1",
                  label: t("landing.creamHero.appStoreName"),
                },
                {
                  key: "google",
                  qr: "/images/landing-qr-google.svg?v=2",
                  icon: "/google-play-logo.svg",
                  iconClass: "",
                  label: t("landing.creamHero.playName"),
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex flex-col items-center gap-2"
                >
                  <img
                    src={item.qr}
                    alt={item.label}
                    className="h-24 w-24 xl:h-28 xl:w-28 dark:rounded-xl dark:bg-white dark:p-1.5"
                    loading="lazy"
                  />
                  <span className="flex items-center gap-2 text-xs font-semibold text-zinc-800 xl:text-sm dark:text-zinc-200">
                    <img
                      src={item.icon}
                      alt=""
                      className={cn("h-6 w-6 shrink-0 object-contain", item.iconClass)}
                    />
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center gap-4 md:hidden">
            <LandingSignupAppPreview
              badgesBeside
              className="w-full max-w-[27rem]"
              onRegisterClick={() =>
                registerFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
              }
            />
            {showSignupForm ? (
              <div ref={registerFormRef} className="w-full max-w-md">
                <OnboardingPage embedded hideAppPreview />
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              "mx-auto grid w-full max-w-[min(32rem,100%)] grid-cols-2 gap-3 sm:max-w-[min(40rem,96%)] sm:gap-4 md:max-w-[min(46rem,96%,64svh)] xl:mx-0 xl:max-w-[min(58rem,62%,74svh)] xl:flex-1 xl:gap-5 2xl:max-w-[min(64rem,64%,78svh)]",
              reveal(120).className,
            )}
            style={reveal(120).style}
          >
            {STORY_PEOPLE.map((person, index) => (
              <StoryPersonCard
                key={person.id}
                person={person}
                className="transition duration-700"
                style={
                  mediaReady
                    ? { animationDelay: `${180 + index * 110}ms` }
                    : undefined
                }
              />
            ))}
          </div>
        </div>

        <div
          className={cn(
            "mx-auto grid w-full max-w-5xl grid-cols-2 gap-4 pt-2 sm:grid-cols-4 sm:gap-6 2xl:max-w-6xl",
            reveal(180).className,
          )}
          style={reveal(180).style}
        >
          {HERO_CATEGORIES.map((cat) => {
            const label = t(cat.labelKey, { defaultValue: cat.defaultLabel });
            return (
              <button
                key={cat.key}
                type="button"
                onClick={onFindHelp}
                className="group flex flex-col items-center gap-1.5 text-center transition duration-200 hover:-translate-y-1"
              >
                <img
                  src={cat.image}
                  alt={label}
                  className="h-16 w-auto object-contain transition-transform duration-200 group-hover:scale-105 sm:h-20 lg:h-24 xl:h-28 2xl:h-32"
                  loading="eager"
                />
                <span className="text-xs font-semibold tracking-tight text-zinc-900 sm:text-sm xl:text-base dark:text-zinc-100">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
