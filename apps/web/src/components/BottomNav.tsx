import {
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useKycGate } from "@/context/KycGateContext";
import { useUnreadCounts } from "@/hooks/useUnreadCounts";
import { useMyListingsActivityDots } from "@/hooks/useMyListingsActivityDots";
import { markMyListingsSeen } from "@/lib/myListingsActivity";
import { HeaderBackChevron } from "@/components/HeaderBackChevron";
import {
  badgeCountForJobsTab,
  useJobsTabCounts,
} from "@/hooks/useJobsTabCounts";
import {
  HeartHandshake,
  HelpingHand,
  Home,
  MessageCircle,
  Bell,
  Bot,
  ChevronDown,
  ChevronRight,
  LogOut,
  Pencil,
  Search,
  Settings,
  Plus,
  X,
  ClipboardList,
  Zap,
  UsersRound,
  User,
  UserCircle2,
  Radio,
  PenSquare,
  AlertCircle,
  Sun,
  Moon,
  Menu,
  GalleryHorizontal,
  ArrowUpRight,
} from "lucide-react";
import { UserSearch } from "@/components/UserSearch";
import { CLIENT_HELPERS_PAGE_PATH } from "@/lib/clientAppPaths";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { NotificationsModal } from "@/components/NotificationsModal";
import { LiveTimer } from "@/components/LiveTimer";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HeaderSearchToggle } from "@/components/header/HeaderSearchToggle";
import { HeaderCategoryMenus } from "@/components/header/HeaderCategoryMenus";
import { MobileSmartSearchOverlay } from "./MobileSmartSearchOverlay";
import {
  FREELANCER_JOBS_TABS,
  CLIENT_JOBS_TABS,
} from "@/components/jobs/jobsTabConfig";
import { buildJobsUrl } from "@/components/jobs/jobsPerspective";
import { CommunityPostsCategoryNativeSelect } from "@/components/community/CommunityPostsCategoryNativeSelect";
import { ALL_HELP_CATEGORY_ID } from "@/lib/serviceCategories";
import { useReportIssue } from "@/context/ReportIssueContext";
import {
  BottomNavFeedIcon,
  BottomNavHomeIcon,
  BottomNavMessagesTabIcon,
  BottomNavProfileIcon,
} from "@/components/nav/BottomNavTabGlyphs";
import { supabase } from "@/lib/supabase";
import { personInitials } from "@/lib/personInitials";
import { isFreelancerInActive24hLiveWindow } from "@/lib/freelancerLiveWindow";
import { GlobalFeedMobileTebnuMenu } from "@/components/community/GlobalFeedMobileTebnuMenu";
import { DiscoverHomeModeSegmentedControl } from "@/components/discover/DiscoverHomeModeSegmentedControl";
import {
  CREATE_GUIDE_ATTR,
  CreateActionButton,
} from "@/components/nav/CreateActionButton";
import {
  readDiscoverHomeIntent,
  subscribeDiscoverHomeIntent,
  writeDiscoverHomeIntent,
} from "@/lib/discoverHomeIntent";
import { subscribeMatchSearchChromeVisible } from "@/lib/matchSearchHeaderState";
import { subscribeDiscoverHomeOverlay } from "@/lib/discoverHomeOverlayState";
import { registerMobileSmartSearchOpener } from "@/lib/mobileSmartSearchBridge";
import { registerOfferComposeOpener } from "@/lib/offerComposeBridge";
import { subscribeCommunityFeedOverlay } from "@/lib/communityFeedOverlayState";
import {
  publicProfileHeaderGlassIconBtnClass,
  signedInAppHeaderBgClass,
  signedInHeaderIconBtnClass,
} from "@/lib/discoverHomeHeaderChrome";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { LandingSignupDialog } from "@/components/landing/LandingSignupPopup";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import { useDesktopSidePanel } from "@/context/DesktopSidePanelContext";
import { isDesktopSidePanelExcludedRoute } from "@/components/nav/DesktopSidePanel";
import { AdminHeaderMenuButton } from "@/components/nav/AdminHeaderMenuButton";
import { PostOverflowMenuIcon } from "@/components/profile/PostOwnerActionsMenu";
import { useAuthenticatedShellLayout } from "@/hooks/useAuthenticatedShellLayout";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/data/keys";
import {
  ComposeModal,
  type ProfileSnippet,
} from "@/components/profile/ProfilePostsFeed";
import {
  GLOBAL_POSTS_PATH,
  globalProfilePostFeedPath,
  isolatedOfferPostPath,
} from "@/lib/profilePostShare";
import { warmProfilePostDetail } from "@/lib/warmProfilePostDetail";

/** Tab icons: outline when inactive, filled when active. */
function bottomNavTabGlyphClass(isActive: boolean) {
  return cn(
    "bottom-nav-mobile-tab-glyph relative z-[1] h-7 w-7 shrink-0 md:h-7 md:w-7",
    isActive
      ? "fill-current stroke-none text-zinc-950 dark:text-white"
      : "fill-none stroke-[1.85] text-zinc-950/78 dark:text-white/75",
  );
}

/** Fixed full-width bar flush to the viewport bottom; safe area pads inside the shell. */
const mobileNavPortalClass =
  "fixed bottom-0 left-0 right-0 z-[125] pointer-events-none overflow-visible md:hidden";

const mobileNavShellClass = cn(
  "bottom-nav-mobile-shell bottom-nav-mobile-shell--flat pointer-events-auto mx-auto w-full max-w-none",
  "md:max-w-md md:rounded-2xl md:w-auto",
);

const mobileNavItemsRowClass = cn(
  "bottom-nav-mobile-items-row flex w-full items-center justify-evenly gap-0 overflow-visible px-0 py-0",
  "md:mx-0 md:w-full md:max-w-none md:justify-between md:px-6 md:py-2 md:pb-2 lg:px-8 xl:px-12",
);

const mobileNavGlowLayer = (
  <div className="bottom-nav-mobile-glow" aria-hidden />
);

const mobileNavReadableLayer = (
  <div className="bottom-nav-mobile-readable-layer" aria-hidden />
);

const mobileTabTouchClass =
  "relative flex h-14 w-14 shrink-0 items-center justify-center md:h-[48px] md:w-[48px]";

const mobileTabLinkClass =
  "group relative flex min-w-0 flex-1 flex-col items-center justify-center px-0 py-0 transition-colors duration-150";

const plusButtonClassName = cn(
  "bottom-nav-plus-button relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
  "bg-slate-900/[0.12] text-zinc-950 transition-[opacity,transform] hover:opacity-90 active:scale-95",
  "dark:bg-white/[0.18] dark:text-white",
  "outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-white/30",
);

