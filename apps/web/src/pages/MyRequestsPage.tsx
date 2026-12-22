import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { ExploreMyPostedRequests } from "@/components/discover/ExploreMyPostedRequests";
import { DiscoverHomeOffersForYou } from "@/components/discover/DiscoverHomeOffersForYou";
import { PageFrame, PageHeader } from "@/components/page-frame";
import { useAuth } from "@/context/AuthContext";
import { markMyListingsSeen } from "@/lib/myListingsActivity";
import type { ViewerLocation } from "@/lib/globalFeedPostUi";

export default function MyRequestsPage() {
  const { user, profile } = useAuth();
  useEffect(() => {
    if (user?.id) markMyListingsSeen(user.id, "requests");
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
          title="My requests"
          description="Open help requests you’ve posted."
          primaryAction={
            <Link
              to="/client/create?postType=request_help"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#F97316] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(249,115,22,0.85)] transition hover:bg-orange-600 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              <span>Post new request</span>
            </Link>
          }
        />
        <ExploreMyPostedRequests variant="page" />

        <section className="space-y-4 border-t border-zinc-200/80 pt-8 dark:border-white/10">
          <h2 className="text-[20px] font-black tracking-tight text-zinc-900 dark:text-white">
            Matching offers
          </h2>
          <DiscoverHomeOffersForYou
            viewerLocation={viewerLocation}
            showSortButton={false}
            layout="grid"
            listingSort="newest"
            hideHeading
            excludeOwn
          />
        </section>
      </div>
    </PageFrame>
  );
}
