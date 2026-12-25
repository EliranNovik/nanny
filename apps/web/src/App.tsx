import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigationType,
  useParams,
  useLocation,
} from "react-router-dom";
import { AppSafeAreaSync } from "@/components/AppSafeAreaSync";
import { DocumentScrollOverflowGate } from "@/components/DocumentScrollOverflowGate";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { DiscoverHomeScrollHeaderProvider } from "@/context/DiscoverHomeScrollHeaderContext";
import {
  DesktopSidePanelProvider,
  useDesktopSidePanel,
} from "@/context/DesktopSidePanelContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ReportIssueProvider } from "@/context/ReportIssueContext";
import { trackEvent } from "@/lib/analytics";
import { ConfigCheck } from "@/components/ConfigCheck";
import { BottomNav } from "@/components/BottomNav";
import { ToastProvider } from "@/components/ui/toast";
import { NotificationListener } from "@/components/NotificationListener";
import { IncomingRequestToastListener } from "@/components/IncomingRequestToastListener";
import { ReportIssueModal } from "@/components/ReportIssueModal";
import { AiFeaturesPopup } from "@/components/AiFeaturesPopup";
import { CommunitySpotlightGuide } from "@/components/CommunitySpotlightGuide";
import { NewUserFirstPostPopup } from "@/components/NewUserFirstPostPopup";
import { MagicLinkPasswordPrompt } from "@/components/MagicLinkPasswordPrompt";
import { SessionAnalyticsInit } from "@/components/SessionAnalyticsInit";
import { AppBootSplash } from "@/components/AppBootSplash";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DocumentLocaleSync } from "@/components/i18n/DocumentLocaleSync";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
    },
  },
});

// Pages (Landing, Login, Onboarding kept eager for instant first-screen mount)
import LoginPage from "@/pages/LoginPage";
import LandingPage from "@/pages/LandingPage";
import OnboardingPage from "@/pages/OnboardingPage";

