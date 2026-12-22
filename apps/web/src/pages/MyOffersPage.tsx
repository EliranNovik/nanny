import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { ExploreMyPostedOffers } from "@/components/discover/ExploreMyPostedOffers";
import { DiscoverHomePostedHelpRequests } from "@/components/discover/DiscoverHomePostedHelpRequests";
import { PageFrame, PageHeader } from "@/components/page-frame";
import { useAuth } from "@/context/AuthContext";
import { markMyListingsSeen } from "@/lib/myListingsActivity";
import { type ViewerLocation } from "@/lib/globalFeedPostUi";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";

export default function MyOffersPage() {
  const { user, profile } = useAuth();
  useEffect(() => {
    if (user?.id) markMyListingsSeen(user.id, "offers");
  }, [user?.id]);

  const viewerLocation = useMemo<ViewerLocation | null>(() => {
    if (!profile) return null;
    return {
      city: profile.city ?? null,
      lat: profile.location_lat ?? null,
      lng: profile.location_lng ?? null,
    };
  }, [profile]);

  return (
    <PageFrame frameName="isolated-feed-post">
      <div className="app-desktop-shell space-y-6 pb-24 pt-8 md:pb-8">
        <PageHeader
          title="My offers"
          description="Service offers you’ve posted."
          primaryAction={
            <Link
              to={`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#F97316] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(249,115,22,0.85)] transition hover:bg-orange-600 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              <span>Post new offer</span>
            </Link>
          }
        />
        <ExploreMyPostedOffers variant="page" />

        <section className="space-y-4 border-t border-zinc-200/80 pt-8 dark:border-white/10">
          <h2 className="text-[20px] font-black tracking-tight text-zinc-900 dark:text-white">
            Matching requests
          </h2>
          <DiscoverHomePostedHelpRequests
            viewerLocation={viewerLocation}
            layout="grid"
            listingSort="nearest"
            hideHeading
            excludeOwn
          />
        </section>
      </div>
    </PageFrame>
  );
}