function MobileTabItem({
  children,
  iconClassName,
}: {
  active?: boolean;
  /** Kept for call-site clarity; labels are icon-only on mobile. */
  label?: string;
  children: ReactNode;
  iconClassName?: string;
}) {
  return (
    <div className="bottom-nav-mobile-tab-inner relative z-[2] flex w-full flex-col items-center justify-center px-0 py-0 transition-[padding] md:py-0">
      <div
        className={cn(
          "bottom-nav-mobile-icon-slot relative flex h-8 w-full shrink-0 items-center justify-center overflow-visible md:h-7",
          iconClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** App menu — job tab counts: dark frosted glass (light) / light frosted glass (dark). */
const appMenuJobsCountBadgeClassName = cn(
  "shrink-0 min-w-[1.75rem] justify-center rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums",
  "border-white/20 bg-black/50 text-white shadow-sm backdrop-blur-md ring-1 ring-inset ring-white/10",
  "dark:border-white/35 dark:bg-white/35 dark:text-zinc-950 dark:shadow-md dark:backdrop-blur-md dark:ring-white/25",
);

const plusMenuPanelClassName = cn(
  "bottom-nav-plus-menu-panel pointer-events-auto fixed bottom-[var(--app-plus-menu-bottom,calc(5.25rem+max(0.5rem,env(safe-area-inset-bottom,0px))))] left-1/2 z-[150] -translate-x-1/2",
  "w-[min(20.5rem,calc(100vw-2rem))] rounded-[1.5rem] outline-none",
  "shadow-[0_18px_44px_hsl(0_0%_0%_/0.16)] dark:shadow-[0_22px_52px_hsl(0_0%_0%_/0.52)]",
  "animate-in fade-in slide-in-from-bottom-3 zoom-in-95 duration-200",
  "md:bottom-[68px] md:w-[17rem]",
);

const plusMenuItemsClassName = "relative z-[2] flex flex-col gap-1.5 p-2 md:gap-1 md:p-1.5";

const plusMenuItemClassName = cn(
  "flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left",
  "text-[15px] font-bold leading-none tracking-tight text-zinc-800",
  "transition-[background,transform,color] duration-150",
  "hover:bg-zinc-900/[0.05] active:scale-[0.985] active:bg-zinc-900/[0.08]",
  "dark:text-zinc-100 dark:hover:bg-white/[0.07] dark:active:bg-white/[0.1]",
  "md:gap-2.5 md:px-3 md:py-2 md:text-[13px] md:font-medium",
);

const plusMenuIconWrapClassName = cn(
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
  "bg-zinc-900/[0.06] shadow-[inset_0_1px_0_hsl(0_0%_100%_/0.35)]",
  "dark:bg-white/[0.1] dark:shadow-[inset_0_1px_0_hsl(0_0%_100%_/0.08)]",
  "md:h-9 md:w-9",
);

const plusMenuIconClassName = "h-5 w-5 text-zinc-600 dark:text-zinc-300 md:h-[1.125rem] md:w-[1.125rem]";
const plusMenuChevronClassName = "ms-auto h-4 w-4 shrink-0 rtl-flip-icon opacity-70 md:h-3.5 md:w-3.5";

export function BottomNav() {
  const { profile, loading, user, signOut } = useAuth();
  const { guardKycAction } = useKycGate();
  const location = useLocation();
  const navigate = useNavigate();
  const [jobsSearchParams] = useSearchParams();
  const { t } = useTranslation();
  const { collapsed: desktopSidePanelCollapsed } = useDesktopSidePanel();
  const { activityInboxCount, unreadMessages } = useUnreadCounts();
  const listingActivityDots = useMyListingsActivityDots();
  const jobsTabCounts = useJobsTabCounts(user);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [desktopAppMenuOpen, setDesktopAppMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [appMenuHelpOthersOpen, setAppMenuHelpOthersOpen] = useState(false);
  const [appMenuNeedHelpOpen, setAppMenuNeedHelpOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [guestSignupOpen, setGuestSignupOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeInitialPostTypeId, setComposeInitialPostTypeId] = useState<string | null>(null);
  const [composeInitialCategory, setComposeInitialCategory] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [adminAccountMenuOpen, setAdminAccountMenuOpen] = useState(false);
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [mobileHomeMenuOpen, setMobileHomeMenuOpen] = useState(false);
  const [guestDesktopMenuOpen, setGuestDesktopMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const guestDesktopMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!guestDesktopMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-header-category-portal-menu]")) {
        return;
      }
      if (guestDesktopMenuRef.current && !guestDesktopMenuRef.current.contains(e.target as Node)) {
        setGuestDesktopMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGuestDesktopMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [guestDesktopMenuOpen]);
  const adminAccountMenuRef = useRef<HTMLDivElement>(null);
  const brandMenuRef = useRef<HTMLDivElement>(null);
  const mobileHomeMenuRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const plusMenuPanelRef = useRef<HTMLDivElement>(null);
  const plusButtonRef = useRef<HTMLButtonElement>(null);
  const desktopCreateRef = useRef<HTMLDivElement>(null);
  const { openReportModal } = useReportIssue();
  const previousPathnameRef = useRef(location.pathname);
  const viewerId = profile?.id ?? user?.id ?? null;
  const [freelancerLiveUntil, setFreelancerLiveUntil] = useState<string | null>(
    null,
  );
  const profilePath =
    profile?.role === "freelancer"
      ? "/freelancer/profile"
      : profile?.role === "client"
        ? "/client/profile"
        : "/dashboard";

  const pathnameNorm = location.pathname.replace(/\/$/, "") || "/";
  const isAdminPage = pathnameNorm === "/admin" || pathnameNorm.startsWith("/admin/");
  const {
    isTablet,
    isMdUp,
    showBottomTabs,
    tabletChatDock,
  } = useAuthenticatedShellLayout({
    pathname: pathnameNorm,
    search: location.search,
    isAdmin: isAdminPage,
  });
  const isDiscoverHome =
    pathnameNorm === "/client/home" || pathnameNorm === "/freelancer/home";
  const isCommunityFeedPage = pathnameNorm === "/community/feed";
  const publicProfileRouteMatch = pathnameNorm.match(/^\/profile\/([^/]+)$/);
  const viewedPublicProfileUserId = publicProfileRouteMatch?.[1] ?? null;
  const isOwnPublicProfilePage =
    !!viewerId && viewedPublicProfileUserId === viewerId;
  const isPublicProfilePage = Boolean(publicProfileRouteMatch);
  /** Discover home: header CTAs stay fixed — no scroll-hide chrome. */
  const discoverHomeFixedChrome = isDiscoverHome;
  /** Global community feed: compose on the left. */
  const showCommunityFeedHeaderLeft = isCommunityFeedPage && !!user;
  const [discoverHomeMode, setDiscoverHomeMode] = useState<
    "hire" | "work"
  >(() => readDiscoverHomeIntent("hire"));

  const [matchSearchChromeVisible, setMatchSearchChromeVisibleState] =
    useState(true);
  const [discoverHomeOverlayOpen, setDiscoverHomeOverlayOpen] = useState(false);
  const [communityFeedOverlayOpen, setCommunityFeedOverlayOpen] = useState(false);
  const receiveRequestsOn = profile?.is_available_for_jobs === true;
  const showFreelancerJobNav =
    profile?.role === "freelancer" ||
    (profile?.role === "client" && receiveRequestsOn);
  const isProfileHub =
    pathnameNorm === "/client/profile" ||
    pathnameNorm === "/freelancer/profile";
  const isProfileSubpage = /^\/(client|freelancer)\/profile\/.+/.test(
    pathnameNorm,
  );
  const profileBackTarget = isProfileHub
    ? pathnameNorm.startsWith("/freelancer")
      ? "/freelancer/home"
      : "/client/home"
    : isProfileSubpage
      ? pathnameNorm.startsWith("/freelancer")
        ? "/freelancer/profile"
        : "/client/profile"
      : null;
  const showProfileBack = profileBackTarget !== null;
  const isHelpersFindPage = pathnameNorm === "/client/helpers";
  const isFreelancerJobsMatch = pathnameNorm === "/freelancer/jobs/match";
  /** Find helpers / job match: mobile header on search screen only (cards view hides it). */
  const isMatchSearchRoute = isHelpersFindPage || isFreelancerJobsMatch;
  /** Create job + post availability: own hero — hide floating mobile header row */
  const hideMobileAppHeaderChrome =
    pathnameNorm === "/client/create" ||
    pathnameNorm === "/availability/post-now" ||
    pathnameNorm === "/messages" ||
    pathnameNorm.startsWith("/messages/") ||
    isHelpersFindPage ||
    (isFreelancerJobsMatch && !matchSearchChromeVisible);
  const isMessagesDesktopRoute =
    pathnameNorm === "/messages" || pathnameNorm.startsWith("/messages/");
  const hideDesktopAppHeader = false;
  const desktopBrandCollapsed =
    desktopSidePanelCollapsed || isMessagesDesktopRoute;
  /** Own availability, legacy /posts, and public board — category + back live in header */
  const isCommunityPostsFilterPage =
    pathnameNorm === "/availability" ||
    pathnameNorm === "/availability/post-now" ||
    pathnameNorm === "/posts" ||
    pathnameNorm === "/public/posts";
  /** Public board uses on-page category tabs — hide header dropdown */
  const isPublicPostsPage = pathnameNorm === "/public/posts";
  /** Availability + post-now: no category pill in header (category is chosen on-page). */
  const isAvailabilityHeaderPage =
    pathnameNorm === "/availability" ||
    pathnameNorm === "/availability/post-now";
  const showCommunityHeaderCategoryDropdown =
    isCommunityPostsFilterPage &&
    !isPublicPostsPage &&
    !isAvailabilityHeaderPage;
  const communityCategoryParam = jobsSearchParams.get("category");
  const communityHomeFallback =
    profile?.role === "freelancer"
      ? "/freelancer/home"
      : profile?.role === "client"
        ? "/client/home"
        : "/";
  const handleCommunityBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(communityHomeFallback);
    }
  };

  const headerBackHomeFallback =
    profile?.role === "freelancer"
      ? "/freelancer/home"
      : profile?.role === "client" || profile?.is_admin
        ? "/client/home"
        : "/";
  const showDesktopBrandChrome =
    !!user && !!profile && !isDesktopSidePanelExcludedRoute(pathnameNorm);

  /** Back on profile routes uses explicit targets; community uses history + fallback; elsewhere history or home. */
  const handleHeaderBack = () => {
    if (showProfileBack && profileBackTarget) {
      navigate(profileBackTarget);
      return;
    }
    if (isCommunityPostsFilterPage) {
      handleCommunityBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(headerBackHomeFallback);
  };

  const composeAuthorProfile: ProfileSnippet = user
    ? {
      id: user.id,
      full_name: profile?.full_name ?? null,
      photo_url: profile?.photo_url ?? null,
    }
    : {
      id: "guest",
      full_name: t("auth.guestName", "Guest"),
      photo_url: null,
    };

  const openSharePostCompose = () => {
    setPlusMenuOpen(false);
    if (!user) return;
    guardKycAction("share_post", () => {
      setComposeInitialPostTypeId(null);
      setComposeOpen(true);
    });
  };

  const openStartOfferCompose = () => {
    setPlusMenuOpen(false);
    if (!user) {
      setComposeInitialCategory(null);
      setComposeInitialPostTypeId("offer_service");
      setComposeOpen(true);
      return;
    }
    guardKycAction("share_post", () => {
      setComposeInitialCategory(null);
      setComposeInitialPostTypeId("offer_service");
      setComposeOpen(true);
    });
  };

  const handleCommunityFeedCompose = () => {
    openSharePostCompose();
  };

  const handleSharePostPosted = (postId?: string, postTypeId?: string) => {
    setComposeOpen(false);
    setComposeInitialPostTypeId(null);
    setComposeInitialCategory(null);
    void queryClient.invalidateQueries({
      queryKey: queryKeys.community,
      refetchType: "active",
    });
    if (postTypeId === "offer_service" && postId) {
      warmProfilePostDetail(queryClient, postId);
      navigate(isolatedOfferPostPath(postId));
      return;
    }
    const onFeed = location.pathname === GLOBAL_POSTS_PATH;
    if (onFeed) {
      if (!postId) return;
      const next = new URLSearchParams(location.search);
      next.delete("compose");
      next.set("post", postId);
      navigate({ pathname: GLOBAL_POSTS_PATH, search: next.toString() }, { replace: true });
      return;
    }
    navigate(postId ? globalProfilePostFeedPath(postId) : GLOBAL_POSTS_PATH);
  };

  const SharePostComposeModal = (
    <ComposeModal
      key={`${composeInitialPostTypeId ?? "community"}:${composeInitialCategory ?? ""}`}
      open={composeOpen}
      onClose={() => {
        setComposeOpen(false);
        setComposeInitialPostTypeId(null);
        setComposeInitialCategory(null);
      }}
      onPosted={handleSharePostPosted}
      authorProfile={composeAuthorProfile}
      initialPostTypeId={composeInitialPostTypeId}
      initialServiceCategory={composeInitialCategory}
    />
  );

  useEffect(() => {
    if (previousPathnameRef.current !== location.pathname) {
      setPlusMenuOpen(false);
      setComposeOpen(false);
      setComposeInitialPostTypeId(null);
      setComposeInitialCategory(null);
      previousPathnameRef.current = location.pathname;
    }
  }, [location.pathname]);

  useEffect(() => {
    return subscribeDiscoverHomeIntent(setDiscoverHomeMode);
  }, []);

  useEffect(() => {
    registerMobileSmartSearchOpener(() => setMobileSearchOpen(true));
    return () => registerMobileSmartSearchOpener(null);
  }, []);

  useEffect(() => {
    registerOfferComposeOpener((opts) => {
      setPlusMenuOpen(false);
      if (!user) {
        setComposeInitialCategory(opts?.category ?? null);
        setComposeInitialPostTypeId("offer_service");
        setComposeOpen(true);
        return;
      }
      guardKycAction("share_post", () => {
        setComposeInitialCategory(opts?.category ?? null);
        setComposeInitialPostTypeId("offer_service");
        setComposeOpen(true);
      });
    });
    return () => registerOfferComposeOpener(null);
  }, [user, guardKycAction]);

  useEffect(() => {
    if (isDiscoverHome) {
      setDiscoverHomeMode(readDiscoverHomeIntent(profile?.role === "freelancer" ? "work" : "hire"));
    }
  }, [isDiscoverHome, profile?.role]);

  useEffect(() => {
    if (!isMatchSearchRoute) {
      setMatchSearchChromeVisibleState(true);
      return;
    }
    return subscribeMatchSearchChromeVisible(setMatchSearchChromeVisibleState);
  }, [isMatchSearchRoute]);

  useEffect(() => {
    return subscribeDiscoverHomeOverlay(setDiscoverHomeOverlayOpen);
  }, []);

  useEffect(() => {
    return subscribeCommunityFeedOverlay(setCommunityFeedOverlayOpen);
  }, []);

  const hideMobileBottomNav =
    !showBottomTabs ||
    Boolean(profile?.is_admin) ||
    pathnameNorm === "/client/create" ||
    (isDiscoverHome &&
      (discoverHomeOverlayOpen ||
        mobileSearchOpen)) ||
    (isCommunityFeedPage && communityFeedOverlayOpen) ||
    /^\/open-requests\/[^/]+$/.test(pathnameNorm) ||
    /^\/requests\/[^/]+$/.test(pathnameNorm) ||
    /^\/offers\/[^/]+$/.test(pathnameNorm) ||
    (!isMdUp &&
      (/^\/messages\/[^/]+$/.test(pathnameNorm) ||
        (pathnameNorm === "/messages" && !!jobsSearchParams.get("conversation"))));

  useEffect(() => {
    if (!plusMenuOpen) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (plusButtonRef.current?.contains(target)) return;
      if (plusMenuRef.current?.contains(target)) return;
      if (plusMenuPanelRef.current?.contains(target)) return;
      if (desktopCreateRef.current?.contains(target)) return;
      setPlusMenuOpen(false);
    }
    const id = window.setTimeout(() => {
      document.addEventListener("pointerdown", onPointerDown);
    }, 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [plusMenuOpen]);

  useEffect(() => {
    if (!brandMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!brandMenuRef.current?.contains(event.target as Node)) {
        setBrandMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [brandMenuOpen]);

  useEffect(() => {
    if (!mobileHomeMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!mobileHomeMenuRef.current?.contains(event.target as Node)) {
        setMobileHomeMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [mobileHomeMenuOpen]);

  useEffect(() => {
    if (!adminAccountMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!adminAccountMenuRef.current?.contains(event.target as Node)) {
        setAdminAccountMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [adminAccountMenuOpen]);

  useEffect(() => {
    if (!viewerId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("freelancer_profiles")
        .select("live_until")
        .eq("user_id", viewerId)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        console.warn("[BottomNav] live_until:", error);
        setFreelancerLiveUntil(null);
        return;
      }
      setFreelancerLiveUntil(data?.live_until ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [viewerId]);

  const isLiveNow =
    profile?.role === "freelancer" &&
    isFreelancerInActive24hLiveWindow({ live_until: freelancerLiveUntil });

  useEffect(() => {
    if (previousPathnameRef.current !== location.pathname) {
      if (mobileSearchOpen) setMobileSearchOpen(false);
    }
    previousPathnameRef.current = location.pathname;
  }, [location.pathname, mobileSearchOpen]);

  // Nothing on landing, marketing pages, or standalone legacy chat routes
  const path = location.pathname;
  const isGuestPublicBrowse =
    !user &&
    (path === "/searchpage" ||
      path.startsWith("/searchpage/") ||
      path === "/browse-requests" ||
      path.startsWith("/browse-requests/") ||
      path.startsWith("/browse/") ||
      path.startsWith("/offers/") ||
      path.startsWith("/open-requests/") ||
      path.startsWith("/posts/") ||
      path.startsWith("/requests/") ||
      path.startsWith("/p/") ||
      path.startsWith("/r/") ||
      path === "/community/feed" ||
      path.startsWith("/community/feed/") ||
      path === "/client/helpers");
  if (
    path === "/" ||
    path === "/about" ||
    path === "/contact" ||
    path === "/stories" ||
    path.startsWith("/stories/") ||
    path === "/watch" ||
    path === "/login" ||
    path === "/onboarding" ||
    path.startsWith("/onboarding/") ||
    path.startsWith("/chat/")
  ) {
    return composeOpen ? SharePostComposeModal : null;
  }

  /** Bell: same list as News & Activity. Don't count banners or schedule pings that aren't in the modal. */
  const notificationBadgeCount = activityInboxCount;

  const searchHelpersPath =
    profile?.role === "client" ? "/client/helpers" : "/public/posts";
  const appMenuUserLabel =
    profile?.full_name?.trim() || user?.email?.trim() || "Signed in";

  const DesktopAppMenuModal = user ? (
    <Dialog open={desktopAppMenuOpen} onOpenChange={setDesktopAppMenuOpen}>
      <DialogContent
        className={cn(
          "flex flex-col gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-xl md:border md:border-border/40",
          "data-[state=open]:slide-in-from-top-2 data-[state=closed]:slide-out-to-top-2",
          /** Desktop: compact panel under header, aligned with hamburger (top-right) */
          "left-auto right-4 top-16 w-[min(22rem,calc(100vw-2rem))] max-w-sm translate-x-0 translate-y-0",
          "md:max-h-[min(88vh,32rem)]",
          /** Mobile: full-screen sheet */
          "max-md:inset-0 max-md:h-[100dvh] max-md:max-h-[100dvh] max-md:w-full max-md:max-w-none",
          "max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0 max-md:shadow-none",
          "max-md:data-[state=open]:zoom-in-100 max-md:data-[state=closed]:zoom-out-100",
        )}
      >
        <DialogTitle className="sr-only">App menu</DialogTitle>
        <div
          className={cn(
            "shrink-0 border-b border-border/30 bg-background px-4 pb-3",
            "pt-4 max-md:pt-[max(0.75rem,var(--app-safe-top,env(safe-area-inset-top,0px)))]",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
              <p className="text-lg font-semibold tracking-tight text-foreground md:text-[15px]">
                Quick navigation
              </p>
              <Button
                type="button"
                className={cn(
                  "shrink-0 gap-1.5 rounded-xl border-0 px-3 py-1.5 text-sm font-semibold text-white shadow-md",
                  "bg-gradient-to-r from-orange-500 to-red-600",
                  "hover:from-orange-600 hover:to-red-700 active:scale-[0.98]",
                  "focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  "md:gap-2 md:py-2 md:text-sm",
                )}
                onClick={() => {
                  openReportModal();
                  setDesktopAppMenuOpen(false);
                }}
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-white md:h-4 md:w-4"
                  aria-hidden
                />
                Report
              </Button>
            </div>
            <DialogClose asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground md:h-9 md:w-9",
                  "transition-colors hover:bg-muted/50 hover:text-foreground active:bg-muted/60",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                )}
                aria-label="Close menu"
              >
                <X
                  className="h-6 w-6 md:h-5 md:w-5"
                  strokeWidth={2.25}
                  aria-hidden
                />
              </button>
            </DialogClose>
          </div>
        </div>
        <div className={cn("min-h-0 flex-1 overflow-y-auto px-4 py-2")}>
          <div className="flex flex-col">
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3.5 text-left text-base font-medium text-foreground transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3 md:text-sm"
              onClick={() => {
                navigate(searchHelpersPath);
                setDesktopAppMenuOpen(false);
              }}
            >
              <Search
                className="h-6 w-6 shrink-0 text-orange-600 dark:text-orange-400 md:h-5 md:w-5"
                strokeWidth={2}
                aria-hidden
              />
              <span>Search for helpers</span>
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3.5 text-left text-base font-medium text-foreground transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3 md:text-sm"
              onClick={() => {
                guardKycAction("go_live", () => {
                  navigate("/availability/post-now");
                  setDesktopAppMenuOpen(false);
                });
              }}
            >
              <UsersRound
                className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400 md:h-5 md:w-5"
                strokeWidth={2}
                aria-hidden
              />
              <span>Post live availability</span>
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3.5 text-left text-base font-medium text-foreground transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3 md:text-sm"
              onClick={() => {
                navigate("/client/create?postType=request_help");
                setDesktopAppMenuOpen(false);
              }}
            >
              <ClipboardList
                className="h-6 w-6 shrink-0 text-orange-600 dark:text-orange-400 md:h-5 md:w-5"
                strokeWidth={2}
                aria-hidden
              />
              <span>Post a request for help</span>
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3.5 text-left text-base font-medium text-foreground transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3 md:text-sm"
              onClick={() => {
                navigate(
                  `/public/posts?category=${encodeURIComponent(ALL_HELP_CATEGORY_ID)}`,
                );
                setDesktopAppMenuOpen(false);
              }}
            >
              <Radio
                className="h-6 w-6 shrink-0 text-orange-600 dark:text-orange-400 md:h-5 md:w-5"
                strokeWidth={2}
                aria-hidden
              />
              <span>Check out live posts</span>
            </button>
          </div>

          <p className="mb-1 mt-3 border-t border-border/30 pt-4 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground md:text-[11px]">
            Live activities
          </p>
          <div className="flex flex-col">
            {showFreelancerJobNav && (
              <div className="flex flex-col border-b border-border/30 pb-1">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 py-3.5 text-left transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3"
                  aria-expanded={appMenuHelpOthersOpen}
                  onClick={() => setAppMenuHelpOthersOpen((v) => !v)}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <HelpingHand
                      className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400 md:h-5 md:w-5"
                      strokeWidth={2}
                      aria-hidden
                    />
                    <span className="text-base font-medium text-foreground md:text-sm">
                      Help others
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 md:h-4 md:w-4",
                      appMenuHelpOthersOpen && "rotate-180",
                    )}
                    aria-hidden
                  />
                </button>
                {appMenuHelpOthersOpen ? (
                  <div className="flex flex-col border-t border-border/25 pl-2">
                    {FREELANCER_JOBS_TABS.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={`f-${tab.id}`}
                          type="button"
                          className="flex w-full items-center justify-between gap-2 py-3 pl-6 pr-1 text-left text-base font-normal text-foreground transition-colors hover:bg-muted/35 md:py-2.5 md:text-sm"
                          onClick={() => {
                            navigate(buildJobsUrl("freelancer", tab.id));
                            setDesktopAppMenuOpen(false);
                          }}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2.5">
                            <Icon
                              className="h-5 w-5 shrink-0 text-muted-foreground md:h-[1.125rem] md:w-[1.125rem]"
                              aria-hidden
                            />
                            <span className="truncate">{tab.label}</span>
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn(
                              appMenuJobsCountBadgeClassName,
                              "text-sm md:text-xs",
                            )}
                          >
                            {badgeCountForJobsTab(
                              tab.id,
                              "freelancer",
                              jobsTabCounts,
                            )}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            )}

            <div className="flex flex-col pt-1">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 py-3.5 text-left transition-colors hover:bg-muted/40 active:bg-muted/55 md:py-3"
                aria-expanded={appMenuNeedHelpOpen}
                onClick={() => setAppMenuNeedHelpOpen((v) => !v)}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <HeartHandshake
                    className="h-6 w-6 shrink-0 text-orange-600 dark:text-orange-400 md:h-5 md:w-5"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <span className="text-base font-medium text-foreground md:text-sm">
                    I need help
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 md:h-4 md:w-4",
                    appMenuNeedHelpOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
              {appMenuNeedHelpOpen ? (
                <div className="flex flex-col border-t border-border/25 pl-2">
                  {CLIENT_JOBS_TABS.map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={`c-${tab.id}`}
                        type="button"
                        className="flex w-full items-center justify-between gap-2 py-3 pl-6 pr-1 text-left text-base font-normal text-foreground transition-colors hover:bg-muted/35 md:py-2.5 md:text-sm"
                        onClick={() => {
                          navigate(buildJobsUrl("client", tab.id));
                          setDesktopAppMenuOpen(false);
                        }}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Icon
                            className="h-5 w-5 shrink-0 text-muted-foreground md:h-[1.125rem] md:w-[1.125rem]"
                            aria-hidden
                          />
                          <span className="truncate">{tab.label}</span>
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            appMenuJobsCountBadgeClassName,
                            "text-sm md:text-xs",
                          )}
                        >
                          {badgeCountForJobsTab(
                            tab.id,
                            "client",
                            jobsTabCounts,
                          )}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className={cn(
            "flex shrink-0 items-center justify-between gap-3 border-t border-border/30 bg-background px-4 pt-3",
            "pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]",
          )}
        >
          <button
            type="button"
            onClick={() => {
              navigate(profilePath);
              setDesktopAppMenuOpen(false);
            }}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 text-left transition-colors hover:bg-muted/40 active:bg-muted/55"
            aria-label="Open profile"
          >
            <Avatar className="h-11 w-11 shrink-0 border border-black/5 shadow-sm dark:border-white/10 md:h-10 md:w-10">
              <AvatarImage src={profile?.photo_url ?? undefined} alt="" />
              <AvatarFallback className="text-sm font-bold bg-slate-100 dark:bg-zinc-800 md:text-xs">
                {personInitials(profile?.full_name, personInitials(user?.email, "U"))}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 truncate text-base font-semibold text-foreground md:text-sm">
              {appMenuUserLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={async () => {
              console.log("[BottomNav] Desktop Log out clicked");
              await signOut();
              setDesktopAppMenuOpen(false);
            }}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-destructive transition-colors",
              "hover:bg-destructive/10 active:bg-destructive/15",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            )}
            aria-label="Log out"
          >
            <LogOut
              className="h-6 w-6 shrink-0 md:h-5 md:w-5"
              strokeWidth={2}
              aria-hidden
            />
            <span className="text-base font-semibold md:text-sm">Log out</span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  ) : null;

  const OwnPublicProfileHeaderMenuBtn = ({
    className,
  }: {
    className: string;
  }) => (
    <button
      type="button"
      onClick={() => navigate(profilePath)}
      className={className}
      aria-label={t("common.settings", { defaultValue: "Settings" })}
    >
      <Settings className="h-7 w-7" strokeWidth={2} aria-hidden />
    </button>
  );

  const renderPlusMenuItems = () => (
    <div className={plusMenuItemsClassName}>
      <button
        type="button"
        role="menuitem"
        className={cn(
          plusMenuItemClassName,
          "bg-orange-100 text-orange-800 shadow-none",
          "hover:bg-orange-200/80 hover:text-orange-900 active:bg-orange-200",
          "dark:bg-orange-500/15 dark:text-orange-200 dark:hover:bg-orange-500/25 dark:hover:text-orange-100",
        )}
        onClick={() => {
          setPlusMenuOpen(false);
          navigate("/client/create?postType=request_help");
        }}
      >
        <span
          className={cn(
            plusMenuIconWrapClassName,
            "bg-orange-500/15 shadow-none dark:bg-orange-400/20",
          )}
        >
          <Zap className="h-5 w-5 text-orange-600 dark:text-orange-300 md:h-[1.125rem] md:w-[1.125rem]" strokeWidth={2.5} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">{t("nav.startRequest")}</span>
        <ChevronRight className={cn(plusMenuChevronClassName, "text-orange-500 dark:text-orange-300")} strokeWidth={2.4} aria-hidden />
      </button>
      <button
        type="button"
        role="menuitem"
        className={cn(
          plusMenuItemClassName,
          "bg-emerald-100 text-emerald-800 shadow-none",
          "hover:bg-emerald-200/80 hover:text-emerald-900 active:bg-emerald-200",
          "dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25 dark:hover:text-emerald-100",
        )}
        onClick={openStartOfferCompose}
      >
        <span
          className={cn(
            plusMenuIconWrapClassName,
            "bg-emerald-500/15 shadow-none dark:bg-emerald-400/20",
          )}
        >
          <HeartHandshake className="h-5 w-5 text-emerald-600 dark:text-emerald-300 md:h-[1.125rem] md:w-[1.125rem]" strokeWidth={2.25} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">{t("nav.startOffer", { defaultValue: "Start an offer" })}</span>
        <ChevronRight className={cn(plusMenuChevronClassName, "text-emerald-600 dark:text-emerald-300")} strokeWidth={2.4} aria-hidden />
      </button>
      <button
        type="button"
        role="menuitem"
        className={plusMenuItemClassName}
        onClick={openSharePostCompose}
      >
        <span className={plusMenuIconWrapClassName}>
          <PenSquare className={plusMenuIconClassName} strokeWidth={2.25} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">{t("nav.sharePost")}</span>
        <ChevronRight className={plusMenuChevronClassName} strokeWidth={2.4} aria-hidden />
      </button>
      {profile?.role === "client" && (
        <button
          type="button"
          role="menuitem"
          className={plusMenuItemClassName}
          onClick={() => {
            setPlusMenuOpen(false);
            navigate("/client/helpers");
          }}
        >
          <span className={plusMenuIconWrapClassName}>
            <UsersRound className={plusMenuIconClassName} strokeWidth={2.25} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">{t("nav.findHelpers")}</span>
          <ChevronRight className={plusMenuChevronClassName} strokeWidth={2.4} aria-hidden />
        </button>
      )}
      {profile?.role === "freelancer" && (
        <button
          type="button"
          role="menuitem"
          disabled={isLiveNow}
          className={cn(
            plusMenuItemClassName,
            isLiveNow &&
            "cursor-not-allowed opacity-55 hover:bg-transparent dark:hover:bg-transparent active:scale-100",
          )}
          onClick={() => {
            if (isLiveNow) return;
            setPlusMenuOpen(false);
            guardKycAction("go_live", () =>
              navigate("/availability/post-now"),
            );
          }}
        >
          <span className={plusMenuIconWrapClassName}>
            <UsersRound className={plusMenuIconClassName} strokeWidth={2.25} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">{t("nav.goLive")}</span>
          {isLiveNow && freelancerLiveUntil ? (
            <span className="shrink-0 rounded-full bg-emerald-500/14 px-2.5 py-1 text-[11px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300">
              <LiveTimer countdownTo={freelancerLiveUntil} />
            </span>
          ) : (
            <ChevronRight className={plusMenuChevronClassName} strokeWidth={2.4} aria-hidden />
          )}
        </button>
      )}
    </div>
  );

  const DesktopCreateButton = user ? (
    <div
      ref={desktopCreateRef}
      className="relative hidden shrink-0 md:block"
      data-guide={CREATE_GUIDE_ATTR}
    >
      <CreateActionButton
        label={t("common.create")}
        expanded={plusMenuOpen}
        className="h-8 px-3.5 text-[13px] shadow-sm"
        onClick={() => {
          setPlusMenuOpen((v) => !v);
        }}
      />
      {plusMenuOpen ? (
        <div
          role="menu"
          className={cn(
            "absolute top-[calc(100%+8px)] end-0 z-[150] w-[17rem] overflow-hidden rounded-2xl",
            "border border-border/40 bg-background/95 shadow-xl backdrop-blur-xl",
            "dark:border-zinc-600/50 dark:bg-zinc-800",
            "animate-in fade-in zoom-in-95 duration-200",
          )}
        >
          {renderPlusMenuItems()}
        </div>
      ) : null}
    </div>
  ) : null;

  const languageInBrand = false;

  async function openHeaderAiChat() {
    if (!user?.id) return;
    const { data: admins } = await supabase
      .from("profiles")
      .select("id")
      .eq("is_admin", true)
      .neq("id", user.id)
      .limit(1);
    const adminId = admins?.[0]?.id;
    if (!adminId) {
      navigate("/messages");
      return;
    }
    const [idA, idB] = [user.id, adminId].sort();
    const { data: existing } = await supabase
      .from("conversations")
      .select("id")
      .is("job_id", null)
      .or(
        `and(client_id.eq.${idA},freelancer_id.eq.${idB}),and(client_id.eq.${idB},freelancer_id.eq.${idA})`,
      )
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      navigate(`/messages?conversation=${existing.id}`);
      return;
    }
    const { data: created } = await supabase
      .from("conversations")
      .insert({ job_id: null, client_id: idA, freelancer_id: idB })
      .select("id")
      .single();
    navigate(created?.id ? `/messages?conversation=${created.id}` : "/messages");
  }

  function renderHeaderAccountMenu(close: () => void) {
    const roleLabel =
      profile?.role === "freelancer"
        ? t("common.helper", { defaultValue: "Helper" })
        : t("common.client", { defaultValue: "Client" });
    return (
      <>
        <div className="mb-1.5 flex items-center gap-2.5 border-b border-zinc-100 px-2.5 pb-2.5 pt-1 dark:border-white/10">
          <Avatar className="h-9 w-9 shrink-0 border border-black/10 dark:border-white/15">
            <AvatarImage src={profile?.photo_url ?? undefined} alt="" className="object-cover" />
            <AvatarFallback className="bg-zinc-100 text-xs font-bold text-zinc-900 dark:bg-zinc-800 dark:text-white">
              {personInitials(profile?.full_name, personInitials(user?.email, "U"))}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-bold leading-tight text-zinc-950 dark:text-white">
              {appMenuUserLabel}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {user?.email || roleLabel}
            </p>
          </div>
        </div>
        <div className="space-y-0.5">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              navigate(headerBackHomeFallback);
            }}
            className="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100/90 dark:text-zinc-100 dark:hover:bg-white/[0.07]"
          >
            <Home className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-orange-500 dark:text-zinc-500" />
            <span>{t("common.backToHome", { defaultValue: "Back to home" })}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              if (user?.id) markMyListingsSeen(user.id, "requests");
              navigate("/my-requests");
            }}
            className="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100/90 dark:text-zinc-100 dark:hover:bg-white/[0.07]"
          >
            <ClipboardList className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-orange-500 dark:text-zinc-500" />
            <span className="min-w-0 flex-1">{t("discover.myRequests")}</span>
            {listingActivityDots.requests ? (
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label={t("common.newActivity")} />
            ) : null}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              if (user?.id) markMyListingsSeen(user.id, "offers");
              navigate("/my-offers");
            }}
            className="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100/90 dark:text-zinc-100 dark:hover:bg-white/[0.07]"
          >
            <HelpingHand className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-orange-500 dark:text-zinc-500" />
            <span className="min-w-0 flex-1">
              {t("discover.myOffers", { defaultValue: "My offers" })}
            </span>
            {listingActivityDots.offers ? (
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label={t("common.newActivity")} />
            ) : null}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              navigate(profile?.role === "freelancer" ? "/freelancer/profile" : "/client/profile");
            }}
            className="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100/90 dark:text-zinc-100 dark:hover:bg-white/[0.07]"
          >
            <Settings className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-orange-500 dark:text-zinc-500" />
            <span>{t("common.settings")}</span>
          </button>
        </div>
        <div className="my-1.5 h-px bg-zinc-100 dark:bg-white/10" />
        <button
          type="button"
          role="menuitem"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100/90 dark:text-zinc-100 dark:hover:bg-white/[0.07]"
        >
          <span className="flex items-center gap-2.5">
            {theme === "dark" ? (
              <Sun className="h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
            )}
            <span>
              {theme === "dark" ? t("common.lightMode") : t("common.darkTheme")}
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
              theme === "dark" ? "bg-orange-500" : "bg-zinc-200",
            )}
          >
            <span
              className={cn(
                "h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                theme === "dark"
                  ? "translate-x-4 rtl:-translate-x-4"
                  : "translate-x-0",
              )}
            />
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            close();
            void openHeaderAiChat();
          }}
          className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-3 py-2 text-[13.5px] font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Bot className="h-4 w-4" />
          {t("common.aiChat")}
        </button>
        <div className="my-1.5 h-px bg-zinc-100 dark:bg-white/10" />
        <button
          type="button"
          role="menuitem"
          onClick={async () => {
            close();
            await signOut();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {t("common.logOut")}
        </button>
      </>
    );
  }

  /** Desktop only: full-width top bar — CSS `md` decides visibility (not isTablet). */
  const DesktopHeader = hideDesktopAppHeader ? null : (
    <header
      data-desktop-header-strip=""
      className={cn(
        "hidden md:block fixed inset-x-0 top-0 z-[210] w-full border-0 bg-[#F4F4F5]/75 shadow-none backdrop-blur-xl dark:bg-[#0c0a09]/75",
      )}
    >
      <div className="flex h-16 w-full items-center gap-2 pe-3 sm:pe-5 lg:pe-6">
        {profile?.is_admin && !isAdminPage ? (
          <AdminHeaderMenuButton className="ms-3 h-11 w-11 rounded-full text-zinc-800 hover:bg-zinc-200/80 dark:text-zinc-100 dark:hover:bg-white/10" />
        ) : null}
        {isAdminPage ? (
          <div className="flex w-[220px] shrink-0 items-center px-3">
            <HeaderSearchToggle
              open
              persistOpen
              onOpenChange={setDesktopSearchOpen}
              className="w-full min-w-0"
              fieldClassName="w-full"
              inputClassName="bg-white focus:bg-white dark:bg-zinc-900 dark:focus:bg-zinc-900"
            />
          </div>
        ) : null}
        {!isAdminPage && (!user || showDesktopBrandChrome) ? (
          <div ref={guestDesktopMenuRef} className="relative flex shrink-0 items-center gap-2.5 ps-5">
            <button
              type="button"
              onClick={() => setGuestDesktopMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={guestDesktopMenuOpen}
              aria-label={t("common.menu", { defaultValue: "Menu" })}
              className={cn(
                "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all",
                guestDesktopMenuOpen
                  ? "border-orange-400 bg-orange-50 text-orange-600 ring-2 ring-orange-500/20 dark:border-orange-500/60 dark:bg-orange-500/15 dark:text-orange-400"
                  : "border-zinc-200 bg-white text-zinc-800 shadow-2xs hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
              )}
            >
              {guestDesktopMenuOpen ? (
                <X className="h-5 w-5" strokeWidth={2.2} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={2.2} />
              )}
            </button>
            {!user ? (
              <button
                type="button"
                onClick={() => setGuestSignupOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange-500 bg-transparent px-4 text-sm font-semibold text-orange-600 transition-colors hover:border-orange-600 hover:bg-orange-600 hover:text-white dark:border-orange-400 dark:text-orange-400 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white"
              >
                <User className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                <span>{t("siteNav.register")}</span>
              </button>
            ) : (
              <div ref={brandMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setBrandMenuOpen((open) => !open)}
                  className="relative inline-flex h-10 items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pe-2.5 ps-1 shadow-2xs transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                  aria-haspopup="menu"
                  aria-expanded={brandMenuOpen}
                  aria-label={`${appMenuUserLabel} account`}
                >
                  <span className="relative shrink-0">
                    <Avatar className="h-7 w-7 border border-black/10 dark:border-white/15">
                      <AvatarImage src={profile?.photo_url ?? undefined} alt="" className="object-cover" />
                      <AvatarFallback className="bg-white text-[10px] font-bold text-zinc-900 dark:bg-zinc-800 dark:text-white">
                        {personInitials(profile?.full_name, personInitials(user?.email, "U"))}
                      </AvatarFallback>
                    </Avatar>
                    {listingActivityDots.requests || listingActivityDots.offers ? (
                      <span
                        className="absolute -end-0.5 -top-0.5 z-10 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-zinc-900"
                        aria-hidden
                      />
                    ) : null}
                  </span>
                  {desktopBrandCollapsed ? null : (
                    <span className="max-w-[10rem] truncate text-[14px] font-semibold tracking-tight text-zinc-900 dark:text-white">
                      {appMenuUserLabel}
                    </span>
                  )}
                  <ChevronDown className={cn("h-3.5 w-3.5 text-zinc-500 transition-transform", brandMenuOpen && "rotate-180")} />
                </button>
                {brandMenuOpen ? (
                  <div
                    role="menu"
                    className="origin-top-left animate-in fade-in zoom-in-95 duration-150 absolute start-0 top-full z-[120] mt-2 w-64 overflow-hidden rounded-2xl border-0 bg-white p-2 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] dark:bg-zinc-900 dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.65)]"
                  >
                    {renderHeaderAccountMenu(() => setBrandMenuOpen(false))}
                  </div>
                ) : null}
              </div>
            )}
            {guestDesktopMenuOpen ? (
              <div
                role="menu"
                className="origin-top-left animate-in fade-in zoom-in-95 duration-150 absolute start-5 top-full z-[130] mt-2 max-h-[calc(100dvh-5.5rem)] w-[21rem] overflow-y-auto overscroll-contain rounded-2xl border-0 bg-white p-2.5 shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:bg-zinc-900"
              >
                <div className="mb-1.5 flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/80 px-3 py-2 dark:border-white/10 dark:bg-white/[0.04]">
                  <span className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    {theme === "dark" ? (
                      <Moon className="h-3.5 w-3.5 text-orange-500" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 text-orange-500" />
                    )}
                    <span>
                      {theme === "dark"
                        ? t("profile.darkMode", { defaultValue: "Dark mode" })
                        : t("profile.lightMode", { defaultValue: "Light mode" })}
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={theme === "dark"}
                    aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                    onClick={toggleTheme}
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
                      theme === "dark"
                        ? "border-orange-500 bg-orange-500"
                        : "border-zinc-300 bg-zinc-200",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200",
                        theme === "dark" ? "translate-x-5" : "translate-x-0.5",
                      )}
                    >
                      {theme === "dark" ? (
                        <Moon className="h-3 w-3 text-orange-500" />
                      ) : (
                        <Sun className="h-3 w-3 text-amber-500" />
                      )}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGuestDesktopMenuOpen(false);
                    navigate(user ? (profile?.role === "freelancer" ? "/freelancer/home" : "/client/home") : "/");
                  }}
                  className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                >
                  <Home className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                  <span>{t("siteNav.home")}</span>
                </button>
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setGuestDesktopMenuOpen(false);
                        navigate("/messages");
                      }}
                      className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <MessageCircle className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("nav.messages", "Messages")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGuestDesktopMenuOpen(false);
                        navigate(`/profile/${user.id}`);
                      }}
                      className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <UserCircle2 className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                      <span>{t("nav.profile", "Profile")}</span>
                    </button>
                  </>
                ) : null}
              <button
                type="button"
                onClick={() => {
                  setGuestDesktopMenuOpen(false);
                  navigate("/client/helpers");
                }}
                className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
              >
                <UsersRound className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                <span>{t("nav.findHelpers", "Find helpers")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuestDesktopMenuOpen(false);
                  navigate("/searchpage");
                }}
                className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
              >
                <HeartHandshake className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                <span>{t("discoverHome.search.browseOffers", { defaultValue: "Browse offers" })}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuestDesktopMenuOpen(false);
                  navigate("/browse-requests");
                }}
                className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
              >
                <HeartHandshake className="h-6 w-6 shrink-0 text-emerald-500" strokeWidth={1.85} />
                <span>{t("discoverHome.search.browseRequests", { defaultValue: "Browse requests" })}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuestDesktopMenuOpen(false);
                  navigate("/community/feed");
                }}
                className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
              >
                <GalleryHorizontal className="h-6 w-6 shrink-0 text-orange-500" strokeWidth={1.85} />
                <span>{t("siteNav.postFeed")}</span>
              </button>
              <div className="my-2 h-px bg-zinc-200/80 dark:bg-white/10" />
              <p className="px-3.5 pb-1.5 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {t("discoverHome.categoriesTitle", { defaultValue: "Categories" })}
              </p>
              <HeaderCategoryMenus
                mode="hire"
                vertical
                portalSideMenu
                onActionDone={() => setGuestDesktopMenuOpen(false)}
              />
                {!user ? (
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
                            setGuestDesktopMenuOpen(false);
                            navigate("/login");
                          }}
                          className="inline-flex items-center gap-2 rounded-full border border-orange-500/80 bg-transparent px-4 py-1.5 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-500/10 dark:border-orange-400/70 dark:text-orange-400 dark:hover:bg-orange-400/10"
                        >
                          <UserCircle2 className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
                          <span>{t("siteNav.signIn")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGuestDesktopMenuOpen(false);
                            setGuestSignupOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-orange-600"
                        >
                          <User className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                          <span>{t("siteNav.register")}</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="grid h-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="flex min-w-0 items-center justify-center px-2 md:px-4">
            <div className="flex w-full min-w-0 items-center justify-center gap-2 md:gap-3">
              {isDiscoverHome && !isAdminPage && !desktopSearchOpen ? (
                <DiscoverHomeModeSegmentedControl
                  mode={discoverHomeMode}
                  onModeChange={(m) => {
                    void writeDiscoverHomeIntent(m);
                  }}
                  variant="header"
                  className="shrink-0"
                />
              ) : null}
              {showCommunityHeaderCategoryDropdown && !desktopSearchOpen && (
                <div className="hidden min-w-0 shrink-0 md:block md:w-[min(8.75rem,22vw)] lg:w-36">
                  <CommunityPostsCategoryNativeSelect
                    variant="header"
                    basePath={location.pathname}
                    categoryParam={communityCategoryParam}
                  />
                </div>
              )}
              {!isAdminPage && (location.pathname === "/searchpage" || location.pathname === "/browse-requests") ? (
                <UserSearch
                  size="lg"
                  openOnAutoFocus={false}
                  categoryProfiles
                  placeholder={t("discoverHome.searchPlaceholder")}
                  className="relative z-30 mx-auto w-full max-w-lg"
                  inputClassName="h-10 bg-white pr-[9.5rem] text-sm shadow-sm ring-1 ring-zinc-950/[0.08] focus:bg-white dark:bg-zinc-900 dark:ring-white/15"
                  endSlot={
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(CLIENT_HELPERS_PAGE_PATH);
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#F97316] px-3.5 text-xs font-semibold text-white shadow-[0_10px_22px_-12px_rgba(249,115,22,0.85)] transition hover:bg-orange-600 active:scale-[0.98]"
                    >
                      {t("nav.findHelpers", "Find helpers")}
                      <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" strokeWidth={2.25} />
                    </button>
                  }
                />
              ) : !isAdminPage ? (
                <HeaderSearchToggle
                  compactBar
                  compactBarPlaceholder={t("common.search", { defaultValue: "Search..." })}
                  open={desktopSearchOpen}
                  onOpenChange={setDesktopSearchOpen}
                  rightSlot={DesktopCreateButton}
                  inputClassName="h-10 rounded-full border border-orange-200/80 bg-white/95 text-zinc-900 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.12)] ring-2 ring-orange-500/15 focus:bg-white focus:ring-orange-500/35 dark:border-orange-500/30 dark:bg-zinc-900 dark:focus:bg-zinc-900 dark:text-zinc-100"
                />
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-0.5">
            {!isAdminPage && !languageInBrand && <LanguageSwitcher />}
            {isOwnPublicProfilePage ? (
              <OwnPublicProfileHeaderMenuBtn className={signedInHeaderIconBtnClass} />
            ) : (
              <button
                type="button"
                onClick={() => (user ? setNotificationsOpen(true) : setGuestSignupOpen(true))}
                className={cn("relative", signedInHeaderIconBtnClass)}
                aria-label={t("common.notifications")}
              >
                <Bell className="h-7 w-7" />
                {notificationBadgeCount > 0 ? (
                  <span
                    className="absolute end-1.5 top-1.5 z-10 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-zinc-900 md:end-1 md:top-1"
                    aria-hidden
                  />
                ) : null}
              </button>
            )}
            {isAdminPage ? (
              <div ref={adminAccountMenuRef} className="relative ms-2">
                <button
                  type="button"
                  onClick={() => setAdminAccountMenuOpen((open) => !open)}
                  className="flex items-center gap-3 rounded-full bg-white px-2.5 py-1 dark:bg-zinc-800"
                  aria-haspopup="menu"
                  aria-expanded={adminAccountMenuOpen}
                >
                  <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-zinc-200 dark:ring-zinc-700">
                    <img src={BRAND_LOGO_SRC} alt="" className="h-10 w-10 object-cover" />
                  </span>
                  <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100">Admin</span>
                  <ChevronDown className="me-1 h-4 w-4 text-zinc-500" />
                </button>
                {adminAccountMenuOpen && (
                  <div className="absolute right-0 top-full z-[100] mt-2 w-64 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-2 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900" role="menu">
                    <div className="border-b border-zinc-100 px-3 py-2.5 dark:border-zinc-800">
                      <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">Current account</p>
                      <p className="mt-1 truncate text-sm font-semibold">{profile?.full_name || "Admin"}</p>
                      <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setAdminAccountMenuOpen(false);
                        await signOut();
                        navigate("/login");
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <UsersRound className="h-4 w-4" />
                      Switch account
                    </button>
                    <p className="px-3 pb-2 pt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Choose another account saved by your browser on the sign-in screen.
                    </p>
                  </div>
                )}
              </div>
            ) : null}
            {/*
             * Profile avatar lives in the DesktopSidePanel ("Profile" nav row) on
             * desktop, so the header no longer renders a duplicate avatar button.
             */}
          </div>
        </div>
      </div>
    </header>
  );

  const isAdminUser = Boolean(profile?.is_admin);
  const mobileProfilePhotoHeader = isPublicProfilePage && !mobileSearchOpen;
  const mobileHeaderIconClass = mobileProfilePhotoHeader
    ? publicProfileHeaderGlassIconBtnClass
    : isAdminPage
      ? cn(signedInHeaderIconBtnClass, "h-10 w-10")
      : signedInHeaderIconBtnClass;
  const mobileHeaderIconSize = isAdminPage ? "h-6 w-6" : "h-7 w-7";

  const MobileSignedInHeader = !hideMobileAppHeaderChrome ? (
    <header
      data-mobile-header-strip
      className={cn(
        "md:hidden fixed inset-x-0 top-0 z-[60] border-0 backdrop-blur-none",
        mobileProfilePhotoHeader
          ? "bg-transparent"
          : signedInAppHeaderBgClass,
      )}
      style={{
        paddingTop: "var(--app-safe-top, env(safe-area-inset-top, 0px))",
      }}
    >
      <div
        className={cn(
          "flex items-center gap-1 px-2 sm:px-3",
          isAdminPage ? "h-[3.25rem] min-h-[3.25rem]" : "h-16 min-h-16",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 items-center gap-0.5",
            "shrink-0",
          )}
        >
          {isAdminUser ? (
            <AdminHeaderMenuButton
              className={mobileHeaderIconClass}
              iconClassName={mobileHeaderIconSize}
            />
          ) : null}
          {showCommunityFeedHeaderLeft ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCommunityFeedCompose}
                className={mobileHeaderIconClass}
                aria-label={t("nav.sharePost")}
              >
                <Plus className="h-7 w-7" strokeWidth={2.25} aria-hidden />
              </button>
              <GlobalFeedMobileTebnuMenu viewerUserId={viewerId!} />
            </div>
          ) : !isDiscoverHome && !isAdminUser ? (
            <button
              type="button"
              onClick={handleHeaderBack}
              className={mobileHeaderIconClass}
              aria-label="Back"
            >
              <HeaderBackChevron />
            </button>
          ) : null}
          {isDiscoverHome ? (
            <div ref={mobileHomeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMobileHomeMenuOpen((open) => !open)}
                className={mobileHeaderIconClass}
                aria-haspopup="menu"
                aria-expanded={mobileHomeMenuOpen}
                aria-label="Account menu"
              >
                <PostOverflowMenuIcon className="h-6 w-6" />
              </button>
              {mobileHomeMenuOpen ? (
                <div
                  role="menu"
                  className="origin-top-left animate-in fade-in zoom-in-95 duration-150 absolute start-0 top-full z-[120] mt-2 w-64 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 p-2 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95 dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.65)]"
                >
                  {renderHeaderAccountMenu(() => setMobileHomeMenuOpen(false))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {isDiscoverHome && !mobileSearchOpen ? (
          <div className="flex min-w-0 flex-1 justify-center px-1">
            <DiscoverHomeModeSegmentedControl
              mode={discoverHomeMode}
              onModeChange={(m) => {
                void writeDiscoverHomeIntent(m);
              }}
              variant="header"
            />
          </div>
        ) : !(isDiscoverHome && !mobileSearchOpen) &&
          !discoverHomeFixedChrome &&
          showCommunityHeaderCategoryDropdown &&
          !mobileSearchOpen ? (
          <div className="flex min-w-0 flex-1 justify-center px-0.5">
            <div className="w-full max-w-[min(10.5rem,calc(100vw-8rem))]">
              <CommunityPostsCategoryNativeSelect
                variant="header"
                basePath={location.pathname}
                categoryParam={communityCategoryParam}
              />
            </div>
          </div>
        ) : (
          <div className="min-w-0 flex-1" aria-hidden />
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          {!user ? (
            <span className="me-1 inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGuestSignupOpen(true)}
                className="inline-flex h-9 items-center rounded-full bg-orange-600 px-3 text-sm font-semibold text-white"
              >
                {t("siteNav.register")}
              </button>
            </span>
          ) : null}
          {discoverHomeFixedChrome ? (
            <>
              {discoverHomeMode === "hire" ? null : (
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(true)}
                  className={signedInHeaderIconBtnClass}
                  aria-label={t("common.openSearch", { defaultValue: "Search" })}
                >
                  <Search className="h-7 w-7" strokeWidth={2.25} aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={() => (user ? setNotificationsOpen(true) : setGuestSignupOpen(true))}
                className={cn("relative", signedInHeaderIconBtnClass)}
                aria-label={t("common.notifications")}
              >
                <Bell className="h-7 w-7" strokeWidth={2} aria-hidden />
                {notificationBadgeCount > 0 ? (
                  <span
                    className="absolute right-1 top-1 z-10 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-zinc-900"
                    aria-hidden
                  />
                ) : null}
              </button>
            </>
          ) : (
            <>
              {isPublicProfilePage ? null : (
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  className={mobileHeaderIconClass}
                  aria-label={mobileSearchOpen ? "Close search" : "Search helpers"}
                  aria-expanded={mobileSearchOpen}
                >
                  {mobileSearchOpen ? (
                    <X className={mobileHeaderIconSize} strokeWidth={2} />
                  ) : (
                    <Search className={mobileHeaderIconSize} strokeWidth={2} />
                  )}
                </button>
              )}
              {!mobileSearchOpen ? (
                isOwnPublicProfilePage ? (
                  <OwnPublicProfileHeaderMenuBtn className={mobileHeaderIconClass} />
                ) : user ? (
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(true)}
                    className={cn("relative", mobileHeaderIconClass)}
                    aria-label="Notifications"
                  >
                    <Bell className={mobileHeaderIconSize} strokeWidth={2} />
                    {notificationBadgeCount > 0 ? (
                      <span
                        className="absolute right-1 top-1 z-10 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-zinc-900"
                        aria-hidden
                      />
                    ) : null}
                  </button>
                ) : null
              ) : null}
            </>
          )}
        </div>
      </div>
    </header>
  ) : null;

  const showLooseAdminMenuButton =
    isAdminUser &&
    hideMobileAppHeaderChrome &&
    !isMessagesDesktopRoute &&
    !isHelpersFindPage &&
    !isDiscoverHome &&
    pathnameNorm !== "/client/create";

  const ProfileMenuModal = (
    <Dialog open={profileMenuOpen} onOpenChange={setProfileMenuOpen}>
      <DialogContent className="max-w-xs gap-3 rounded-2xl border-0 p-4 shadow-xl outline-none ring-0 focus:outline-none focus-visible:ring-0 left-4 right-4 top-14 w-[calc(100%-2rem)] max-w-sm translate-x-0 translate-y-0 bg-white dark:bg-zinc-800 dark:text-zinc-50 data-[state=open]:slide-in-from-top-2 data-[state=closed]:slide-out-to-top-2">
        <DialogTitle className="sr-only">Account menu</DialogTitle>
        <div className="flex flex-col gap-1">
          <Button
            variant="ghost"
            className="justify-start gap-2 w-full"
            onClick={() => {
              navigate(headerBackHomeFallback);
              setProfileMenuOpen(false);
            }}
          >
            <Home className="w-4 h-4" />
            {t("common.backToHome", { defaultValue: "Back to home" })}
          </Button>
          <Button
            variant="ghost"
            className="justify-start gap-2 w-full"
            onClick={() => {
              navigate(profilePath);
              setProfileMenuOpen(false);
            }}
          >
            <Pencil className="w-4 h-4" />
            Edit profile
          </Button>
          <Button
            variant="ghost"
            className="justify-start gap-2 w-full"
            onClick={() => {
              if (user?.id) markMyListingsSeen(user.id, "requests");
              navigate("/my-requests");
              setProfileMenuOpen(false);
            }}
          >
            <ClipboardList className="w-4 h-4" />
            <span className="min-w-0 flex-1 text-left">{t("discover.myRequests")}</span>
            {listingActivityDots.requests ? (
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label="New activity" />
            ) : null}
          </Button>
          <Button
            variant="ghost"
            className="justify-start gap-2 w-full"
            onClick={() => {
              if (user?.id) markMyListingsSeen(user.id, "offers");
              navigate("/my-offers");
              setProfileMenuOpen(false);
            }}
          >
            <HelpingHand className="w-4 h-4" />
            <span className="min-w-0 flex-1 text-left">
              {t("discover.myOffers", { defaultValue: "My offers" })}
            </span>
            {listingActivityDots.offers ? (
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label="New activity" />
            ) : null}
          </Button>
          <Button
            variant="ghost"
            className="justify-start gap-2 w-full text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={async () => {
              console.log("[BottomNav] Mobile Log out clicked");
              await signOut();
              setProfileMenuOpen(false);
            }}
          >
            <LogOut className="w-4 h-4" />
            {t("common.logOut")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (location.pathname === "/login") {
    return (
      <>
        {DesktopHeader}
        {MobileSignedInHeader}
        {showLooseAdminMenuButton ? (
          <AdminHeaderMenuButton
            className={cn(
              mobileHeaderIconClass,
              "fixed start-2 z-[80] md:hidden",
              "top-[max(0.35rem,env(safe-area-inset-top,0px))]",
            )}
          />
        ) : null}
        {ProfileMenuModal}
        {DesktopAppMenuModal}
        <NotificationsModal
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
        />
        {SharePostComposeModal}
      </>
    );
  }

  // Show loading state only if actively loading AND no user yet
  // If we have a user but profile fetch failed, still show nav on known pages
  if (isGuestPublicBrowse) {
    return (
      <>
        {DesktopHeader}
        {MobileSignedInHeader}
        <MobileSmartSearchOverlay
          open={mobileSearchOpen}
          onClose={() => setMobileSearchOpen(false)}
          onOpenNotifications={() => setGuestSignupOpen(true)}
        />
        <LandingSignupDialog
          open={guestSignupOpen}
          onOpenChange={setGuestSignupOpen}
          idPrefix="guest-browse-header-"
        />
        {SharePostComposeModal}
      </>
    );
  }

  if (loading && !user) {
    return composeOpen ? SharePostComposeModal : null;
  }

  // If no user at all, don't show nav (except onboarding)
  if (!user && location.pathname !== "/onboarding") {
    return composeOpen ? SharePostComposeModal : null;
  }

  // If we have user but no profile, show nav only on specific pages
  if (user && !profile && location.pathname !== "/onboarding") {
    // Allow nav on freelancer/client pages even without profile
    const allowedPaths = [
      "/freelancer/home",
      "/freelancer/explore",
      "/freelancer/jobs/match",
      "/freelancer/dashboard",
      "/freelancer/profile",
      "/freelancer/notifications",
      "/freelancer/active-jobs",
      "/client/home",
      "/client/explore",
      "/client/helpers/match",
      "/client/profile",
      "/client/create",
      "/client/jobs",
      "/client/active-jobs",
      "/posts",
      "/availability",
      "/freelancer/availability",
      "/public/posts",
      "/community/feed",
      "/liked",
      "/dashboard",
      "/recent-activity",
      "/messages",
      "/calendar",
    ];
    if (!allowedPaths.some((path) => location.pathname.startsWith(path))) {
      return composeOpen ? SharePostComposeModal : null;
    }
  }

  // On onboarding page, show basic navigation
  if (location.pathname === "/onboarding" && !profile) {
    return (
      <>
        {DesktopHeader}
        {MobileSignedInHeader}
        {showLooseAdminMenuButton ? (
          <AdminHeaderMenuButton
            className={cn(
              mobileHeaderIconClass,
              "fixed start-2 z-[80] md:hidden",
              "top-[max(0.35rem,env(safe-area-inset-top,0px))]",
            )}
          />
        ) : null}
        {ProfileMenuModal}
        {DesktopAppMenuModal}
        {!hideMobileBottomNav &&
          createPortal(
            <nav className={mobileNavPortalClass}>
              <div className={cn(mobileNavShellClass, "md:max-w-xs")}>
                {mobileNavGlowLayer}
                {mobileNavReadableLayer}
                <div className={mobileNavItemsRowClass}>
                  <div className={mobileTabLinkClass}>
                    <MobileTabItem active label={t("common.home")}>
                      <BottomNavHomeIcon className="h-7 w-7 text-zinc-950 dark:text-white" />
                    </MobileTabItem>
                  </div>
                </div>
              </div>
            </nav>,
            document.body,
          )}
        <NotificationsModal
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
        />
      </>
    );
  }

  // Signed-in navigation, including admins. Home opens the discover page.
  if (
    profile ||
    location.pathname.startsWith("/client") ||
    location.pathname.startsWith("/freelancer")
  ) {
    const isFreelancer = profile?.role === "freelancer";

    const profileTabPath = isFreelancer
      ? "/freelancer/profile"
      : "/client/profile";
    const publicProfilePath = viewerId ? `/profile/${viewerId}` : profileTabPath;
    const homePath = isFreelancer ? "/freelancer/home" : "/client/home";

    /**
     * Explore tab routes to the Community feed (the legacy Explore page is now
     * reachable from the Profile hub).
     */
    const explorePath = "/community/feed";
    const isExploreActive =
      location.pathname.startsWith("/community") ||
      location.pathname.startsWith("/public/posts");

    return (
      <>
        {DesktopHeader}
        {MobileSignedInHeader}
        {showLooseAdminMenuButton ? (
          <AdminHeaderMenuButton
            className={cn(
              mobileHeaderIconClass,
              "fixed start-2 z-[80] md:hidden",
              "top-[max(0.35rem,env(safe-area-inset-top,0px))]",
            )}
          />
        ) : null}
        {!hideMobileBottomNav &&
          createPortal(
            <nav
              className={cn(
                mobileNavPortalClass,
                isTablet && "bottom-nav-tablet-portal",
                tabletChatDock && "bottom-nav-tablet-chat-dock",
              )}
            >
              <div
                className={cn(
                  mobileNavShellClass,
                  isTablet && "bottom-nav-tablet-glass",
                )}
              >
                {mobileNavGlowLayer}
                {mobileNavReadableLayer}
                <div className={mobileNavItemsRowClass}>
                  {/* Home */}
                  {(() => {
                    const isActive = location.pathname.startsWith(homePath);
                    return (
                      <Link
                        to={homePath}
                        className={cn(
                          mobileTabLinkClass,
                          isActive
                            ? "text-zinc-950 dark:text-white"
                            : "text-zinc-950/85 hover:text-zinc-950 dark:text-white dark:hover:text-white",
                        )}
                        aria-label={t("common.home")}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <MobileTabItem active={isActive} label={t("common.home")}>
                          <BottomNavHomeIcon
                            active={isActive}
                            className={bottomNavTabGlyphClass(isActive)}
                          />
                        </MobileTabItem>
                      </Link>
                    );
                  })()}

                  {/* Explore (moved into old Liked slot) */}
                  <Link
                    to={explorePath}
                    className={cn(
                      mobileTabLinkClass,
                      isExploreActive
                        ? "text-zinc-950 dark:text-white"
                        : "text-zinc-950/85 hover:text-zinc-950 dark:text-white dark:hover:text-white",
                    )}
                    aria-current={isExploreActive ? "page" : undefined}
                    aria-label="Explore live feed"
                  >
                    <MobileTabItem active={isExploreActive} label={t("common.feed")}>
                      <BottomNavFeedIcon
                        active={isExploreActive}
                        className={bottomNavTabGlyphClass(isExploreActive)}
                      />
                    </MobileTabItem>
                  </Link>

                  <div className="bottom-nav-plus-spacer w-10 shrink-0 md:hidden" aria-hidden />

                  {/* Messages */}
                  {(() => {
                    const isActive = location.pathname.startsWith("/messages");
                    const inboxBadgeCount = unreadMessages;
                    const showMessageBadge = inboxBadgeCount > 0;
                    return (
                      <Link
                        to="/messages"
                        className={cn(
                          mobileTabLinkClass,
                          isActive
                            ? "text-zinc-950 dark:text-white"
                            : "text-zinc-950/85 hover:text-zinc-950 dark:text-white dark:hover:text-white",
                        )}
                        aria-label={t("common.messages")}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <MobileTabItem active={isActive} label={t("common.messages")}>
                          <div className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center">
                            <BottomNavMessagesTabIcon
                              active={isActive}
                              size={30}
                              className={cn(
                                isActive
                                  ? "text-zinc-950 dark:text-white"
                                  : "text-zinc-950/78 dark:text-white/75",
                              )}
                            />
                            {showMessageBadge && (
                              <span className="absolute -right-1.5 -top-[3px] z-10 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-white bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white dark:border-zinc-950">
                                {inboxBadgeCount > 9 ? "9+" : inboxBadgeCount}
                              </span>
                            )}
                          </div>
                        </MobileTabItem>
                      </Link>
                    );
                  })()}

                  {/* Profile: mobile + desktop avatar → own public profile */}
                  {(() => {
                    const isActive = location.pathname === publicProfilePath;
                    return (
                      <>
                        <Link
                          to={publicProfilePath}
                          className={cn(
                            "md:hidden",
                            mobileTabLinkClass,
                            isActive
                              ? "text-zinc-950 dark:text-white"
                              : "text-zinc-950/85 hover:text-zinc-950 dark:text-white dark:hover:text-white",
                          )}
                          aria-label="View your public profile"
                        >
                          <MobileTabItem active={isActive} label={t("common.profile")}>
                            <BottomNavProfileIcon
                              active={isActive}
                              className={bottomNavTabGlyphClass(isActive)}
                            />
                          </MobileTabItem>
                        </Link>

                        <Link
                          to={publicProfilePath}
                          className={cn(
                            "group hidden md:flex flex-col items-center justify-center p-1 rounded-2xl transition-all relative",
                            isActive
                              ? "text-zinc-950 dark:text-white"
                              : "text-zinc-950/65 hover:text-zinc-950 dark:text-white/70 dark:hover:text-white",
                          )}
                          aria-label="View your public profile"
                        >
                          <div className="relative flex h-[48px] w-[48px] shrink-0 items-center justify-center">
                            <BottomNavProfileIcon
                              active={isActive}
                              className={bottomNavTabGlyphClass(isActive)}
                            />
                          </div>
                        </Link>
                      </>
                    );
                  })()}
                </div>

                <div ref={plusMenuRef} className="bottom-nav-plus-anchor md:hidden">
                  <button
                    ref={plusButtonRef}
                    type="button"
                    data-guide={CREATE_GUIDE_ATTR}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlusMenuOpen((v) => !v);
                    }}
                    className={plusButtonClassName}
                    aria-expanded={plusMenuOpen}
                    aria-label="Open quick actions"
                  >
                    <Plus
                      className="bottom-nav-plus-glyph h-5 w-5 shrink-0"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                    <span className="sr-only">{t("common.create")}</span>
                  </button>
                </div>

                {plusMenuOpen
                  ? createPortal(
                    <div
                      ref={plusMenuPanelRef}
                      role="menu"
                      className={cn(plusMenuPanelClassName, "md:hidden")}
                    >
                      <div className="bottom-nav-plus-menu-glow" aria-hidden />
                      <div className="bottom-nav-plus-menu-readable" aria-hidden />
                      {renderPlusMenuItems()}
                    </div>,
                    document.body,
                  )
                  : null}

                {/* Safe area padding (desktop bar only; mobile uses nav pb) */}
                <div className="hidden h-[env(safe-area-inset-bottom,0px)] w-full md:block" />
              </div>
            </nav>,
            document.body,
          )}
        {ProfileMenuModal}
        {DesktopAppMenuModal}
        <MobileSmartSearchOverlay
          open={mobileSearchOpen}
          onClose={() => setMobileSearchOpen(false)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
        <NotificationsModal
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
        />
        {SharePostComposeModal}
      </>
    );
  }

  // Default fallback - show basic nav if user exists
  if (user) {
    return (
      <>
        {DesktopHeader}
        {MobileSignedInHeader}
        {showLooseAdminMenuButton ? (
          <AdminHeaderMenuButton
            className={cn(
              mobileHeaderIconClass,
              "fixed start-2 z-[80] md:hidden",
              "top-[max(0.35rem,env(safe-area-inset-top,0px))]",
            )}
          />
        ) : null}
        {!hideMobileBottomNav &&
          createPortal(
            <nav className={mobileNavPortalClass}>
              <div className={cn(mobileNavShellClass, "md:max-w-xs")}>
                {mobileNavGlowLayer}
                {mobileNavReadableLayer}
                <div className={mobileNavItemsRowClass}>
                  <div className={cn(mobileTabTouchClass, "rounded-2xl bg-slate-100/80 text-slate-400 dark:bg-zinc-800/80 dark:text-zinc-500 animate-pulse")}>
                    <Home className="h-7 w-7" />
                  </div>
                </div>
              </div>
            </nav>,
            document.body,
          )}
        {ProfileMenuModal}
        {DesktopAppMenuModal}
        <MobileSmartSearchOverlay
          open={mobileSearchOpen}
          onClose={() => setMobileSearchOpen(false)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
        <NotificationsModal
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
        />
        {SharePostComposeModal}
      </>
    );
  }

  return composeOpen ? SharePostComposeModal : null;
}