const AboutPage = lazy(() => import("@/pages/AboutPage"));
const ContactPage = lazy(() => import("@/pages/ContactPage"));
const UnsubscribePage = lazy(() => import("@/pages/UnsubscribePage"));
const StoriesLibraryPage = lazy(() => import("@/pages/stories/StoriesLibraryPage"));
const StoryDetailPage = lazy(() => import("@/pages/stories/StoryDetailPage"));
const WatchRedirectPage = lazy(() => import("@/pages/stories/WatchRedirectPage"));
const LegalPage = lazy(() => import("@/pages/LegalPage"));
const CreateJobPage = lazy(() => import("@/pages/client/CreateJobPage"));
const ConfirmedListPage = lazy(() => import("@/pages/client/ConfirmedListPage"));
const FreelancerAvailabilityLivePage = lazy(() => import("./pages/freelancer/FreelancerAvailabilityLivePage"));
const DashboardPage = lazy(() => import("@/pages/client/DashboardPage"));
const RecentActivityPage = lazy(() => import("@/pages/RecentActivityPage"));
const MyRequestsPage = lazy(() => import("@/pages/MyRequestsPage"));
const MyOffersPage = lazy(() => import("@/pages/MyOffersPage"));
const ClientHomePage = lazy(() => import("@/pages/client/ClientHomePage"));
const HelpersPage = lazy(() => import("@/pages/client/HelpersPage"));
const HelpersMatchPage = lazy(() => import("@/pages/client/HelpersMatchPage"));
const ExplorePage = lazy(() => import("@/pages/explore/ExplorePage"));
const FreelancerJobsMatchPage = lazy(() => import("@/pages/freelancer/FreelancerJobsMatchPage"));
const LikedRedirectPage = lazy(() => import("@/pages/LikedRedirectPage"));
const ClientProfileLayout = lazy(() => import("@/pages/client/profile/ClientProfileLayout"));
const ClientProfileHub = lazy(() => import("@/pages/client/profile/ClientProfileHub"));
const ClientProfilePersonalPage = lazy(() => import("@/pages/client/profile/ClientProfilePersonalPage"));
const ClientProfileServicesPage = lazy(() => import("@/pages/client/profile/ClientProfileServicesPage"));
const ClientProfileAppearancePage = lazy(() => import("@/pages/client/profile/ClientProfileAppearancePage"));
const ProfileAppLanguagePage = lazy(() =>
  import("@/components/profile/ProfileAppLanguagePage").then((m) => ({ default: m.ProfileAppLanguagePage })),
);
const ProfileAccountPage = lazy(() =>
  import("@/components/profile/ProfileAccountPage").then((m) => ({ default: m.ProfileAccountPage })),
);
const ClientProfileSavedPage = lazy(() => import("@/pages/client/profile/ClientProfileSavedPage"));
const ClientProfileEventsPage = lazy(() => import("@/pages/client/profile/ClientProfileEventsPage"));
const PublicProfileMediaManagePage = lazy(() => import("@/pages/profile/PublicProfileMediaManagePage"));
const MessagesPage = lazy(() => import("@/pages/MessagesPage"));
const FreelancerProfileLayout = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileLayout"));
const FreelancerProfileHub = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileHub"));
const FreelancerProfilePersonalPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfilePersonalPage"));
const FreelancerProfileAvailabilityPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileAvailabilityPage"));
const FreelancerProfileAboutPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileAboutPage"));
const FreelancerProfileServicesPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileServicesPage"));
const FreelancerProfileLanguagesPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileLanguagesPage"));
const FreelancerProfileExperiencePage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileExperiencePage"));
const FreelancerProfileRatesPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileRatesPage"));
const FreelancerProfileAppearancePage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileAppearancePage"));
const FreelancerProfileSavedPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileSavedPage"));
const FreelancerProfileEventsPage = lazy(() => import("@/pages/freelancer/profile/FreelancerProfileEventsPage"));
const FreelancerDashboardPage = lazy(() => import("@/pages/freelancer/DashboardPage"));
const FreelancerHomePage = lazy(() => import("@/pages/freelancer/FreelancerHomePage"));
const UnifiedJobsPage = lazy(() => import("@/pages/jobs/UnifiedJobsPage"));
const CommunityPostsPage = lazy(() => import("@/pages/CommunityPostsPage"));
const PostAvailabilityNowPage = lazy(() => import("@/pages/PostAvailabilityNowPage"));
const CommunityPostHireInterestsPage = lazy(() => import("@/pages/CommunityPostHireInterestsPage"));
const PublicCommunityPostsPage = lazy(() => import("@/pages/PublicCommunityPostsPage"));
const ChatPage = lazy(() => import("@/pages/ChatPage"));
const CalendarPage = lazy(() => import("@/pages/CalendarPage"));
const AdminPage = lazy(() => import("@/pages/admin/AdminPage"));
const AdminActiveJobsPage = lazy(() => import("@/pages/admin/AdminActiveJobsPage"));
const AdminRequestedJobsPage = lazy(() => import("@/pages/admin/AdminRequestedJobsPage"));
const AdminCompletedJobsPage = lazy(() => import("@/pages/admin/AdminCompletedJobsPage"));
const AdminUsersPage = lazy(() => import("@/pages/admin/AdminUsersPage"));
const AdminStatisticsPage = lazy(() => import("@/pages/admin/AdminStatisticsPage"));
const AdminPostsPage = lazy(() => import("@/pages/admin/AdminPostsPage"));
const AdminAiBotPage = lazy(() => import("@/pages/admin/AdminAiBotPage"));
const AdminFlaggedPostsPage = lazy(() => import("@/pages/admin/AdminFlaggedPostsPage"));
const AdminEngagementPage = lazy(() => import("@/pages/admin/engagement/AdminEngagementPage"));
const AdminEngagementJourneyPage = lazy(() => import("@/pages/admin/engagement/AdminEngagementJourneyPage"));
const AdminEngagementUserPage = lazy(() => import("@/pages/admin/engagement/AdminEngagementUserPage"));
const AdminMemberPage = lazy(() => import("@/pages/admin/AdminMemberPage"));
const AdminMemberJobsPage = lazy(() => import("@/pages/admin/AdminMemberJobsPage"));
const AdminMemberFlagsPage = lazy(() => import("@/pages/admin/AdminMemberFlagsPage"));
const PaymentsPage = lazy(() => import("@/pages/PaymentsPage"));
const PastJobDetailsPage = lazy(() => import("@/pages/jobs/PastJobDetailsPage"));
const PublicProfilePage = lazy(() => import("@/pages/PublicProfilePage"));
const GlobalPostsPage = lazy(() => import("@/pages/GlobalPostsPage"));
const IsolatedFeedPostPage = lazy(() => import("@/pages/IsolatedFeedPostPage"));
const DiscoverCategoryBrowsePage = lazy(() => import("@/pages/DiscoverCategoryBrowsePage"));
const SearchPage = lazy(() => import("@/pages/SearchPage"));
const BrowseRequestsPage = lazy(() => import("@/pages/BrowseRequestsPage"));
const EditFeedPostPage = lazy(() => import("@/pages/EditFeedPostPage"));
const LegacySharedPostRedirect = lazy(() =>
  import("@/pages/SharedContentLandingPage").then((m) => ({ default: m.LegacySharedPostRedirect })),
);
const LegacySharedRequestRedirect = lazy(() =>
  import("@/pages/SharedContentLandingPage").then((m) => ({ default: m.LegacySharedRequestRedirect })),
);
const GroupInviteLandingPage = lazy(() => import("@/pages/GroupInviteLandingPage"));
const KycVerificationPage = lazy(() => import("@/pages/KycVerificationPage"));
import { KycGateProvider } from "@/context/KycGateContext";
import { GuestAuthPromptProvider } from "@/context/GuestAuthPromptContext";
import { KycRestrictedRoute } from "@/components/KycRestrictedRoute";
import { DesktopSidePanel } from "@/components/nav/DesktopSidePanel";
import { Footer } from "@/components/Footer";
import { cn } from "@/lib/utils";
import { LegalAcceptanceGate } from "@/components/LegalAcceptanceGate";
import { BanGate } from "@/components/BanGate";
import { useAuthenticatedShellLayout } from "@/hooks/useAuthenticatedShellLayout";

