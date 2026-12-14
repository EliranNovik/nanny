import { useRef, type ReactNode, type Ref } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, BadgeCheck, CookingPot, Home, Sparkles, Star, Truck, UsersRound } from "lucide-react";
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
    photo: "/images/landing-hero-daniel.jpg?v=2",
    nameKey: "landing.creamHero.danielName",
    roleKey: "landing.creamHero.danielRole",
    timeKey: "landing.creamHero.danielPushTime",
    bodyKey: "landing.creamHero.danielPushBody",
    rating: 4.9,
  },
  {
    id: "maya",
    photo: "/images/landing-hero-maya.jpg?v=2",
    nameKey: "landing.creamHero.mayaName",
    roleKey: "landing.creamHero.mayaRole",
    timeKey: "landing.creamHero.mayaPushTime",
    bodyKey: "landing.creamHero.mayaPushBody",
    rating: 5,
  },
] as const;

const HERO_CATEGORY_BADGES = SERVICE_CATEGORIES.filter((category) => category.id !== "other_help");

function categoryBadgeIcon(categoryId: string): ReactNode {
  const className = "h-3.5 w-3.5 shrink-0 text-orange-600";
  if (categoryId === "cleaning") return <Sparkles className={className} aria-hidden />;
  if (categoryId === "cooking") return <CookingPot className={className} aria-hidden />;
  if (categoryId === "pickup_delivery") return <Truck className={className} aria-hidden />;
  if (categoryId === "nanny") return <UsersRound className={className} aria-hidden />;
  if (categoryId === "home_maintenance") return <Home className={className} aria-hidden />;
  return <Home className={className} aria-hidden />;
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
  const filledStars = Math.round(person.rating);

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="relative h-[20rem] w-full overflow-hidden rounded-[1.35rem] bg-zinc-200/70 shadow-[0_24px_50px_-30px_rgba(24,24,27,0.5)] ring-1 ring-black/[0.05] sm:h-[22rem] sm:rounded-[1.5rem] lg:h-[24rem]">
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
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black/45 via-black/10 to-transparent"
          aria-hidden
        />

        <div className="absolute inset-x-2 bottom-2 z-20 sm:inset-x-3 sm:bottom-3">
          <div className="rounded-[0.9rem] border border-white/80 bg-white/95 px-2.5 py-2 shadow-[0_14px_32px_-14px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:rounded-[1.1rem] sm:px-3.5 sm:py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <img
                  src={BRAND_LOGO_SRC}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-full object-contain sm:h-6 sm:w-6"
                />
                <p className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.06em] text-zinc-500 sm:text-[11px]">
                  tebnu
                  <span className="mx-1 font-semibold text-zinc-400">·</span>
                  <span className="tabular-nums font-semibold text-zinc-500">{t(person.timeKey)}</span>
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-[10px] font-semibold leading-none text-sky-600 sm:text-[11px]">
                <BadgeCheck className="h-3.5 w-3.5" fill="#0ea5e9" color="#ffffff" aria-hidden />
                {t("feed.global.verified")}
              </span>
            </div>
            <p className="mt-1 truncate text-[12px] font-bold leading-snug text-zinc-950 sm:text-[13.5px]">
              {pushTitle}
            </p>
            {pushBody ? (
              <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-zinc-600 sm:text-[12px]">
                {pushBody}
              </p>
            ) : null}
            <div
              className="mt-1.5 flex items-center gap-1"
              aria-label={`${person.rating.toFixed(1)} / 5`}
            >
              <span className="inline-flex items-center gap-px" aria-hidden>
                {Array.from({ length: 5 }, (_, index) => (
                  <Star
                    key={index}
                    className={cn(
                      "h-3 w-3",
                      index < filledStars ? "fill-amber-400 text-amber-400" : "fill-zinc-200 text-zinc-200",
                    )}
                  />
                ))}
              </span>
              <span className="text-[11px] font-bold tabular-nums text-zinc-900">
                {person.rating.toFixed(1)}
              </span>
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
    <div className={cn("relative overflow-visible", LANDING_CREAM_BG, className)}>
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

      <div className="relative z-10 flex flex-col gap-10 px-4 pb-8 pt-20 sm:gap-12 sm:px-8 sm:pt-24 md:px-8 md:pb-10 md:pt-[5.25rem] lg:px-10">
        <div className="flex w-full min-w-0 flex-col items-stretch gap-8 lg:gap-6">
          <div className="min-w-0 w-full">
            <p className="mb-5 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-orange-600 sm:mb-6">
              <img
                src={BRAND_LOGO_SRC}
                alt=""
                className="h-6 w-6 shrink-0 rounded-full object-contain md:hidden"
              />
              <span>tebnu</span>
            </p>
            <h1 className="w-full max-w-[14ch] whitespace-normal break-words text-[2.35rem] font-black leading-[0.96] tracking-[-0.045em] text-zinc-950 min-[430px]:text-[2.65rem] sm:text-[2.85rem] md:max-w-[16ch] md:text-[clamp(3.35rem,4.6vw,5.25rem)] md:leading-[0.92] lg:max-w-none">
              {t("landing.creamHero.title")}
            </h1>
            <p className="mt-6 max-w-3xl text-base font-medium leading-snug text-zinc-600 sm:mt-7 sm:text-lg md:text-[clamp(1.2rem,1.6vw,1.85rem)]">
              {t("landing.creamHero.subtitle")}
            </p>

            <div className="mt-8 flex w-full flex-col gap-4 lg:mt-10 lg:grid lg:grid-cols-[minmax(0,36rem)_auto_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:gap-y-4">
              <div className="pointer-events-auto relative z-30 min-w-0 w-full lg:col-start-1 lg:row-start-1 lg:max-w-xl">
                <UserSearch
                  size="lg"
                  activatePath="/searchpage"
                  placeholder={t("discoverHome.searchPlaceholder")}
                  className="mx-0 w-full max-w-none"
                  inputClassName="bg-white shadow-[0_10px_28px_-18px_rgba(24,24,27,0.4)] focus:bg-white dark:bg-white dark:text-zinc-900 dark:placeholder:text-zinc-400 dark:focus:bg-white"
                  endSlot={<LandingCategorySearchButton />}
                />
              </div>
              <div className="flex flex-wrap gap-2.5 lg:col-span-3 lg:row-start-2">
                {HERO_CATEGORY_BADGES.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => navigate(discoverCategoryBrowsePath(category.id, "hire"))}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-zinc-800 shadow-[0_8px_18px_-14px_rgba(24,24,27,0.55)] ring-1 ring-black/[0.06] transition hover:bg-orange-50 hover:text-orange-700 active:scale-[0.98]"
                  >
                    {categoryBadgeIcon(category.id)}
                    {t(`feed.categories.${category.id}`)}
                  </button>
                ))}
              </div>

              <div
                ref={ctaRef}
                className="pointer-events-auto mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 lg:col-start-2 lg:row-start-1 lg:mt-1 lg:shrink-0 lg:gap-x-7"
              >
                <button
                  type="button"
                  onClick={onFindHelp}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#F97316] px-7 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(249,115,22,0.9)] transition hover:-translate-y-0.5 hover:bg-orange-600 active:scale-[0.98] sm:h-14 sm:px-8 sm:text-lg lg:h-16"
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
            </div>
          </div>

          <div className="flex w-full flex-col gap-8 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            {showSignupForm ? null : (
              <LandingSignupAppPreview
                downloadCopy
                phoneClassName="w-[11rem]"
                className="hidden shrink-0 lg:flex"
              />
            )}
            <div className="grid w-full min-w-0 grid-cols-2 items-start gap-3 sm:gap-5 lg:ms-auto lg:w-auto lg:max-w-[40rem] lg:flex-1 lg:gap-5">
              {STORY_PEOPLE.map((person) => (
                <StoryPersonCard key={person.id} person={person} />
              ))}
            </div>
          </div>
        </div>

        {showSignupForm ? (
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 md:hidden">
            <LandingSignupAppPreview
              badgesBeside
              className="w-full max-w-[27rem]"
              onRegisterClick={() =>
                registerFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
              }
            />
            <div ref={registerFormRef} className="w-full">
              <OnboardingPage embedded hideAppPreview />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
