import { useCallback, useEffect, useMemo, useState } from "react";
import { PanelRightOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useParams } from "react-router-dom";
import { PageFrame } from "@/components/page-frame";
import {
  AuthorPostsSidePanel,
  AuthorPostsSidePanelSkeleton,
} from "@/components/community/AuthorPostsSidePanel";
import { GuestCommunityFeedAside } from "@/components/GuestCommunityFeedAside";
import { Footer } from "@/components/Footer";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import {
  ProfilePostsFeed,
  type FeedPost,
} from "@/components/profile/ProfilePostsFeed";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { useTabletViewport } from "@/hooks/useIsTabletViewport";
import { parseProfilePostShareId } from "@/lib/profilePostShare";
import { parseJobRequestShareId } from "@/lib/jobRequestShare";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";

type IsolatedKind = "offer" | "request" | "post";

export default function IsolatedFeedPostPage({ kind }: { kind: IsolatedKind }) {
  const { id: rawId } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { isTablet } = useTabletViewport();
  const [focusedPost, setFocusedPost] = useState<FeedPost | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const onChange = (e: MediaQueryListEvent) => setSidePanelOpen(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const postId = kind === "request" ? null : parseProfilePostShareId(rawId);
  const requestId = kind === "request" ? parseJobRequestShareId(rawId) : null;

  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile]);

  const handleFocusedPostResolved = useCallback((post: FeedPost | null) => {
    if (post) setFocusedPost(post);
  }, []);
  const selectedPanelKey = postId
    ? `post:${postId}`
    : requestId
      ? `job_request:${requestId}`
      : null;

  return (
    <PageFrame
      variant="fullBleed"
      frameName="isolated-feed-post"
      data-guest-post-detail={!user ? "" : undefined}
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden max-md:!min-h-0 md:h-full",
        !user && "bg-white dark:bg-[#101214]",
      )}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white dark:bg-[#101214] md:flex-row">
        {!user ? (
          <GuestCommunityFeedAside
            expanded
            flushTop
            onFindHelp={() => openGuestAuthPrompt({ variant: "create" })}
            onOfferHelp={() => openGuestAuthPrompt({ variant: "engage" })}
          />
        ) : null}
        <main className="min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className={user ? "mx-auto w-full max-w-5xl px-1.5 pb-24 pt-4 md:px-6 md:pb-10" : "w-full px-4 pb-24 pt-4 md:px-8 md:pb-10"}>
            <ProfilePostsFeed
              appearance="discover"
              plainCards
              globalFeedLayout
              isolateFocusedPost
              focusPostId={postId}
              focusRequestId={requestId}
              filterPostTypeIds={
                kind === "offer"
                  ? ["offer_service"]
                  : kind === "request"
                    ? ["request_help"]
                    : undefined
              }
              externalFavoritesSidePanel
              viewerLocation={viewerLocation}
              onFocusedPostResolved={handleFocusedPostResolved}
              detailStackLayout
            />
            <div className="mt-10 border-t border-zinc-200/75 pt-8 dark:border-zinc-800">
              {kind === "request" ? (
                <DiscoverHomePostedHelpRequests
                  viewerLocation={viewerLocation}
                  layout="carousel"
                />
              ) : (
                <DiscoverHomeOffersForYou
                  viewerLocation={viewerLocation}
                  showSortButton={false}
                  layout="carousel"
                />
              )}
            </div>
          </div>
          <div className="mt-10 hidden md:block">
            <Footer />
          </div>
        </main>

        {isTablet && sidePanelOpen ? (
          focusedPost ? (
            <AuthorPostsSidePanel
              post={focusedPost}
              selectedKey={selectedPanelKey}
              onCollapse={() => setSidePanelOpen(false)}
            />
          ) : (
            <AuthorPostsSidePanelSkeleton onCollapse={() => setSidePanelOpen(false)} />
          )
        ) : null}

        {isTablet && !sidePanelOpen ? (
          <button
            type="button"
            onClick={() => setSidePanelOpen(true)}
            className="fixed end-4 top-20 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-700 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-white/10 dark:bg-zinc-900/85 dark:text-zinc-100"
            aria-label="Show author posts"
          >
            <PanelRightOpen className="h-5 w-5 rtl-flip-icon" strokeWidth={2.25} />
          </button>
        ) : null}
      </div>
    </PageFrame>
  );
}
