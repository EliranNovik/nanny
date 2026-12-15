import { useRef, type Ref } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Star } from "lucide-react";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { cn } from "@/lib/utils";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import { SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { LandingCategorySearchButton } from "@/components/landing/LandingCategorySearchButton";
import { LandingSignupAppPreview } from "@/components/landing/LandingSignupAppPreview";
import { UserSearch } from "@/components/UserSearch";
import OnboardingPage from "@/pages/OnboardingPage";

export const LANDING_CREAM_BG = "bg-[#FAF6EF] dark:bg-[#09090b]";

const STORY_PEOPLE = [
  {
    id: "daniel",
    photo: "/images/landing-hero-daniel.jpg?v=4",
    nameKey: "landing.creamHero.danielName",
    roleKey: "landing.creamHero.danielRole",
    timeKey: "landing.creamHero.danielPushTime",
    bodyKey: "landing.creamHero.danielPushBody",
    rating: 4.9,
    reviewCount: 42,
  },
  {
    id: "maya",
    photo: "/images/landing-hero-maya.jpg?v=5",
    nameKey: "landing.creamHero.mayaName",
    roleKey: "landing.creamHero.mayaRole",
    timeKey: "landing.creamHero.mayaPushTime",
    bodyKey: "landing.creamHero.mayaPushBody",
    rating: 5,
    reviewCount: 68,
  },
] as const;

const HERO_CATEGORY_BADGES = SERVICE_CATEGORIES.filter((category) => category.id !== "other_help");

const HERO_CATEGORY_IMAGES: Record<string, string> = {
  cleaning: "/images/landing-cat-icon-cleaning.jpg",
  cooking: "/images/landing-cat-icon-cooking.jpg",
  pickup_delivery: "/images/landing-cat-icon-delivery.jpg",
  nanny: "/images/landing-cat-icon-nanny.jpg",
  home_maintenance: "/images/landing-cat-icon-repairs.jpg",
};

export function LandingHeroCategories({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {HERO_CATEGORY_BADGES.map((category) => (
        <button
          key={category.id}
          type="button"
          onClick={() => navigate(discoverCategoryBrowsePath(category.id, "hire"))}
          className="group inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl bg-white py-2 pe-4 ps-2 text-[13.5px] font-bold text-zinc-900 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.18)] ring-1 ring-zinc-950/[0.06] transition-all duration-200 hover:-translate-y-0.5 hover:text-orange-600 hover:shadow-[0_14px_28px_-12px_rgba(249,115,22,0.35)] hover:ring-orange-300/80 active:scale-[0.98]"
        >
          <img
            src={HERO_CATEGORY_IMAGES[category.id]}
            alt=""
            className="h-11 w-11 shrink-0 rounded-xl object-cover transition-transform duration-200 group-hover:scale-105"
          />
          <span>{t(`feed.categories.${category.id}`)}</span>
        </button>
      ))}
    </div>
  );
}

type Props = {
  onFindHelp: () => void;
  onOfferHelp: () => void;
  /** Observed by the page to show sticky CTAs once the hero buttons scroll away. */
  ctaRef?: Ref<HTMLDivElement>;
  className?: string;
  showSignupForm?: boolean;
};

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
}: {
  person: (typeof STORY_PEOPLE)[number];
  className?: string;
}) {
  const { t } = useTranslation();
  const { title: pushTitle, body: pushBody } = splitPushBody(t(person.bodyKey));
  const isDarkBubble = person.id === "maya";

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="relative h-[19.5rem] w-full overflow-hidden rounded-[1.35rem] bg-zinc-200/70 shadow-[0_24px_50px_-30px_rgba(24,24,27,0.5)] ring-1 ring-black/[0.05] sm:h-[22rem] sm:rounded-[1.5rem] md:h-[clamp(22rem,46vh,32rem)]">
        <img
          src={person.photo}
          alt=""
          width={864}
          height={1152}
          className="h-full w-full object-cover object-[center_28%]"
          loading="eager"
          decoding="async"
          {...{ fetchpriority: "high" }}
        />

        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 h-[34%] to-transparent",
            isDarkBubble
              ? "top-0 bg-gradient-to-b from-black/35 via-black/10"
              : "bottom-0 bg-gradient-to-t from-black/40 via-black/10",
          )}
          aria-hidden
        />

        <div
          className={cn(
            "absolute inset-x-2.5 z-20 sm:inset-x-3.5",
            isDarkBubble ? "top-2.5 sm:top-3.5" : "bottom-2.5 sm:bottom-3.5",
          )}
        >
          <div
            className={cn(
              "relative rounded-[1.25rem] border px-3 py-2.5 sm:px-3.5",
              isDarkBubble
                ? "border-zinc-800 bg-zinc-950 text-white shadow-[0_18px_38px_-14px_rgba(0,0,0,0.65)]"
                : "border-zinc-200/80 bg-white text-zinc-950 shadow-[0_18px_38px_-14px_rgba(15,23,42,0.42)]",
            )}
          >
            {/* Bubble tail pointing toward the phone */}
            <span
              className={cn(
                "pointer-events-none absolute h-3 w-3 rotate-45",
                isDarkBubble
                  ? "-bottom-1.5 right-9 rounded-br-[3px] border-b border-r border-zinc-800 bg-zinc-950"
                  : "-top-1.5 left-9 rounded-tl-[3px] border-l border-t border-zinc-200/80 bg-white",
              )}
              aria-hidden
            />
            <div className="relative flex items-center gap-2.5">
              <div className="relative shrink-0">
                <img
                  src={BRAND_LOGO_SRC}
                  alt=""
                  className={cn(
                    "h-8 w-8 rounded-xl object-contain shadow-sm",
                    isDarkBubble && "ring-1 ring-white/15",
                  )}
                />
                <span
                  className={cn(
                    "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2",
                    isDarkBubble ? "ring-zinc-950" : "ring-white",
                  )}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={cn(
                      "min-w-0 truncate text-[12px] font-bold leading-snug sm:text-[13.5px]",
                      isDarkBubble ? "text-white" : "text-zinc-950",
                    )}
                  >
                    {pushTitle}
                  </p>
                  <div
                    className="flex shrink-0 items-center gap-1"
                    aria-label={`${person.rating.toFixed(1)} / 5`}
                  >
                    <Star
                      className="h-3 w-3 fill-amber-400 text-amber-400"
                      aria-hidden
                    />
                    <span
                      className={cn(
                        "text-[11px] font-bold tabular-nums",
                        isDarkBubble ? "text-white" : "text-zinc-900",
                      )}
                    >
                      {person.rating.toFixed(1)}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium tabular-nums",
                        isDarkBubble ? "text-zinc-400" : "text-zinc-500",
                      )}
                    >
                      ({person.reviewCount})
                    </span>
                  </div>
                </div>
                {pushBody ? (
                  <p
                    className={cn(
                      "mt-0.5 truncate text-[11px] font-medium leading-snug sm:text-[12px]",
                      isDarkBubble ? "text-zinc-300" : "text-zinc-600",
                    )}
                  >
                    {pushBody}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

export function LandingCreamHero({ onFindHelp, onOfferHelp, ctaRef, className, showSignupForm = true }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const registerFormRef = useRef<HTMLDivElement>(null);

  return (
    <div className={cn("relative overflow-x-hidden", LANDING_CREAM_BG, className)}>
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_85%_80%_at_50%_45%,black_40%,transparent_100%)]"
        aria-hidden
      >
        <div
          className="h-full w-full opacity-[0.18] dark:opacity-[0.08]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(161, 136, 112, 0.28) 1.25px, transparent 1.25px), radial-gradient(rgba(249, 115, 22, 0.14) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            backgroundPosition: "0 0, 14px 14px",
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col gap-10 px-4 pb-12 pt-20 sm:gap-12 sm:px-8 sm:pt-24 md:gap-16 md:px-8 md:pb-14 md:pt-24 lg:gap-20 lg:px-10 lg:pt-[5.5rem]">
        {showSignupForm ? (
          <div className="flex flex-col gap-7 md:hidden">
            <LandingSignupAppPreview
              wideBanner
              phoneClassName="w-[12rem] sm:w-[13.5rem]"
              className="w-full"
            />
            <div>
              <h1 className="w-full whitespace-normal break-words text-[2.1rem] font-black leading-[1.02] tracking-[-0.045em] text-zinc-950 min-[430px]:text-[2.35rem] sm:text-[2.75rem]">
                {t("landing.creamHero.title")}
              </h1>
              <p className="mt-1.5 max-w-3xl text-base font-medium leading-relaxed text-zinc-600 sm:text-lg">
                {t("landing.creamHero.subtitle")}
              </p>
              <div className="pointer-events-auto relative z-30 mt-5 w-full min-w-0">
                <UserSearch
                  size="lg"
                  activatePath="/searchpage"
                  placeholder={t("discoverHome.searchPlaceholder")}
                  className="mx-0 w-full max-w-none"
                  inputClassName="bg-white shadow-[0_10px_28px_-18px_rgba(24,24,27,0.4)] focus:bg-white dark:bg-white dark:text-zinc-900 dark:placeholder:text-zinc-400 dark:focus:bg-white"
                  endSlot={<LandingCategorySearchButton />}
                />
              </div>
              <div className="pointer-events-auto mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button
                  type="button"
                  onClick={onFindHelp}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#F97316] px-7 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(249,115,22,0.9)] transition hover:-translate-y-0.5 hover:bg-orange-600 active:scale-[0.98]"
                >
                  {t("landing.creamHero.findHelp")}
                  <ArrowUpRight className="h-5 w-5 rtl:-scale-x-100" strokeWidth={2.25} />
                </button>
                <button
                  type="button"
                  onClick={onOfferHelp}
                  className="text-base font-medium text-zinc-900 underline decoration-zinc-900 decoration-[1.5px] underline-offset-[7px] transition hover:text-orange-600 hover:decoration-orange-600"
                >
                  {t("landing.creamHero.offerHelp")}
                </button>
              </div>
            </div>
          </div>
        ) : null}
        <div className="flex w-full min-w-0 flex-col items-stretch gap-8 md:gap-16 md:pt-2 lg:gap-24 lg:pt-4">
          <div className="min-w-0 w-full">
            <h1 className="hidden w-full max-w-[16ch] whitespace-normal break-words font-black tracking-[-0.04em] text-zinc-950 md:block md:max-w-none md:text-[clamp(2.45rem,3.6vw,4.1rem)] md:leading-[1.02]">
              {t("landing.creamHero.title")}
            </h1>
            <p className="hidden max-w-2xl font-medium leading-relaxed text-zinc-500 md:mt-2.5 md:block md:text-[clamp(1.02rem,1.25vw,1.3rem)]">
              {t("landing.creamHero.subtitle")}
            </p>

            <div className="mt-0 flex w-full flex-col gap-5 md:mt-6 lg:grid lg:grid-cols-[minmax(0,32rem)_auto_minmax(0,1fr)] lg:items-center lg:gap-x-5 lg:gap-y-4">
              <div className="pointer-events-auto relative z-30 hidden min-w-0 w-full md:block lg:col-start-1 lg:row-start-1 lg:max-w-xl">
                <UserSearch
                  size="lg"
                  activatePath="/searchpage"
                  placeholder={t("discoverHome.searchPlaceholder")}
                  className="mx-0 w-full max-w-none"
                  inputClassName="bg-white pr-[10.5rem] shadow-[0_8px_24px_-16px_rgba(24,24,27,0.28)] ring-1 ring-zinc-950/[0.06] focus:bg-white dark:bg-white dark:text-zinc-900 dark:placeholder:text-zinc-400 dark:focus:bg-white"
                  endSlot={
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFindHelp();
                      }}
                      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#F97316] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_-12px_rgba(249,115,22,0.85)] transition hover:bg-orange-600 active:scale-[0.98]"
                    >
                      {t("landing.creamHero.findHelp")}
                      <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={2.25} />
                    </button>
                  }
                />
              </div>
              <div className="flex flex-wrap gap-2 md:flex-nowrap md:items-center md:gap-1.5 lg:hidden">
                {HERO_CATEGORY_BADGES.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => navigate(discoverCategoryBrowsePath(category.id, "hire"))}
                    className="inline-flex min-h-[2.75rem] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl border border-transparent bg-transparent py-1 pe-3 ps-1.5 text-[13px] font-semibold text-zinc-800 transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-950/[0.08] hover:bg-white/80 hover:text-orange-700 hover:shadow-sm active:scale-[0.98] md:min-h-[3.25rem] md:gap-2.5 md:py-1 md:pe-3 md:ps-1.5 md:text-[13.5px]"
                  >
                    <img
                      src={HERO_CATEGORY_IMAGES[category.id]}
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-xl object-cover md:h-11 md:w-11 md:rounded-xl"
                    />
                    {t(`feed.categories.${category.id}`)}
                  </button>
                ))}
              </div>

              <div
                ref={ctaRef}
                className="pointer-events-auto mt-3 hidden flex-wrap items-center gap-x-6 gap-y-3 md:flex lg:col-start-2 lg:row-start-1 lg:mt-0 lg:shrink-0"
              >
                <button
                  type="button"
                  onClick={onOfferHelp}
                  className="text-[15px] font-semibold text-zinc-700 underline decoration-zinc-400 decoration-[1.5px] underline-offset-[6px] transition hover:text-orange-600 hover:decoration-orange-600"
                >
                  {t("landing.creamHero.offerHelp")}
                </button>
              </div>
            </div>
          </div>

          <div className="flex w-full flex-col gap-10 pt-2 md:pt-0">
            <div className="grid w-full min-w-0 grid-cols-2 items-start gap-3.5 sm:gap-5 md:mx-0 md:max-w-[44rem] md:gap-6 lg:max-w-[48rem] lg:gap-7">
              {STORY_PEOPLE.map((person) => (
                <StoryPersonCard key={person.id} person={person} />
              ))}
            </div>
          </div>
        </div>

        {showSignupForm ? (
          <div className="mx-auto flex w-full max-w-xl flex-col items-center pt-2 md:hidden">
            <div ref={registerFormRef} className="w-full max-w-md">
              <OnboardingPage embedded hideAppPreview />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