// Protected route wrapper
function ProtectedRoute({
  children,
  skipKycGate = false,
}: {
  children: React.ReactNode;
  skipKycGate?: boolean;
}) {
  const { user, loading } = useAuth();

  if (loading && !user) {
    return <AppBootSplash />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  void skipKycGate;

  return <LegalAcceptanceGate>{children}</LegalAcceptanceGate>;
}

// Protected admin route wrapper
function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { profile, user, loading } = useAuth();

  if (loading && (!user || !profile)) {
    return <AppBootSplash />;
  }

  if (!user || !profile || !profile.is_admin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

// Redirect based on role
function RoleRedirect() {
  const { profile, loading, user, profileResolved } = useAuth();

  if (loading || (user && !profileResolved)) {
    return <AppBootSplash />;
  }

  if (!profile) {
    return <Navigate to="/onboarding" replace />;
  }

  // Admin users go to admin page
  if (profile.is_admin) {
    return <Navigate to="/admin" replace />;
  }

  if (profile.role === "client") {
    return <Navigate to="/client/home" replace />;
  }

  return <Navigate to="/freelancer/home" replace />;
}

/**
 * `/` — marketing for everyone when chosen in-app (PUSH).
 * Signed-in users are sent to role home only on direct entry (POP) or redirects (REPLACE), e.g. first load at `/` or `/login` → `/`.
 */
function RedirectJobConfirmedToLive() {
  const { jobId } = useParams<{ jobId: string }>();
  return <Navigate to={`/requests/${encodeURIComponent(jobId ?? "")}/live`} replace />;
}

function RedirectClientJobLiveToRequest() {
  const { jobId } = useParams<{ jobId: string }>();
  const location = useLocation();
  return (
    <Navigate
      to={`/requests/${encodeURIComponent(jobId ?? "")}/live`}
      replace
      state={location.state}
    />
  );
}

function RedirectOpenRequestToCanonical() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  return (
    <Navigate
      to={`/requests/${encodeURIComponent(id ?? "")}${location.search}${location.hash}`}
      replace
      state={location.state}
    />
  );
}

function RedirectOpenRequestEditToCanonical() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/requests/${encodeURIComponent(id ?? "")}/edit`} replace />;
}

/** Mobile push deep link `/jobs/<id>/open` (new_request / new_match). */
function RedirectJobOpenToRequest() {
  const { jobId } = useParams<{ jobId: string }>();
  return <Navigate to={`/requests/${encodeURIComponent(jobId ?? "")}`} replace />;
}

function RootRoute() {
  const { user, loading } = useAuth();
  const navigationType = useNavigationType();

  // Paint the landing page immediately. Signed-in visitors are sent home only
  // after the session is known, so guests are not held on the boot splash.
  if (!loading && user && navigationType !== "PUSH") {
    return (
      <ProtectedRoute>
        <RoleRedirect />
      </ProtectedRoute>
    );
  }

  return <LandingPage />;
}

/**
 * Pages that should stay mounted across navigation to avoid reload flashes.
 * They are rendered permanently but hidden via CSS when not on their route.
 */
const KEEP_ALIVE_ROUTES = [
  "/client/helpers",
  "/freelancer/jobs/match",
  "/messages",
];

function KeepAlivePages() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [feedKeepAliveMounted, setFeedKeepAliveMounted] = useState(
    () => pathname === "/community/feed",
  );
  const [helpersKeepAliveMounted, setHelpersKeepAliveMounted] = useState(
    () => pathname === "/client/helpers",
  );

  useEffect(() => {
    if (pathname === "/community/feed") {
      setFeedKeepAliveMounted(true);
    }
    if (pathname === "/client/helpers") {
      setHelpersKeepAliveMounted(true);
    }
  }, [pathname]);

  const baseRoutes = user
    ? KEEP_ALIVE_ROUTES.filter((r) => r !== "/client/helpers" || helpersKeepAliveMounted)
    : helpersKeepAliveMounted
      ? ["/client/helpers"]
      : [];
  const routes = feedKeepAliveMounted
    ? [...baseRoutes, "/community/feed"]
    : baseRoutes;
  if (routes.length === 0) return null;

  return (
    <>
      {routes.map((route) => {
        const isActive = pathname === route ||
          pathname.startsWith(route + "?") ||
          // Match /messages/:conversationId sub-routes under the /messages keep-alive slot
          (route === "/messages" && pathname.startsWith("/messages/"));
        return (
          <div
            key={route}
            aria-hidden={!isActive}
            className={
              isActive && route === "/messages"
                ? "flex min-h-0 flex-1 flex-col md:h-full"
                : undefined
            }
            style={isActive ? undefined : { display: "none", visibility: "hidden", pointerEvents: "none" }}
          >
            {route === "/client/helpers" && <HelpersPage />}
            {route === "/freelancer/jobs/match" && <FreelancerJobsMatchPage />}
            {route === "/messages" && <MessagesPage />}
            {route === "/community/feed" && <GlobalPostsPage />}
          </div>
        );
      })}
    </>
  );
}

/**
 * Wraps page content with top padding so it clears the fixed BottomNav header.
 * Mobile + desktop: solid fixed header bar; shell uses --app-mobile-header-stack.
 */
function PageLayoutWithHeader() {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const { collapsed: desktopSidePanelCollapsed } = useDesktopSidePanel();
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  useEffect(() => {
    if (!user?.id || isAdminPath) return;
    trackEvent("page.view", { path: pathname });
  }, [user?.id, pathname, isAdminPath]);
  const { showRail } = useAuthenticatedShellLayout({
    pathname,
    search,
    isAdmin: isAdminPath,
  });
  const isMessagesPath =
    pathname === "/messages" || pathname.startsWith("/messages/");
  const railNarrow = desktopSidePanelCollapsed && !isMessagesPath;
  // Sidebar "Explore" opens /community/feed (dedicated /explore routes also count).
  const isExplorePath =
    pathname === "/community/feed" ||
    pathname.startsWith("/community/") ||
    pathname.startsWith("/public/posts") ||
    pathname === "/client/explore" ||
    pathname === "/freelancer/explore";
  const isProfileSettingsPath =
    /^\/(client|freelancer)\/profile\/(personal|services|appearance|account|language|availability|about|languages|experience|rates)(\/|$)/.test(
      pathname,
    );
  const isProfilePath =
    !isProfileSettingsPath &&
    (pathname === "/client/profile" ||
      pathname.startsWith("/client/profile/") ||
      pathname === "/freelancer/profile" ||
      pathname.startsWith("/freelancer/profile/") ||
      pathname.startsWith("/profile/"));
  const isFindHelperPath =
    pathname === "/client/helpers" ||
    pathname.startsWith("/client/helpers/") ||
    pathname === "/freelancer/jobs/match" ||
    pathname.startsWith("/freelancer/jobs/");
  const isPostDetailPath =
    pathname.startsWith("/offers/") ||
    pathname.startsWith("/open-requests/") ||
    pathname.startsWith("/posts/") ||
    pathname.startsWith("/requests/") ||
    pathname.startsWith("/browse/") ||
    pathname === "/searchpage" ||
    pathname.startsWith("/searchpage/") ||
    pathname === "/browse-requests" ||
    pathname.startsWith("/browse-requests/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/r/");
  const isHomePath =
    pathname === "/client/home" || pathname === "/freelancer/home";
  const isSearchPage =
    pathname === "/searchpage" ||
    pathname.startsWith("/searchpage/") ||
    pathname === "/browse-requests" ||
    pathname.startsWith("/browse-requests/");
  const isCategoryBrowse = pathname.startsWith("/browse/");
  /** Search, category browse, guest post feed, and guest post detail stay public, with the same framed card as signed-in pages. */
  const guestBrowseShell =
    isSearchPage ||
    isCategoryBrowse ||
    (!user &&
      (pathname === "/community/feed" ||
        pathname.startsWith("/community/feed/") ||
        pathname === "/client/helpers" ||
        pathname.startsWith("/offers/") ||
        pathname.startsWith("/open-requests/") ||
        pathname.startsWith("/posts/") ||
        pathname.startsWith("/requests/") ||
        pathname.startsWith("/p/") ||
        pathname.startsWith("/r/")));
  /** Guests have no app header or sidebar, so post detail should use the full viewport. */
  const guestPostDetail = !user && isPostDetailPath && !guestBrowseShell;
  const signedInAppCard = !!user && showRail && !guestPostDetail && !isMessagesPath && !isAdminPath;
  const shouldHideDesktopFooter =
    isMessagesPath ||
    isExplorePath ||
    isProfilePath ||
    isFindHelperPath ||
    isPostDetailPath ||
    isHomePath ||
    /^\/client\/jobs\/[^/]+\/(live|confirmed)\/?$/.test(pathname) ||
    /^\/requests\/[^/]+\/live\/?$/.test(pathname) ||
    /^\/freelancer\/availability\/[^/]+\/live\/?$/.test(pathname) ||
    pathname === "/client/create" ||
    pathname.startsWith("/client/create/") ||
    pathname.startsWith("/chat/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/");
  // Show marketing footer on profile settings pages (desktop + mobile).
  const shouldShowMobileFooter = isProfileSettingsPath;

  // When on a keep-alive route, render the persistent page instead of the Outlet
  const isKeepAliveRoute = (user ? [...KEEP_ALIVE_ROUTES, "/community/feed"] : ["/client/helpers", "/community/feed"]).some(
    (r) => pathname === r ||
      pathname.startsWith(r + "?") ||
      (r === "/messages" && pathname.startsWith("/messages/")),
  );

  return (
    <div className={cn(
      "app-main-scroll-pad app-content-below-fixed-header app-wide-desktop-content",
      !user && "app-guest-no-bottom-pad",
      isAdminPath && "app-admin-shell",
      /* Canvas matches the sidebar so the main card's margins read as one frame. */
      guestPostDetail && "bg-white dark:bg-[#101214]",
      (signedInAppCard || guestBrowseShell) && "bg-[#F4F4F5] dark:bg-[#0c0a09]",
      isAdminPath
        ? "min-h-[100dvh] md:h-[100dvh] md:min-h-0 md:overflow-hidden"
        : "min-h-[100dvh] min-h-[-webkit-fill-available]",
    )}>
      <div className={isAdminPath ? "min-h-[100dvh] md:h-full md:min-h-0 md:overflow-hidden" : "min-h-[100dvh] min-h-[-webkit-fill-available]"}>
        {/* On desktop, leave room for the fixed left panel (DesktopSidePanel is mounted in App). */}
        <div
          className={cn(
            "min-w-0 app-mobile-scroll-top-clearance",
            isAdminPath && "md:h-full md:min-h-0 md:overflow-hidden",
            !isAdminPath && showRail && !guestPostDetail && !!user
              ? railNarrow
                ? "app-tablet-rail-offset"
                : "app-side-panel-offset"
              : isAdminPath
                ? "app-side-panel-offset"
                : "",
            isAdminPath ? "app-side-panel-offset" : "",
          )}
        >
          <div
            className={cn(
              (signedInAppCard || guestBrowseShell) && "app-main-card",
            )}
          >
            {(signedInAppCard || guestBrowseShell) ? (
              <div
                aria-hidden
                className="pointer-events-none sticky top-16 z-[45] hidden h-0 w-full md:block"
              >
                <div className="relative h-7 w-full">
                  <div className="app-main-card-corner-tl" />
                  <div className="app-main-card-corner-tr" />
                </div>
              </div>
            ) : null}
            {/* Always-mounted keep-alive pages */}
            <KeepAlivePages />
            {/* Normal outlet — hidden when a keep-alive route is active */}
            {!isKeepAliveRoute && <Outlet />}
          </div>
        </div>
        {!shouldHideDesktopFooter ? (
          <div
            className={cn(
              "relative z-[201] w-full",
              shouldShowMobileFooter ? "block" : "hidden md:block",
            )}
          >
            <Footer />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <Suspense fallback={<AppBootSplash />}>
      <Routes>
        {/* Landing & marketing — landing-style header, no app layout padding */}
        <Route path="/" element={<RootRoute />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />
        <Route path="/stories" element={<StoriesLibraryPage />} />
        <Route path="/stories/:slug" element={<StoryDetailPage />} />
        <Route path="/watch" element={<WatchRedirectPage />} />
        <Route path="/terms" element={<LegalPage />} />
        <Route path="/disclaimer" element={<LegalPage />} />
        <Route path="/privacy" element={<LegalPage />} />
        <Route path="/cookies" element={<LegalPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<OnboardingPage />} />
        <Route path="/signup" element={<Navigate to="/register" replace />} />
        <Route path="/auth/callback" element={<LoginPage oauthCallback />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route
          path="/onboarding/verify"
          element={
            <ProtectedRoute skipKycGate>
              <KycVerificationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/client/profile/account/verify"
          element={
            <ProtectedRoute skipKycGate>
              <KycVerificationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/freelancer/profile/account/verify"
          element={
            <ProtectedRoute skipKycGate>
              <KycVerificationPage />
            </ProtectedRoute>
          }
        />

        {/* All other routes: layout adds top padding for fixed header */}
        <Route element={<PageLayoutWithHeader />}>
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages/:conversationId"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route path="/public/posts" element={<PublicCommunityPostsPage />} />
          <Route path="/community/feed" element={<GlobalPostsPage />} />
          <Route path="/offers/:id" element={<IsolatedFeedPostPage kind="offer" />} />
          <Route path="/open-requests/:id" element={<RedirectOpenRequestToCanonical />} />
          <Route
            path="/posts/:id/edit"
            element={
              <ProtectedRoute>
                <EditFeedPostPage kind="post" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/open-requests/:id/edit"
            element={<RedirectOpenRequestEditToCanonical />}
          />
          <Route
            path="/requests/:id/edit"
            element={
              <ProtectedRoute>
                <EditFeedPostPage kind="request" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests/:jobId/live"
            element={
              <ProtectedRoute>
                <ConfirmedListPage />
              </ProtectedRoute>
            }
          />
          <Route path="/posts/:id" element={<LegacySharedPostRedirect />} />
          <Route path="/requests/:id" element={<IsolatedFeedPostPage kind="request" />} />
          <Route path="/groups/:id/invite" element={<GroupInviteLandingPage />} />
          <Route path="/groups/:id" element={<GroupInviteLandingPage />} />
          <Route path="/p/:id" element={<LegacySharedPostRedirect />} />
          <Route path="/r/:id" element={<LegacySharedRequestRedirect />} />
          {/* Client routes */}
          <Route
            path="/client/home"
            element={
              <ProtectedRoute>
                <ClientHomePage />
              </ProtectedRoute>
            }
          />
          <Route path="/browse/:categoryId" element={<DiscoverCategoryBrowsePage />} />
          <Route path="/browse/:categoryId/:citySlug" element={<DiscoverCategoryBrowsePage />} />
          <Route path="/searchpage" element={<SearchPage />} />
          <Route path="/browse-requests" element={<BrowseRequestsPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recent-activity"
            element={
              <ProtectedRoute>
                <RecentActivityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-requests"
            element={
              <ProtectedRoute>
                <MyRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-offers"
            element={
              <ProtectedRoute>
                <MyOffersPage />
              </ProtectedRoute>
            }
          />
          <Route path="/client/helpers" element={<HelpersPage />} />
          <Route
            path="/client/helpers/match"
            element={
              <ProtectedRoute>
                <HelpersMatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/explore"
            element={
              <ProtectedRoute>
                <ExplorePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freelancer/explore"
            element={
              <ProtectedRoute>
                <ExplorePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freelancer/jobs/match"
            element={
              <ProtectedRoute>
                <FreelancerJobsMatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/create"
            element={
              <ProtectedRoute>
                <CreateJobPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/posts"
            element={
              <ProtectedRoute>
                <CommunityPostsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/availability/post-now"
            element={
              <ProtectedRoute>
                <KycRestrictedRoute action="go_live">
                  <PostAvailabilityNowPage />
                </KycRestrictedRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/availability"
            element={
              <ProtectedRoute>
                <CommunityPostsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/availability/post/:postId/hires"
            element={
              <ProtectedRoute>
                <CommunityPostHireInterestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/liked"
            element={
              <ProtectedRoute>
                <LikedRedirectPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/jobs/:jobId/live"
            element={
              <ProtectedRoute>
                <RedirectClientJobLiveToRequest />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/jobs/:jobId/confirmed"
            element={
              <ProtectedRoute>
                <RedirectJobConfirmedToLive />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/profile"
            element={
              <ProtectedRoute>
                <ClientProfileLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<ClientProfileHub />} />
            <Route path="saved" element={<ClientProfileSavedPage />} />
            <Route path="events" element={<ClientProfileEventsPage />} />
            <Route path="gallery" element={<PublicProfileMediaManagePage />} />
            <Route path="personal" element={<ClientProfilePersonalPage />} />
            <Route path="services" element={<ClientProfileServicesPage />} />
            <Route path="appearance" element={<ClientProfileAppearancePage />} />
            <Route path="account" element={<ProfileAccountPage />} />
            <Route path="language" element={<ProfileAppLanguagePage />} />
          </Route>

          {/* Freelancer routes */}
          <Route
            path="/freelancer/home"
            element={
              <ProtectedRoute>
                <FreelancerHomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freelancer/availability/:postId/live"
            element={
              <ProtectedRoute>
                <FreelancerAvailabilityLivePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freelancer/dashboard"
            element={
              <ProtectedRoute>
                <FreelancerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/freelancer/profile"
            element={
              <ProtectedRoute>
                <FreelancerProfileLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<FreelancerProfileHub />} />
            <Route path="saved" element={<FreelancerProfileSavedPage />} />
            <Route path="events" element={<FreelancerProfileEventsPage />} />
            <Route path="gallery" element={<PublicProfileMediaManagePage />} />
            <Route path="personal" element={<FreelancerProfilePersonalPage />} />
            <Route
              path="availability"
              element={<FreelancerProfileAvailabilityPage />}
            />
            <Route path="about" element={<FreelancerProfileAboutPage />} />
            <Route path="services" element={<FreelancerProfileServicesPage />} />
            <Route
              path="languages"
              element={<FreelancerProfileLanguagesPage />}
            />
            <Route
              path="experience"
              element={<FreelancerProfileExperiencePage />}
            />
            <Route path="rates" element={<FreelancerProfileRatesPage />} />
            <Route
              path="appearance"
              element={<FreelancerProfileAppearancePage />}
            />
            <Route path="account" element={<ProfileAccountPage />} />
            <Route path="language" element={<ProfileAppLanguagePage />} />
          </Route>
          <Route
            path="/freelancer/profile/edit"
            element={<Navigate to="/freelancer/profile" replace />}
          />

          <Route
            path="/profile/:userId"
            element={<PublicProfilePage />}
          />

          {/* Shared routes */}
          <Route
            path="/jobs"
            element={
              <ProtectedRoute>
                <UnifiedJobsPage />
              </ProtectedRoute>
            }
          />
          <Route path="/jobs/:jobId/open" element={<RedirectJobOpenToRequest />} />
          <Route
            path="/jobs/:jobId/details"
            element={
              <ProtectedRoute>
                <PastJobDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client/active-jobs"
            element={<Navigate to="/jobs" replace />}
          />
          <Route
            path="/freelancer/active-jobs"
            element={<Navigate to="/jobs" replace />}
          />
          <Route
            path="/freelancer/notifications"
            element={<Navigate to="/jobs" replace />}
          />
          <Route
            path="/calendar"
            element={
              <ProtectedRoute>
                <CalendarPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payments"
            element={
              <ProtectedRoute>
                <PaymentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chat/:conversationId"
            element={
              <ProtectedRoute>
                <ChatPage />
              </ProtectedRoute>
            }
          />

          {/* Admin routes */}
          <Route
            path="/admin"
            element={
              <ProtectedAdminRoute>
                <AdminPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/jobs/active"
            element={
              <ProtectedAdminRoute>
                <AdminActiveJobsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/jobs/requested"
            element={
              <ProtectedAdminRoute>
                <AdminRequestedJobsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/jobs/completed"
            element={
              <ProtectedAdminRoute>
                <AdminCompletedJobsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedAdminRoute>
                <AdminUsersPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/members/:userId/flags"
            element={
              <ProtectedAdminRoute>
                <AdminMemberFlagsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/members/:userId/jobs/:side"
            element={
              <ProtectedAdminRoute>
                <AdminMemberJobsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/members/:userId/:rubric"
            element={
              <ProtectedAdminRoute>
                <AdminMemberPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/members/:userId"
            element={
              <ProtectedAdminRoute>
                <AdminMemberPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/statistics"
            element={
              <ProtectedAdminRoute>
                <AdminStatisticsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/posts"
            element={
              <ProtectedAdminRoute>
                <AdminPostsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/ai-bot"
            element={
              <ProtectedAdminRoute>
                <AdminAiBotPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/flagged"
            element={
              <ProtectedAdminRoute>
                <AdminFlaggedPostsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/engagement"
            element={
              <ProtectedAdminRoute>
                <AdminEngagementPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/engagement/journeys/:id"
            element={
              <ProtectedAdminRoute>
                <AdminEngagementJourneyPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/engagement/users/:userId"
            element={
              <ProtectedAdminRoute>
                <AdminEngagementUserPage />
              </ProtectedAdminRoute>
            }
          />

          {/* Default redirect for authenticated users */}
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <RoleRedirect />
              </ProtectedRoute>
            }
          />

          {/* Catch all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <>
      <ConfigCheck />
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <DocumentScrollOverflowGate />
            <AppSafeAreaSync />
            <DocumentLocaleSync />
            <ToastProvider>
              <AuthProvider>
                <BanGate>
                  <GuestAuthPromptProvider>
                    <KycGateProvider>
                      <SessionAnalyticsInit />
                      <DiscoverHomeScrollHeaderProvider>
                        <DesktopSidePanelProvider>
                          <ReportIssueProvider>
                            <NotificationListener />
                            <IncomingRequestToastListener />
                            <AppRoutes />
                            {/* Global so admin hamburger works on marketing pages like /stories */}
                            <DesktopSidePanel />
                            <BottomNav />
                            <ReportIssueModal />
                            <CommunitySpotlightGuide />
                            <NewUserFirstPostPopup />
                            <MagicLinkPasswordPrompt />
                            <AiFeaturesPopup />
                          </ReportIssueProvider>
                        </DesktopSidePanelProvider>
                      </DiscoverHomeScrollHeaderProvider>
                    </KycGateProvider>
                  </GuestAuthPromptProvider>
                </BanGate>
              </AuthProvider>
            </ToastProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </>
  );
}
