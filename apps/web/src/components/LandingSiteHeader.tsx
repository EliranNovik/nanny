import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Users,
  Menu,
  X,
  Home,
  MessageCircle,
  GalleryHorizontal,
  Scale,
  Moon,
  Sun,
  Newspaper,
  Search,
  HeartHandshake,
  User,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";
import { HeaderBackChevron } from "@/components/HeaderBackChevron";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { publicProfileHeaderGlassIconBtnClass } from "@/lib/discoverHomeHeaderChrome";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { HeaderSearchToggle } from "@/components/header/HeaderSearchToggle";
import { HeaderCategoryMenus } from "@/components/header/HeaderCategoryMenus";
import { MobileSmartSearchOverlay } from "@/components/MobileSmartSearchOverlay";
import { AdminHeaderMenuButton } from "@/components/nav/AdminHeaderMenuButton";

const COMMUNITY_FEED_PATH = "/community/feed";

/** Guest Global Posts chrome: full-bleed zinc bar (not the orange pill). */
export const guestSiteHeaderChromeProps = {
  hideLeftLogo: true,
  hideBackButton: true,
  hideBackButtonMobile: true,
  fullBleedTop: true,
} as const;

export type LandingSiteHeaderProps = {
  /** `logo` = fixed Tebnu mark (landing). `back` = return to home (About / Contact). */
  leftCorner?: "logo" | "back";
  /** Omit fixed top-left mark (e.g. login page shows brand in the card). */
  hideLeftLogo?: boolean;
  /** Optional class override for the fixed top-left "Tebnu" text. */
  leftLogoTextClassName?: string;
  /** Hide the in-header back button (defaults to visible). */
  hideBackButton?: boolean;
  /** Omit Login / Get started when already on the sign-in screen. */
  hideLoginCta?: boolean;
  /** Hide only the Sign in control (e.g. already on `/login`). */
  hideSignInCta?: boolean;
  /** Hide the Register control (landing hero shows it again after scroll). */
  hideRegisterCta?: boolean;
  /** Signed-out only: show Home in the right cluster (e.g. login page). */
  homeLinkRight?: boolean;
  /** Hide Post Feed nav item (e.g. already on `/community/feed`). */
  hidePostFeedLink?: boolean;
  /** Hide Contact and Legal Hub from this header. */
  hideContactAndLegal?: boolean;
  /** Hide About / Contact / Home in the desktop header (moved to a guest sidebar). */
  hideDesktopNavLinks?: boolean;
  /** Hide the in-header “Tebnu” wordmark. */
  hideBrand?: boolean;
  /** Hide only the centered mobile wordmark while preserving it on desktop. */
  hideBrandMobile?: boolean;
  /** Replaces the desktop center nav (e.g. category filters on the guest feed). */
  centerContent?: ReactNode;
  /** In document flow — scrolls with the page instead of fixed overlay. */
  scrollWithPage?: boolean;
  /** Full-bleed bar (e.g. community feed guest header). */
  fullWidth?: boolean;
  className?: string;
  variant?: "brand" | "glassy" | "landingGlass";
  hideBackButtonMobile?: boolean;
  /** Mobile: orange pill header matching the landing page (desktop keeps other props). */
  mobileMatchLanding?: boolean;
  /** Keep the pill fixed at the top on mobile (e.g. guest community feed). */
  fixedOnMobile?: boolean;
  /**
   * Edge-to-edge bar pinned at the top (community feed). Solid zinc matching profile
   * cards, then frosted glass once the page is scrolled over content.
   */
  fullBleedTop?: boolean;
  /** Use a white bar instead of the guest-feed zinc chrome. */
  whiteHeader?: boolean;
  /** Landing hero: plain white “Register” text — no logo or filled pill. */
  simpleRegisterCta?: boolean;
  /** Hide the light/dark theme toggle. */
  hideThemeToggle?: boolean;
  /** Landing: open “What is tebnu?” instead of navigating home when brand is clicked. */
  onBrandClick?: () => void;
  /** Guest feed: desktop hamburger that expands/collapses the left sidebar. */
  desktopSidebarOpen?: boolean;
  onDesktopSidebarToggle?: () => void;
  /** Mobile: transparent bar over a full-bleed photo, with glassy icon badges. */
  overlayOnHero?: boolean;
  /** Landing: sit on the hero photo, then a frosted glass bar after scroll. */
  heroOverlay?: boolean;
  /** When set with heroOverlay, true means the hero is past and glass should show. */
  heroOverlayScrolled?: boolean;
  /** With heroOverlay: hero is a light surface, so keep dark ink and a transparent bar on every breakpoint. */
  heroOverlayLightSurface?: boolean;
  /** Mobile: show a search icon button that opens the mobile search overlay. */
  mobileSearch?: boolean;
};

const brandHeaderBgClass =
  "bg-gradient-to-r from-orange-500 to-red-600 border border-white/20";
const glassyHeaderBgClass =
  "bg-white/70 dark:bg-background border-0 shadow-md";

