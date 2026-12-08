import { useCallback, useEffect, useMemo, useState } from "react";
import { PanelRightOpen, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate, useParams } from "react-router-dom";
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
import { editOpenRequestPath, editProfilePostPath } from "@/lib/editPostPaths";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";
import { getProfilePostMediaItems } from "@/lib/profilePostMedia";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { applyPageSeo } from "@/lib/seo";
import {
  resolveSharedPostDescription,
  resolveSharedPostTitle,
  resolveSharedRequestTitle,
} from "@/lib/shareLandingMeta";
import { useTranslation } from "react-i18next";

type IsolatedKind = "offer" | "request" | "post";

export default function IsolatedFeedPostPage({ kind }: { kind: IsolatedKind }) {
  const { id: rawId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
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

  useEffect(() => {
    if (!focusedPost) return;
    const path =
      kind === "request"
        ? `/requests/${focusedPost.id}`
        : `/offers/${focusedPost.id}`;

    let title = "Post on tebnu";
    let description = "";
    if (focusedPost.source === "job_request") {
      title = resolveSharedRequestTitle(t, {
        generatedCopy: focusedPost.ai_generated_copy ?? null,
        serviceType: focusedPost.post_metadata?.category ?? focusedPost.row?.service_type,
        notes: focusedPost.caption,
      });
      description = resolveSharedPostDescription({
        generatedCopy: focusedPost.ai_generated_copy ?? null,
        caption: focusedPost.caption,
        title,
      });
    } else if (focusedPost.source === "post") {
      title = resolveSharedPostTitle(t, {
        generatedCopy: focusedPost.ai_generated_copy ?? null,
        postTypeId: focusedPost.post_type_id,
        postMetadata: focusedPost.post_metadata,
        caption: focusedPost.caption,
      });
      description = resolveSharedPostDescription({
        generatedCopy: focusedPost.ai_generated_copy ?? null,
        caption: focusedPost.caption,
        title,
      });
    }

    const imageItem =
      focusedPost.source === "post" || focusedPost.source === "job_request"
        ? getProfilePostMediaItems(focusedPost).find((item) => item.media_type === "image")
        : undefined;

    applyPageSeo({
      title,
      description,
      path,
      image: imageItem?.storage_path
        ? publicProfileMediaPublicUrl(imageItem.storage_path)
        : undefined,
    });
  }, [focusedPost, kind, t]);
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
            {user && focusedPost && focusedPost.author_id === user.id ? (
              <div className="mb-4 flex justify-end px-1.5 md:px-0">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      focusedPost.source === "job_request"
                        ? editOpenRequestPath(focusedPost.id)
                        : editProfilePostPath(focusedPost.id),
                    )
                  }
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-orange-600 px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-orange-700"
                >
                  <Pencil className="h-4 w-4" />
                  {kind === "request" ? "Edit request" : "Edit post"}
                </button>
              </div>
            ) : null}
            <ProfilePostsFeed
              appearance="discover"
              plainCards
              globalFeedLayout
              isolateFocusedPost
              focusPostId={postId}
              focusRequestId={requestId}
              filterPostTypeIds={
                kind === "request" ? ["request_help"] : undefined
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
