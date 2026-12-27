import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Loader2, PanelRightOpen, Pencil, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { PageFrame } from "@/components/page-frame";
import { AuthorPostsSidePanel } from "@/components/community/AuthorPostsSidePanel";
import { GuestCommunityFeedAside } from "@/components/GuestCommunityFeedAside";
import { Footer } from "@/components/Footer";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import {
  ProfilePostsFeed,
  type FeedPost,
} from "@/components/profile/ProfilePostsFeed";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/toast";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { useTabletViewport } from "@/hooks/useIsTabletViewport";
import {
  buildProfilePostSharePayloadSync,
  copyTextToClipboard,
  isTouchMobileShareEnvironment,
  parseProfilePostShareId,
  shareViaNativeSheet,
} from "@/lib/profilePostShare";
import { ShareLinkModal, type ShareLinkModalData } from "@/components/ShareLinkModal";
import { OfferOwnerNextSteps } from "@/components/compose/OfferOwnerNextSteps";
import { OfferRecommendedRequests } from "@/components/recommendations/OfferRecommendedRequests";
import { isIdentityVerified } from "@/lib/kyc";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import {
  feedPostCustomCategory,
  feedPostServiceCategoryMeta,
  feedPostTitle,
  type ViewerLocation,
} from "@/lib/globalFeedPostUi";
import { liveRequestPath, parseJobRequestShareId } from "@/lib/jobRequestShare";
import { editOpenRequestPath, editProfilePostPath } from "@/lib/editPostPaths";
import { getProfilePostMediaItems } from "@/lib/profilePostMedia";
import { publicProfileMediaPublicUrl } from "@/lib/publicProfileMedia";
import { applyPageSeo } from "@/lib/seo";
import {
  resolveSharedPostDescription,
  resolveSharedPostTitle,
  resolveSharedRequestTitle,
} from "@/lib/shareLandingMeta";
import {
  jobRequestAppSchemeUrl,
  offerPostAppSchemeUrl,
  tryOpenTebnuApp,
} from "@/lib/appStoreLinks";
import { useTranslation } from "react-i18next";

type IsolatedKind = "offer" | "request" | "post";

