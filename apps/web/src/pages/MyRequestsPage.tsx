import { useEffect } from "react";
import { ExploreMyPostedRequests } from "@/components/discover/ExploreMyPostedRequests";
import { PageFrame, PageHeader } from "@/components/page-frame";
import { useAuth } from "@/context/AuthContext";
import { markMyListingsSeen } from "@/lib/myListingsActivity";

export default function MyRequestsPage() {
  const { user } = useAuth();
  useEffect(() => {
    if (user?.id) markMyListingsSeen(user.id, "requests");
  }, [user?.id]);

  return (
    <PageFrame>
      <div className="app-desktop-shell space-y-6 pb-24 pt-8 md:pb-8">
        <PageHeader
          title="My requests"
          description="Open help requests you’ve posted."
        />
        <ExploreMyPostedRequests variant="page" />
      </div>
    </PageFrame>
  );
}
