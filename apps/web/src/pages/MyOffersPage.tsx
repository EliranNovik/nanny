import { useEffect } from "react";
import { ExploreMyPostedOffers } from "@/components/discover/ExploreMyPostedOffers";
import { PageFrame, PageHeader } from "@/components/page-frame";
import { useAuth } from "@/context/AuthContext";
import { markMyListingsSeen } from "@/lib/myListingsActivity";

export default function MyOffersPage() {
  const { user } = useAuth();
  useEffect(() => {
    if (user?.id) markMyListingsSeen(user.id, "offers");
  }, [user?.id]);

  return (
    <PageFrame>
      <div className="app-desktop-shell space-y-6 pb-24 pt-8 md:pb-8">
        <PageHeader
          title="My offers"
          description="Service offers you’ve posted."
        />
        <ExploreMyPostedOffers variant="page" />
      </div>
    </PageFrame>
  );
}