export default function IsolatedFeedPostPage({ kind }: { kind: IsolatedKind }) {
  const { id: rawId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { addToast } = useToast();
  const [shareModal, setShareModal] = useState<ShareLinkModalData | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const { isTablet } = useTabletViewport();
  const [focusedPost, setFocusedPost] = useState<FeedPost | null>(null);
  const [waitingCount, setWaitingCount] = useState(0);
  const [sidePanelOpen, setSidePanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true,
  );
  const scrollerRef = useRef<HTMLElement>(null);
  const relatedRef = useRef<HTMLDivElement>(null);
  const [showJumpTop, setShowJumpTop] = useState(false);

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const reset = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    };
    reset();
    const frame = window.requestAnimationFrame(reset);
    return () => {
      window.cancelAnimationFrame(frame);
      window.history.scrollRestoration = previousRestoration;
    };
  }, [rawId]);

  useEffect(() => {
    const onScroll = () => {
      const related = relatedRef.current;
      if (!related) {
        setShowJumpTop(false);
        return;
      }
      const reachedOffers = related.getBoundingClientRect().top < 96;
      setShowJumpTop(reachedOffers && window.scrollY > 280);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [focusedPost, rawId]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const onChange = (e: MediaQueryListEvent) => setSidePanelOpen(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const postId = kind === "request" ? null : parseProfilePostShareId(rawId);
  const requestId = kind === "request" ? parseJobRequestShareId(rawId) : null;

  useEffect(() => {
    const id = kind === "request" ? requestId : postId;
    if (!id) return;
    return tryOpenTebnuApp(
      kind === "request" ? jobRequestAppSchemeUrl(id) : offerPostAppSchemeUrl(id),
    );
  }, [kind, postId, requestId]);

  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile]);

  const ownRequestId =
    kind === "request" &&
      user?.id &&
      focusedPost?.source === "job_request" &&
      focusedPost.author_id === user.id
      ? focusedPost.id
      : null;

  const isOwnOfferPost = Boolean(
    user?.id &&
      focusedPost?.source === "post" &&
      focusedPost.post_types?.id === "offer_service" &&
      focusedPost.author_id === user.id,
  );

  useEffect(() => {
    if (!ownRequestId) {
      setWaitingCount(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const { count } = await supabase
        .from("job_confirmations")
        .select("*", { count: "exact", head: true })
        .eq("job_id", ownRequestId)
        .eq("status", "available");
      if (!cancelled) setWaitingCount(count || 0);
    };
    void load();
    const channel = supabase
      .channel(`own-request-waiting:${ownRequestId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "job_confirmations",
          filter: `job_id=eq.${ownRequestId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [ownRequestId]);

  async function deleteOwnRequest() {
    if (!ownRequestId) return;
    if (
      !window.confirm(
        t("confirmedLive.deleteConfirm", {
          defaultValue:
            "Delete request?\n\nThis removes your open request. Helpers will no longer see it.",
        }),
      )
    ) {
      return;
    }
    setDeleting(true);
    const { error } = await supabase.from("job_requests").delete().eq("id", ownRequestId);
    if (error) {
      addToast({
        title: t("confirmedLive.deleteFailed", { defaultValue: "Couldn’t delete request" }),
        description: error.message,
        variant: "error",
      });
      setDeleting(false);
      return;
    }
    navigate(profile?.role === "freelancer" ? "/freelancer/home" : "/client/home", {
      replace: true,
    });
  }

  const handleFocusedPostResolved = useCallback((post: FeedPost | null) => {
    if (post) setFocusedPost(post);
  }, []);

  const isOwnOffer =
    kind === "offer" &&
    Boolean(user?.id) &&
    focusedPost?.author_id === user?.id &&
    focusedPost?.source === "post";

  const focusedOfferCategoryId = (() => {
    if (!focusedPost || focusedPost.source !== "post") return null;
    const custom = feedPostCustomCategory(focusedPost)?.trim() || "";
    if (custom && custom !== "other_help") return custom;
    const id = feedPostServiceCategoryMeta(t, focusedPost)?.id ?? null;
    if (id && id !== "other_help") return id;
    return custom || id;
  })();

  async function shareOwnOffer() {
    if (!focusedPost || focusedPost.source !== "post") return;
    const title =
      feedPostTitle(
        t,
        focusedPost,
        focusedPost.ai_generated_copy ?? null,
        feedPostServiceCategoryMeta(t, focusedPost)?.label,
      ) ||
      focusedPost.caption ||
      "Offer on tebnu";
    const payload = buildProfilePostSharePayloadSync({
      postId: focusedPost.id,
      authorName: focusedPost.author?.full_name ?? "",
      caption: focusedPost.caption,
      title,
      body: focusedPost.caption,
    });
    let sharedViaNative = false;
    if (isTouchMobileShareEnvironment()) {
      const native = await shareViaNativeSheet(payload);
      if (native === "cancelled") return;
      sharedViaNative = native === "shared";
    }
    if (!sharedViaNative) {
      const copied = await copyTextToClipboard(payload.url);
      const imageItem = getProfilePostMediaItems(focusedPost).find(
        (item) => item.media_type === "image",
      );
      setShareModal({
        ...payload,
        autoCopied: copied,
        preview: {
          imageUrl:
            (imageItem?.storage_path
              ? publicProfileMediaPublicUrl(imageItem.storage_path)
              : null) ||
            categoryIllustrationSrc(
              focusedOfferCategoryId,
              typeof focusedPost.post_metadata?.custom_category === "string"
                ? focusedPost.post_metadata.custom_category
                : null,
            ),
          eyebrow: t("share.offerEyebrow", { defaultValue: "Offer" }),
          title,
          subtitle: focusedPost.author?.full_name ?? "",
        },
      });
    }
  }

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
    const mediaImage = imageItem?.storage_path
      ? publicProfileMediaPublicUrl(imageItem.storage_path)
      : undefined;
    const apiBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    const ogImagePath =
      focusedPost.source === "job_request"
        ? `/api/og/job-request/${encodeURIComponent(focusedPost.id)}/image`
        : `/api/og/profile-post/${encodeURIComponent(focusedPost.id)}/image`;
    const generatedOgImage =
      apiBase && !/localhost|127\.0\.0\.1/.test(apiBase)
        ? `${apiBase}${ogImagePath}`
        : undefined;

    applyPageSeo({
      title,
      description,
      path,
      image: mediaImage || generatedOgImage,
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
        "flex flex-col",
        !user && "bg-white dark:bg-[#101214]",
      )}
    >
      <div className="relative flex w-full flex-1 flex-col bg-white dark:bg-[#101214] md:flex-row">
        {!user ? (
          <GuestCommunityFeedAside
            expanded
            showSiteNav={false}
            onFindHelp={() => openGuestAuthPrompt({ variant: "create" })}
            onOfferHelp={() => openGuestAuthPrompt({ variant: "engage" })}
          />
        ) : null}
        <main
          ref={scrollerRef}
          className="w-full min-w-0 md:flex-1"
        >
          <div className={user ? "mx-auto w-full max-w-5xl px-1.5 pb-24 pt-4 md:px-6 md:pb-10" : "mx-auto w-full max-w-5xl px-4 pb-6 pt-4 md:px-8 md:pb-10"}>
            {isOwnOffer && focusedPost ? (
              <OfferOwnerNextSteps
                postId={focusedPost.id}
                hasPhoto={getProfilePostMediaItems(focusedPost).some(
                  (item) => item.media_type === "image" || item.media_type === "video",
                )}
                metadata={focusedPost.post_metadata}
                verified={isIdentityVerified(profile)}
                viewerRole={profile?.role}
                onShare={() => void shareOwnOffer()}
              />
            ) : null}
            {isOwnOffer && focusedPost ? (
              <div className="px-1.5 md:px-0">
                <OfferRecommendedRequests
                  postId={focusedPost.id}
                  enabled={Boolean(user && isOwnOffer)}
                />
              </div>
            ) : null}
            {user && focusedPost && focusedPost.author_id === user.id && !isOwnOffer ? (
              <div className="mb-4 flex flex-wrap justify-end gap-2 px-1.5 md:px-0">
                {ownRequestId ? (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(liveRequestPath(ownRequestId), {
                        state:
                          focusedPost.source === "job_request"
                            ? { job: focusedPost.row }
                            : undefined,
                      })
                    }
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-zinc-100 px-5 text-sm font-extrabold text-zinc-700 shadow-sm transition hover:bg-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <Users className="h-4 w-4" />
                    {t("confirmedLive.seeHelpers", { defaultValue: "See helpers" })}
                    <span className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-black/[0.06] px-1.5 text-[12px] font-black tabular-nums dark:bg-white/15">
                      {waitingCount}
                    </span>
                    <span className="text-[12px] font-bold text-zinc-600 dark:text-zinc-300">
                      {t("confirmedLive.waiting", {
                        count: waitingCount,
                        defaultValue: "waiting",
                      })}
                    </span>
                  </button>
                ) : null}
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
                {ownRequestId ? (
                  <button
                    type="button"
                    onClick={() => void deleteOwnRequest()}
                    disabled={deleting}
                    className="inline-flex h-11 items-center justify-center rounded-full bg-red-500/15 px-5 text-sm font-extrabold text-red-500/80 transition hover:bg-red-500/20 disabled:opacity-60"
                  >
                    {deleting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      t("confirmedLive.deleteRequest", { defaultValue: "Delete request" })
                    )}
                  </button>
                ) : null}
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
                kind === "request"
                  ? ["request_help"]
                  : kind === "offer"
                    ? ["offer_service"]
                    : undefined
              }
              externalFavoritesSidePanel
              viewerLocation={viewerLocation}
              onFocusedPostResolved={handleFocusedPostResolved}
              detailStackLayout
            />
          </div>
          {focusedPost ? (
            <div
              ref={relatedRef}
              className="mt-2 w-full px-4 pt-8 md:px-6"
            >
              {kind === "request" ? (
                <DiscoverHomePostedHelpRequests
                  viewerLocation={viewerLocation}
                  layout="grid"
                  listingSort="nearest"
                />
              ) : isOwnOfferPost ? (
                <div className="space-y-8">
                  <OfferRecommendedRequests
                    postId={focusedPost.id}
                    enabled
                    layout="grid"
                  />
                  <DiscoverHomePostedHelpRequests
                    viewerLocation={viewerLocation}
                    layout="grid"
                    listingSort="nearest"
                    excludeOwn
                  />
                </div>
              ) : (
                <DiscoverHomeOffersForYou
                  viewerLocation={viewerLocation}
                  showSortButton={false}
                  layout="grid"
                  listingSort="newest"
                  preferredCategoryId={focusedOfferCategoryId}
                  gridClassName="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 md:gap-x-4 md:gap-y-5"
                />
              )}
            </div>
          ) : null}
          <div className="mt-10 hidden md:block">
            <Footer />
          </div>
        </main>

        {showJumpTop ? (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className={cn(
              "fixed bottom-24 z-40 inline-flex h-11 items-center gap-1.5 rounded-full bg-zinc-950 px-4 text-sm font-bold text-white shadow-[0_10px_24px_rgba(15,23,42,0.28)] transition hover:-translate-y-0.5 active:scale-[0.98] md:bottom-5 dark:bg-white dark:text-zinc-950",
              isTablet && sidePanelOpen
                ? "end-[212px] lg:end-[244px] xl:end-[276px]"
                : "end-5",
            )}
            aria-label="Back to top"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            Top
          </button>
        ) : null}

        {isTablet && sidePanelOpen && focusedPost ? (
          <AuthorPostsSidePanel
            post={focusedPost}
            selectedKey={selectedPanelKey}
            onCollapse={() => setSidePanelOpen(false)}
          />
        ) : null}

        <ShareLinkModal
          open={Boolean(shareModal)}
          onOpenChange={(open) => {
            if (!open) setShareModal(null);
          }}
          url={shareModal?.url ?? ""}
          title={shareModal?.title ?? ""}
          text={shareModal?.text ?? ""}
          autoCopied={shareModal?.autoCopied ?? false}
          preview={shareModal?.preview}
        />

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