/** Floating orange pill header + optional fixed left logo or back control + mobile menu (matches landing). */
export function LandingSiteHeader({
  leftCorner = "logo",
  hideLeftLogo = false,
  leftLogoTextClassName,
  hideBackButton = false,
  hideLoginCta = false,
  hideSignInCta = false,
  hideRegisterCta = false,
  homeLinkRight = false,
  hidePostFeedLink = false,
  hideContactAndLegal = false,
  hideDesktopNavLinks = false,
  hideBrand = false,
  hideBrandMobile = false,
  centerContent,
  scrollWithPage = false,
  fullWidth = false,
  className,
  variant = "brand",
  hideBackButtonMobile = false,
  mobileMatchLanding = false,
  fixedOnMobile = false,
  fullBleedTop = false,
  simpleRegisterCta: _simpleRegisterCta = false,
  hideThemeToggle = false,
  onBrandClick,
  desktopSidebarOpen = false,
  onDesktopSidebarToggle,
  overlayOnHero = false,
  heroOverlay = false,
  heroOverlayScrolled,
  heroOverlayLightSurface = false,
  mobileSearch = false,
}: LandingSiteHeaderProps) {
  const hideMobileBack = hideBackButtonMobile || mobileMatchLanding;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isDarkTheme = theme === "dark";
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [desktopGuestMenuOpen, setDesktopGuestMenuOpen] = useState(false);
  const [headerSearchOpen, setHeaderSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const desktopGuestMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!desktopGuestMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-header-category-portal-menu]")) {
        return;
      }
      if (desktopGuestMenuRef.current && !desktopGuestMenuRef.current.contains(e.target as Node)) {
        setDesktopGuestMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDesktopGuestMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [desktopGuestMenuOpen]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuPanelRef.current?.contains(target)) return;
      if (menuButtonRef.current?.contains(target)) return;
      setIsMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (!fullBleedTop && !(heroOverlay && heroOverlayScrolled === undefined)) return;
    const onScroll = () => setHeaderScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [fullBleedTop, heroOverlay, heroOverlayScrolled]);

  const overlayScrolled = heroOverlayScrolled ?? headerScrolled;
  const heroOverPhoto = heroOverlay && !overlayScrolled;
  const heroWhiteInk = heroOverPhoto && !heroOverlayLightSurface;

  const dashboardPath =
    profile?.role === "freelancer" ? "/freelancer/home" : "/client/home";

  const isLandingGlass = variant === "landingGlass";
  const isFeedChrome = fullBleedTop;
  const isMutedChrome = variant === "glassy" || isFeedChrome;

  const landingHeaderInkClass = heroOverlayLightSurface
    ? "text-black dark:text-zinc-100"
    : "text-zinc-800 dark:text-zinc-100";

  const linkColorClass = heroOverlay
    ? cn(
        landingHeaderInkClass,
        "hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-white/10 dark:hover:text-orange-400",
        heroWhiteInk &&
          "md:text-white/90 md:hover:bg-white/20 md:hover:text-white",
      )
    : isFeedChrome
    ? "text-zinc-800 hover:bg-orange-50 hover:text-orange-600 dark:text-zinc-100 dark:hover:bg-white/10 dark:hover:text-orange-400"
    : variant === "glassy"
      ? "text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
      : "text-white/90 hover:bg-white/15 hover:text-white";

  const dynamicNavLinkClass = cn(
    "rounded-full px-2.5 py-1 text-sm font-bold transition-all duration-200",
    linkColorClass,
  );
  const activeTabClass =
    "text-orange-600 underline decoration-orange-500 decoration-2 underline-offset-[8px] dark:text-orange-400 dark:decoration-orange-400";
  const navTabClass = (path: string, baseClass = dynamicNavLinkClass) =>
    cn(baseClass, pathname === path && activeTabClass);

  const overlayGlassIconClass = publicProfileHeaderGlassIconBtnClass;

  const landingSolidBarClass =
    "border-0 bg-white shadow-none ring-0 backdrop-blur-none dark:bg-background";

  const headerBgClass = heroOverlay
    ? heroOverlayLightSurface
      ? cn(
          "border-0 shadow-none ring-0",
          heroOverPhoto
            ? "bg-transparent"
            : "bg-[#FAF6EF]/95 backdrop-blur-md dark:bg-background/95",
        )
      : cn(
          landingSolidBarClass,
          heroOverPhoto && "md:bg-transparent md:dark:bg-transparent",
        )
    : overlayOnHero
    ? "max-md:border-0 max-md:bg-transparent max-md:shadow-none max-md:ring-0 md:border-0 md:shadow-none md:ring-0 md:bg-white dark:md:bg-background"
    : isFeedChrome
    ? cn(
        "border-0 bg-white shadow-none ring-0 dark:bg-background",
        "md:bg-white dark:md:bg-background",
        headerScrolled &&
          "md:bg-white/85 md:backdrop-blur-xl md:backdrop-saturate-150 dark:md:bg-background dark:md:backdrop-blur-none",
      )
    : cn(
        isLandingGlass
          ? "max-md:border-0 max-md:bg-white/95 max-md:shadow-none max-md:backdrop-blur-md max-md:dark:bg-background max-md:dark:backdrop-blur-none md:bg-gradient-to-r md:from-orange-500 md:to-red-600 md:border md:border-white/20 md:shadow-2xl md:backdrop-blur-none"
          : variant === "glassy"
            ? glassyHeaderBgClass
            : brandHeaderBgClass,
        mobileMatchLanding &&
          variant !== "landingGlass" &&
          "max-md:border max-md:border-white/20 max-md:bg-gradient-to-r max-md:from-orange-500 max-md:to-red-600 max-md:shadow-2xl",
      );

  const backBtnClass = isMutedChrome
    ? "border-zinc-200 bg-zinc-50/50 text-zinc-700 hover:bg-zinc-100/80 dark:border-zinc-700 dark:bg-zinc-900/30 dark:text-zinc-300 dark:hover:bg-zinc-900/60"
    : "border-white/25 bg-white/10 text-white hover:bg-white/15";

  const menuIconClass = cn(
    heroOverlay
      ? cn(landingHeaderInkClass, heroWhiteInk && "md:text-white")
      : isFeedChrome
      ? "text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white"
      : variant === "glassy"
        ? "text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white"
        : isLandingGlass
          ? "max-md:text-slate-900 max-md:hover:text-slate-700 md:text-white md:hover:text-white/80"
          : "text-white hover:text-white/80",
    !heroOverlay &&
      !isFeedChrome &&
      mobileMatchLanding &&
      variant !== "landingGlass" &&
      "max-md:text-white max-md:hover:text-white/80",
  );

  const signInBtnClass = cn(
    heroOverlay
      ? cn(
          landingHeaderInkClass,
          "hover:bg-transparent hover:text-orange-600 dark:hover:text-orange-400",
          heroWhiteInk && "md:text-white md:hover:bg-white/10 md:hover:text-white",
        )
      : isFeedChrome
      ? "text-zinc-800 hover:bg-transparent hover:text-orange-600 dark:text-zinc-100 dark:hover:bg-transparent dark:hover:text-orange-400"
      : variant === "glassy"
        ? "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
        : isLandingGlass
          ? "max-md:text-slate-900 max-md:hover:bg-slate-100 max-md:hover:text-slate-950 md:text-white md:hover:bg-white/10"
          : "text-white hover:bg-white/10",
    !heroOverlay &&
      !isFeedChrome &&
      mobileMatchLanding &&
      variant !== "landingGlass" &&
      "max-md:text-white max-md:hover:bg-white/10",
  );

  /** Signed-in chrome sits on light bars (landing / about / contact / feed) — keep ink dark. */
  const signedInOnLightChrome =
    heroOverlayLightSurface || isFeedChrome || variant === "glassy";
  const signedInInkClass = signedInOnLightChrome
    ? "text-zinc-900 dark:text-zinc-100"
    : heroOverlay
      ? cn(landingHeaderInkClass, heroWhiteInk && "md:text-white")
      : isLandingGlass
        ? "text-slate-900 md:text-white"
        : "text-white";
  const signedInMutedHoverClass = signedInOnLightChrome
    ? "hover:text-orange-600 dark:hover:text-orange-400"
    : heroOverlay
      ? cn(
          "hover:text-orange-600 dark:hover:text-orange-400",
          heroWhiteInk && "md:hover:text-white/80",
        )
      : "hover:text-white/80";
  const signedInDividerClass = signedInOnLightChrome
    ? "border-zinc-300/70 dark:border-white/20"
    : heroOverlay
      ? cn(
          "border-zinc-300/70 dark:border-white/20",
          heroWhiteInk && "md:border-white/20",
        )
      : "border-white/20";
  const signedInAvatarBorderClass = signedInOnLightChrome
    ? "border-zinc-200 dark:border-white/20"
    : isLandingGlass
      ? "max-md:border-slate-200 md:border-white/30"
      : "border-white/30";
  const signedInAvatarFallbackClass = signedInOnLightChrome
    ? "bg-zinc-100 text-zinc-700 dark:bg-white/15 dark:text-white"
    : isLandingGlass
      ? "max-md:bg-slate-100 max-md:text-slate-700 md:bg-white/20 md:text-white"
      : "bg-white/20 text-white";

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };

  const postFeedLinkDesktop = !hidePostFeedLink ? (
    <Link to={COMMUNITY_FEED_PATH} className={navTabClass(COMMUNITY_FEED_PATH)}>
      {t("siteNav.postFeed")}
    </Link>
  ) : null;

  const postFeedLinkMobile = !hidePostFeedLink ? (
    <Link
      to={COMMUNITY_FEED_PATH}
      className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
      onClick={() => setIsMenuOpen(false)}
    >
      <GalleryHorizontal className="w-6 h-6 text-primary" /> {t("siteNav.postFeed")}
    </Link>
  ) : null;

  const mobileMenuButton = (
    <button
      ref={menuButtonRef}
      type="button"
      onClick={() => setIsMenuOpen(!isMenuOpen)}
      className={cn(
        "md:hidden shrink-0 border-0 bg-transparent shadow-none outline-none ring-0 transition-colors focus-visible:outline-none focus-visible:ring-0",
        heroOverlay
          ? cn("p-2 pe-0.5", menuIconClass)
          : overlayOnHero
            ? cn(overlayGlassIconClass, "border-0 shadow-none ring-0")
            : cn("p-2 pe-0.5", menuIconClass),
      )}
      aria-label="Toggle menu"
      aria-expanded={isMenuOpen}
    >
      {isMenuOpen ? (
        <X className="w-6 h-6" />
      ) : (
        <Menu className="w-6 h-6" />
      )}
    </button>
  );

  const landingBrandTextClass = cn(
    "hidden text-lg font-black tracking-tight md:inline md:text-xl lg:text-2xl",
    isFeedChrome ? "text-zinc-900 dark:text-white" : "text-white",
    leftLogoTextClassName,
  );

  const headerBrandMark = heroOverlay || isFeedChrome ? (
    <span className="flex items-center gap-2">
      <img
        src={BRAND_LOGO_SRC}
        alt=""
        className="h-8 w-8 rounded-full object-cover shadow-[0_8px_18px_-10px_rgba(180,70,30,0.55)] ring-1 ring-black/10 sm:h-9 sm:w-9 md:h-9 md:w-9"
        loading="eager"
        decoding="async"
      />
      <span
        className={cn(
          "hidden text-base font-black tracking-tight md:inline md:text-lg lg:text-xl",
          landingHeaderInkClass,
        )}
      >
        tebnu
      </span>
    </span>
  ) : (
    <span className={landingBrandTextClass}>Tebnu</span>
  );

  return (
    <>
      {!hideLeftLogo && !scrollWithPage &&
        (leftCorner === "logo" ? (
          onBrandClick ? (
            <button
              type="button"
              onClick={onBrandClick}
              className="fixed top-5 left-8 z-[60] hidden md:block group/logo transition-all duration-300"
              aria-label={t("whatIsTebnu.title")}
            >
              <img
                src={BRAND_LOGO_SRC}
                alt="Tebnu"
                className="h-20 w-auto md:h-24 lg:h-28 transition-transform duration-500 group-hover/logo:scale-110 group-hover/logo:rotate-3"
              />
            </button>
          ) : (
            <Link
              to="/"
              className="fixed top-5 left-8 z-[60] hidden md:block group/logo transition-all duration-300"
              aria-label="Tebnu home"
            >
              <img
                src={BRAND_LOGO_SRC}
                alt="Tebnu"
                className="h-20 w-auto md:h-24 lg:h-28 transition-transform duration-500 group-hover/logo:scale-110 group-hover/logo:rotate-3"
              />
            </Link>
          )
        ) : (
          <Link
            to="/"
            className="fixed top-8 left-8 z-[60] hidden md:flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 border border-white/30 px-4 py-2.5 font-bold text-sm shadow-lg shadow-orange-900/20 transition-all active:scale-[0.98]"
          >
            <HeaderBackChevron className="opacity-95" />
            Back to home
          </Link>
        ))}

      <header
        className={cn(
          "flex items-center px-4 transition-all duration-300 md:px-8 lg:px-12",
          heroOverlay
            ? "fixed inset-x-0 top-0 z-50 min-h-[52px] w-full max-w-none rounded-none rounded-b-[1.75rem] px-2 py-1.5 pt-[max(0.4rem,env(safe-area-inset-top))] md:min-h-[64px] md:rounded-none md:px-2.5 md:py-1.5 md:pt-[max(0.45rem,env(safe-area-inset-top))] lg:px-3"
            : overlayOnHero
            ? "max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:z-50 max-md:min-h-16 max-md:w-full max-md:max-w-none max-md:rounded-none max-md:px-3 max-md:py-1.5 max-md:pt-[var(--app-safe-top,env(safe-area-inset-top,0px))] md:relative md:sticky md:top-0 md:z-50 md:min-h-[64px] md:w-full md:max-w-none md:rounded-none md:px-2.5 md:py-1.5 md:pt-[max(0.45rem,env(safe-area-inset-top))] lg:px-3"
            : isFeedChrome
            ? "relative sticky top-0 z-50 min-h-[52px] w-full max-w-none rounded-none rounded-b-[1.75rem] px-2 py-1.5 pt-[max(0.4rem,env(safe-area-inset-top))] md:min-h-[64px] md:rounded-none md:px-2.5 md:py-1.5 md:pt-[max(0.45rem,env(safe-area-inset-top))] lg:px-3"
            : isLandingGlass
              ? "fixed top-0 inset-x-0 z-50 min-h-[52px] w-full max-w-none rounded-none border-0 py-2.5 md:fixed md:top-6 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[92%] md:max-w-5xl md:rounded-full md:min-h-[60px] md:py-3"
              : cn(
                  "relative min-h-[52px] py-3.5 backdrop-blur-md md:min-h-[60px] md:px-8 md:py-4",
                ),
          headerBgClass,
          headerSearchOpen && "backdrop-blur-none",
          !heroOverlay &&
          !isFeedChrome &&
            !isLandingGlass &&
            (scrollWithPage && (fullWidth || isLandingGlass)
              ? mobileMatchLanding
                ? "relative z-auto mb-4 max-md:mx-auto max-md:w-[92%] max-md:max-w-5xl max-md:rounded-full max-md:shadow-2xl md:community-feed-guest-header md:w-full md:max-w-none md:rounded-none md:border-x-0 md:shadow-md"
                : "community-feed-guest-header relative z-auto mb-4 w-full max-w-none rounded-none border-x-0 shadow-md"
              : scrollWithPage
                ? "relative z-auto mx-auto mb-4 w-full max-w-5xl rounded-full shadow-2xl"
                : fixedOnMobile || !mobileMatchLanding
                  ? "fixed top-4 left-1/2 z-50 w-[92%] max-w-5xl -translate-x-1/2 rounded-full shadow-2xl md:top-6"
                  : "max-md:relative max-md:z-auto max-md:mx-auto max-md:mb-4 max-md:w-[92%] max-md:max-w-5xl max-md:rounded-full max-md:shadow-2xl md:fixed md:top-6 md:left-1/2 md:-translate-x-1/2 md:z-50 md:w-[92%] md:max-w-5xl md:rounded-full md:shadow-2xl"),
          className,
        )}
      >
        <div className="relative flex w-full items-center justify-between gap-2 md:gap-3">
          <div className="flex min-w-0 items-center justify-start gap-2 sm:gap-3 md:gap-3">
            {onDesktopSidebarToggle ? (
              <button
                type="button"
                onClick={onDesktopSidebarToggle}
                className={cn(
                  "hidden h-10 w-16 shrink-0 items-center justify-center rounded-2xl transition-colors md:inline-flex",
                  menuIconClass,
                  desktopSidebarOpen && "bg-zinc-200/70 dark:bg-zinc-800",
                )}
                aria-label={desktopSidebarOpen ? "Collapse menu" : "Open menu"}
                aria-expanded={desktopSidebarOpen}
              >
                {desktopSidebarOpen ? (
                  <X className="h-7 w-7" strokeWidth={2.2} />
                ) : (
                  <Menu className="h-7 w-7" strokeWidth={2.2} />
                )}
              </button>
            ) : null}
            {profile?.is_admin ? (
              <AdminHeaderMenuButton
                className={cn(
                  "h-10 w-10 rounded-xl",
                  menuIconClass,
                  "md:inline-flex",
                )}
                iconClassName="h-6 w-6"
              />
            ) : null}
            {mobileMenuButton}
            {!user ? (
              <div ref={desktopGuestMenuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setDesktopGuestMenuOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={desktopGuestMenuOpen}
                  aria-label={t("common.menu", { defaultValue: "Menu" })}
                  className={cn(
                    "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all",
                    desktopGuestMenuOpen
                      ? "border-orange-400 bg-orange-50 text-orange-600 ring-2 ring-orange-500/20 dark:border-orange-500/60 dark:bg-orange-500/15 dark:text-orange-400"
                      : isFeedChrome || isMutedChrome || heroOverlay
                        ? "border-zinc-200/90 bg-white/90 text-zinc-800 shadow-2xs hover:bg-white dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                        : "border-white/25 bg-white/10 text-white hover:bg-white/20",
                  )}
                >
                  {desktopGuestMenuOpen ? (
                    <X className="h-5 w-5" strokeWidth={2.2} />
                  ) : (
                    <Menu className="h-5 w-5" strokeWidth={2.2} />
                  )}
                </button>
                {desktopGuestMenuOpen ? (
                  <div
                    role="menu"
                    className="origin-top-left animate-in fade-in zoom-in-95 duration-150 absolute start-0 top-full z-[130] mt-2 max-h-[calc(100dvh-5.5rem)] w-[21rem] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200/90 bg-white/95 p-2.5 shadow-2xl backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-white/10 dark:bg-zinc-900/95"
                  >
                    {!hideThemeToggle ? (
                      <div className="mb-1.5 flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/80 px-3 py-2 dark:border-white/10 dark:bg-white/[0.04]">
                        <span className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                          {isDarkTheme ? (
                            <Moon className="h-3.5 w-3.5 text-orange-500" />
                          ) : (
                            <Sun className="h-3.5 w-3.5 text-orange-500" />
                          )}
                          <span>
                            {isDarkTheme
                              ? t("profile.darkMode", { defaultValue: "Dark mode" })
                              : t("profile.lightMode", { defaultValue: "Light mode" })}
                          </span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isDarkTheme}
                          aria-label={isDarkTheme ? "Switch to light mode" : "Switch to dark mode"}
                          onClick={toggleTheme}
                          className={cn(
                            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
                            isDarkTheme
                              ? "border-orange-500 bg-orange-500"
                              : "border-zinc-300 bg-zinc-200",
                          )}
                        >
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200",
                              isDarkTheme ? "translate-x-5" : "translate-x-0.5",
                            )}
                          >
                            {isDarkTheme ? (
                              <Moon className="h-3 w-3 text-orange-500" />
                            ) : (
                              <Sun className="h-3 w-3 text-amber-500" />
                            )}
                          </span>
                        </button>
                      </div>
                    ) : null}
                    <Link
                      to="/"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <Home className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("siteNav.home")}</span>
                    </Link>
                    <Link
                      to="/client/helpers"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <Users className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("nav.findHelpers", "Find helpers")}</span>
                    </Link>
                    <Link
                      to="/searchpage"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <HeartHandshake className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("discoverHome.search.browseOffers", { defaultValue: "Browse offers" })}</span>
                    </Link>
                    <Link
                      to="/browse-requests"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <HeartHandshake className="h-6 w-6 shrink-0 text-emerald-500" strokeWidth={1.85} />
                      <span>{t("discoverHome.search.browseRequests", { defaultValue: "Browse requests" })}</span>
                    </Link>
                    <Link
                      to="/about"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <Users className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("siteNav.aboutUs")}</span>
                    </Link>
                    {!hidePostFeedLink ? (
                      <Link
                        to={COMMUNITY_FEED_PATH}
                        onClick={() => setDesktopGuestMenuOpen(false)}
                        className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                      >
                        <GalleryHorizontal className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                        <span>{t("siteNav.postFeed")}</span>
                      </Link>
                    ) : null}
                    <Link
                      to="/stories"
                      onClick={() => setDesktopGuestMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <Newspaper className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("siteNav.newsletter")}</span>
                    </Link>
                    {!hideContactAndLegal ? (
                      <>
                        <Link
                          to="/contact"
                          onClick={() => setDesktopGuestMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                        >
                          <MessageCircle className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                          <span>{t("siteNav.contact")}</span>
                        </Link>
                        <Link
                          to="/terms"
                          onClick={() => setDesktopGuestMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                        >
                          <Scale className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                          <span>{t("siteNav.legalHub")}</span>
                        </Link>
                      </>
                    ) : null}
                    <div className="my-2 h-px bg-zinc-200/80 dark:bg-white/10" />
                    <p className="px-3.5 pb-1.5 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      {t("discoverHome.categoriesTitle", { defaultValue: "Categories" })}
                    </p>
                    <HeaderCategoryMenus
                      mode="hire"
                      vertical
                      portalSideMenu
                      onActionDone={() => setDesktopGuestMenuOpen(false)}
                    />
                    {!hideLoginCta && !hideSignInCta ? (
                      <>
                        <div className="my-2 h-px bg-zinc-200/80 dark:bg-white/10" />
                        <div className="px-2.5 py-1.5">
                          <p className="mb-2.5 text-[13px] leading-snug text-zinc-600 dark:text-zinc-300">
                            {t("siteNav.signInPrompt", {
                              defaultValue: "Sign in to post requests, message helpers, and save favorites.",
                            })}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDesktopGuestMenuOpen(false);
                                navigate("/login");
                              }}
                              className="inline-flex items-center gap-2 rounded-full border border-orange-500/80 bg-transparent px-4 py-1.5 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-500/10 dark:border-orange-400/70 dark:text-orange-400 dark:hover:bg-orange-400/10"
                            >
                              <UserCircle2 className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
                              <span>{t("siteNav.signIn")}</span>
                            </button>
                            {!hideRegisterCta ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDesktopGuestMenuOpen(false);
                                  navigate("/onboarding");
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-orange-600"
                              >
                                <User className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                <span>{t("siteNav.register")}</span>
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
            {!isLandingGlass && !hideBrand ? (
              onBrandClick ? (
                <button
                  type="button"
                  onClick={onBrandClick}
                  className={cn(
                    "shrink-0 items-center rounded-lg transition-opacity hover:opacity-90 active:scale-[0.99]",
                    hideBrandMobile ? "hidden md:flex" : "flex",
                    overlayOnHero && "max-md:hidden",
                  )}
                  aria-label={t("whatIsTebnu.title")}
                >
                  {headerBrandMark}
                </button>
              ) : (
                <Link
                  to="/"
                  className={cn(
                    "shrink-0 items-center",
                    hideBrandMobile ? "hidden md:flex" : "flex",
                    overlayOnHero && "max-md:hidden",
                  )}
                  aria-label="Tebnu home"
                >
                  {headerBrandMark}
                </Link>
              )
            ) : null}
            {!hideBackButton ? (
              <>
                <button
                  type="button"
                  onClick={goBack}
                  className={cn("hidden md:inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-black transition-colors border active:scale-[0.99]", backBtnClass)}
                  aria-label="Go back"
                >
                  <HeaderBackChevron className="opacity-95" />
                  Back
                </button>
                {!hideMobileBack ? (
                  <button
                    type="button"
                    onClick={goBack}
                    className={cn("md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors border active:scale-[0.99]", backBtnClass)}
                    aria-label="Go back"
                  >
                    <HeaderBackChevron className="opacity-95" />
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          {mobileSearch && (heroOverlay || isFeedChrome) ? (
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label={t("common.search", { defaultValue: "Search" })}
              className="mx-1 flex h-9 w-[min(12.5rem,42vw)] shrink-0 items-center justify-between gap-2 rounded-full border border-zinc-300/90 bg-transparent pe-1.5 ps-3 text-start text-[13px] font-medium text-zinc-600 transition-colors hover:border-orange-400/80 hover:bg-black/[0.025] hover:text-zinc-900 dark:border-white/20 dark:bg-transparent dark:text-zinc-300 dark:hover:border-orange-400/60 dark:hover:bg-white/[0.04] dark:hover:text-white md:hidden"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-orange-500" strokeWidth={2.2} />
                <span className="truncate">
                  {t("common.search", { defaultValue: "Search" })}
                </span>
              </span>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-300/80 bg-transparent text-zinc-600 dark:border-white/20 dark:text-zinc-300" aria-hidden>
                +
              </span>
            </button>
          ) : null}

          <div
            className={cn(
              "relative hidden min-w-0 flex-1 items-center justify-center gap-2 md:flex md:gap-8",
              !isLandingGlass && !centerContent && user && "md:justify-start md:pl-2",
              (homeLinkRight && !user) && "md:justify-center md:pl-0",
            )}
          >
            {centerContent ? (
              <div
                className={cn(
                  "pointer-events-none absolute inset-x-0 top-1/2 z-[2] hidden justify-center px-2 md:flex",
                  "transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  headerSearchOpen
                    ? "md:hidden"
                    : hideDesktopNavLinks
                      ? "-translate-y-1/2 opacity-100"
                      : "-translate-y-[38%] opacity-0",
                )}
              >
                <div
                  className={cn(
                    "min-w-0 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                    hideDesktopNavLinks ? "pointer-events-auto" : "pointer-events-none",
                  )}
                >
                  {centerContent}
                </div>
              </div>
            ) : null}
            {centerContent && user ? null : user ? (
              <div className="flex min-w-0 items-center gap-4 md:gap-8">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className={cn("h-9 w-9 flex-shrink-0 border", signedInAvatarBorderClass)}>
                    <AvatarImage src={profile?.photo_url || undefined} alt="" />
                    <AvatarFallback className={cn("text-xs font-bold", signedInAvatarFallbackClass)}>
                      {profile?.full_name
                        ?.split(" ")
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()
                        .slice(0, 2) || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <span className={cn("truncate text-sm font-bold", signedInInkClass)}>
                    Hi, {profile?.full_name?.split(" ")[0] || "User"}
                  </span>
                </div>
                <div className={cn("hidden shrink-0 items-center gap-6 md:flex lg:gap-8", headerSearchOpen && "md:hidden", signedInInkClass)}>
                  <Link to="/about" className={navTabClass("/about")}>
                    {t("siteNav.aboutUs")}
                  </Link>
                  {hideContactAndLegal ? null : (
                    <>
                      <Link to="/contact" className={navTabClass("/contact")}>
                        {t("siteNav.contact")}
                      </Link>
                      <Link to="/terms" className={dynamicNavLinkClass}>
                        {t("siteNav.legalHub")}
                      </Link>
                    </>
                  )}
                  {postFeedLinkDesktop}
                  <Link
                    to="/stories"
                    className={cn(
                      dynamicNavLinkClass,
                      (pathname === "/stories" ||
                        pathname.startsWith("/stories/")) &&
                        activeTabClass,
                    )}
                  >
                    {t("siteNav.newsletter")}
                  </Link>
                </div>
              </div>
            ) : null}
            <HeaderSearchToggle
              compactBar
              compactBarPlaceholder={t("common.search", { defaultValue: "Search..." })}
              open={headerSearchOpen}
              onOpenChange={setHeaderSearchOpen}
              className="hidden w-full justify-center md:flex"
              fieldClassName={
                headerSearchOpen ? "w-[min(36rem,calc(100vw-24rem))]" : undefined
              }
              inputClassName="h-10 rounded-full border border-orange-200/80 bg-white/95 text-zinc-900 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.12)] ring-2 ring-orange-500/15 focus:bg-white focus:ring-orange-500/35 dark:border-orange-500/30 dark:bg-zinc-900 dark:focus:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 md:gap-4">
            {mobileSearch && !heroOverlay && !isFeedChrome ? (
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                aria-label={t("common.search", { defaultValue: "Search" })}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full transition-colors md:hidden",
                  isFeedChrome || isMutedChrome
                    ? "text-zinc-800 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
                    : "text-white hover:bg-white/15",
                )}
              >
                <Search className="h-5 w-5" strokeWidth={2.25} />
              </button>
            ) : null}
            <LanguageSwitcher
              variant="compact"
              className="hidden md:block"
              triggerClassName={cn(
                heroOverlay
                  ? cn(
                      landingHeaderInkClass,
                      "hover:bg-black/5 hover:text-zinc-950 dark:hover:bg-white/10 dark:hover:text-white",
                      heroWhiteInk &&
                        "md:text-white md:hover:bg-white/15 md:hover:text-white",
                    )
                  : isFeedChrome || variant === "glassy"
                    ? "text-zinc-800 hover:bg-black/5 hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-white/10"
                    : "text-white hover:bg-white/15 hover:text-white",
              )}
            />
            {hideThemeToggle ? null : (
              <button
                type="button"
                role="switch"
                aria-checked={isDarkTheme}
                onClick={toggleTheme}
                className={cn(
                  "hidden h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors md:inline-flex",
                  heroOverlay
                    ? cn(
                        landingHeaderInkClass,
                        "hover:bg-black/5 hover:text-zinc-950 dark:hover:bg-white/10 dark:hover:text-white",
                        heroWhiteInk && "md:text-white md:hover:bg-white/15",
                      )
                    : overlayOnHero
                      ? cn(overlayGlassIconClass, "max-md:h-11 max-md:w-11")
                      : isFeedChrome || variant === "glassy"
                        ? "text-zinc-800 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
                        : "text-white hover:bg-white/15",
                )}
                aria-label={isDarkTheme ? "Switch to light mode" : "Switch to dark mode"}
                title={isDarkTheme ? "Dark mode" : "Light mode"}
              >
                {isDarkTheme ? (
                  <Sun className="h-5 w-5" strokeWidth={2.25} aria-hidden />
                ) : (
                  <Moon className="h-5 w-5" strokeWidth={2.25} aria-hidden />
                )}
              </button>
            )}
            {homeLinkRight && !user ? (
              <>
                <Link
                  to="/"
                  className={cn("hidden md:inline-flex rounded-full px-4 py-2 text-sm font-bold transition-colors", signInBtnClass)}
                >
                  {t("siteNav.home")}
                </Link>
                <Link
                  to="/"
                  className={cn("md:hidden inline-flex px-2 py-2 text-sm font-bold", isMutedChrome ? "text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white" : "text-white hover:text-white/90")}
                >
                  {t("siteNav.home")}
                </Link>
              </>
            ) : null}
            {!hideLoginCta && !user ? (
              <>
              {heroOverlay || isFeedChrome ? (
                <div className="flex items-center gap-1.5 md:gap-2">
                  {hideSignInCta ? null : (
                    <button
                      type="button"
                      onClick={() => navigate("/login")}
                      className="hidden h-9 items-center gap-1.5 rounded-full border border-orange-600 bg-transparent px-3.5 text-sm font-bold text-orange-700 transition-colors hover:border-orange-700 hover:bg-orange-700 hover:text-white dark:border-orange-400 dark:text-orange-400 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white md:inline-flex md:h-10 md:px-4"
                    >
                      <UserCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                      <span>{t("siteNav.signIn")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate("/onboarding")}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border border-orange-600 bg-transparent px-3.5 text-sm font-bold text-orange-700 transition-colors hover:border-orange-700 hover:bg-orange-700 hover:text-white dark:border-orange-400 dark:text-orange-400 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white md:h-10 md:px-4",
                      hideRegisterCta && "md:hidden",
                    )}
                  >
                    <User className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                    <span>{t("siteNav.register")}</span>
                  </button>
                </div>
              ) : null}
              <div className={cn("flex items-center gap-1.5 md:gap-2", (heroOverlay || isFeedChrome) && "hidden")}>
                {hideSignInCta ? null : (
                <Button
                  variant="outline"
                  onClick={() => navigate("/login")}
                  className={cn(
                    "hidden items-center gap-1.5 rounded-full border border-orange-600 bg-transparent px-3.5 text-sm font-bold text-orange-700 shadow-none transition-colors hover:border-orange-700 hover:bg-orange-700 hover:text-white dark:border-orange-400 dark:text-orange-400 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white md:inline-flex md:px-4",
                    overlayOnHero && "max-md:hidden",
                  )}
                >
                  <UserCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                  <span>{t("siteNav.signIn")}</span>
                </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => navigate("/onboarding")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border border-orange-600 bg-transparent px-3.5 text-sm font-bold text-orange-700 shadow-none transition-colors hover:border-orange-700 hover:bg-orange-700 hover:text-white dark:border-orange-400 dark:text-orange-400 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white md:px-4",
                    overlayOnHero && "max-md:hidden",
                  )}
                >
                  <User className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                  <span>{t("siteNav.register")}</span>
                </Button>
              </div>
              </>
            ) : user ? (
              <div
                className={cn(
                  "hidden items-center gap-6 border-l pl-6 md:flex",
                  signedInDividerClass,
                  signedInInkClass,
                )}
              >
                <Link
                  to={dashboardPath}
                  className={cn(
                    "flex items-center gap-1.5 text-sm font-bold transition-colors",
                    signedInMutedHoverClass,
                  )}
                >
                  <Home className="w-4 h-4" /> Dashboard
                </Link>
              </div>
            ) : null}
            {user ? (
              <button
                type="button"
                onClick={() => navigate(dashboardPath)}
                className={cn("p-2 transition-colors md:hidden", signedInInkClass)}
              >
                <Home className="w-6 h-6" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {isMenuOpen && (
        <div
          className="fixed inset-0 z-[60] md:hidden"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            aria-label={t("common.close")}
            onClick={() => setIsMenuOpen(false)}
          />
          <div
            ref={menuPanelRef}
            className="absolute inset-y-0 left-0 flex h-[100dvh] w-full flex-col overflow-y-auto bg-white px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] text-start shadow-2xl animate-in slide-in-from-left duration-300 dark:bg-zinc-900"
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsMenuOpen(false)}
                className="-ms-2 inline-flex h-11 w-11 items-center justify-center border-0 bg-transparent p-0 text-slate-900 shadow-none outline-none ring-0 dark:text-zinc-100"
                aria-label={t("common.close")}
              >
                <X className="h-7 w-7" strokeWidth={2.25} />
              </button>
              <div className="flex items-center gap-2">
                <LanguageSwitcher
                  variant="compact"
                  triggerClassName="px-2 py-1 text-sm font-black text-slate-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="mb-5 flex items-center justify-between rounded-2xl border border-zinc-200/80 bg-zinc-50/90 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
              <span className="flex items-center gap-3 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                {isDarkTheme ? (
                  <Moon className="h-5 w-5 text-orange-500" />
                ) : (
                  <Sun className="h-5 w-5 text-orange-500" />
                )}
                <span>
                  {isDarkTheme
                    ? t("profile.darkMode", { defaultValue: "Dark mode" })
                    : t("profile.lightMode", { defaultValue: "Light mode" })}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isDarkTheme}
                aria-label={isDarkTheme ? "Switch to light mode" : "Switch to dark mode"}
                onClick={toggleTheme}
                className={cn(
                  "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
                  isDarkTheme
                    ? "border-orange-500 bg-orange-500"
                    : "border-zinc-300 bg-zinc-200",
                )}
              >
                <span
                  className={cn(
                    "inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200",
                    isDarkTheme ? "translate-x-6" : "translate-x-1",
                  )}
                >
                  {isDarkTheme ? (
                    <Moon className="h-3 w-3 text-orange-500" />
                  ) : (
                    <Sun className="h-3 w-3 text-amber-500" />
                  )}
                </span>
              </button>
            </div>
            <div className="flex flex-col items-start gap-6">
              <Link
                to="/"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <Home className="w-6 h-6 text-primary" /> {t("siteNav.home")}
              </Link>
              <Link
                to="/client/helpers"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <Users className="w-6 h-6 text-primary" /> {t("nav.findHelpers", "Find helpers")}
              </Link>
              <Link
                to="/searchpage"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <HeartHandshake className="w-6 h-6 text-primary" />{" "}
                {t("discoverHome.search.browseOffers", { defaultValue: "Browse offers" })}
              </Link>
              <Link
                to="/browse-requests"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <HeartHandshake className="w-6 h-6 text-emerald-500" />{" "}
                {t("discoverHome.search.browseRequests", { defaultValue: "Browse requests" })}
              </Link>
              {postFeedLinkMobile}
              <Link
                to="/stories"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <Newspaper className="w-6 h-6 text-primary" />{" "}
                {t("siteNav.newsletter")}
              </Link>
              <Link
                to="/about"
                className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                onClick={() => setIsMenuOpen(false)}
              >
                <Users className="w-6 h-6 text-primary" /> {t("siteNav.aboutUs")}
              </Link>
              {hideContactAndLegal ? null : (
                <>
                  <Link
                    to="/contact"
                    className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    <MessageCircle className="w-6 h-6 text-primary" /> {t("siteNav.contact")}
                  </Link>
                  <Link
                    to="/terms"
                    className="flex items-center gap-4 text-xl font-black text-slate-900 dark:text-zinc-100"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    <Scale className="w-6 h-6 text-primary" /> {t("siteNav.legalHub")}
                  </Link>
                </>
              )}
              {(user || !hideLoginCta) && (
                <>
                  <div className="my-2 h-px bg-slate-100 dark:bg-zinc-800" />
                  {user ? (
                    <Button
                      onClick={() => {
                        setIsMenuOpen(false);
                        navigate(dashboardPath);
                      }}
                      className="w-full h-14 rounded-2xl bg-primary text-white font-bold text-lg"
                    >
                      Dashboard
                    </Button>
                  ) : (
                    <div className="w-full py-1">
                      <p className="mb-3 text-sm leading-snug text-zinc-600 dark:text-zinc-300">
                        {t("siteNav.signInPrompt", {
                          defaultValue: "Sign in to post requests, message helpers, and save favorites.",
                        })}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {hideSignInCta ? null : (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMenuOpen(false);
                              navigate("/login");
                            }}
                            className="inline-flex items-center gap-2 rounded-full border border-orange-500/80 bg-transparent px-5 py-2.5 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-500/10 dark:border-orange-400/70 dark:text-orange-400 dark:hover:bg-orange-400/10"
                          >
                            <UserCircle2 className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
                            <span>{t("siteNav.signIn")}</span>
                          </button>
                        )}
                        {!hideRegisterCta ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMenuOpen(false);
                              navigate("/onboarding");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-600"
                          >
                            <User className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                            <span>{t("siteNav.register")}</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsMenuOpen(false)}
              className="mt-8 w-full py-4 font-bold text-slate-400 dark:text-zinc-500"
            >
              {t("common.close")}
            </button>
          </div>
        </div>
      )}
      {mobileSearch ? (
        <MobileSmartSearchOverlay
          open={mobileSearchOpen}
          onClose={() => setMobileSearchOpen(false)}
        />
      ) : null}
    </>
  );
}
