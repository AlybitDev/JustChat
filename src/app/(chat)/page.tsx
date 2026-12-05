import type { Metadata } from "next";

import { StudyDashboard } from "@/components/study/dashboard";
import { requireUserPage } from "@/lib/auth/session";
import { loadSidebarData } from "@/lib/chat/page-data";
import { countFolderItems } from "@/lib/study/folders";
import { getUserDueReviewSummary, getUserReviewActivity } from "@/lib/study/reviews";

export const metadata: Metadata = {
  title: "Study",
};

export default async function HomePage() {
  const user = await requireUserPage();
  const [data, folderCounts, dueReviews, activity] = await Promise.all([
    loadSidebarData(user.id),
    countFolderItems(user.id),
    getUserDueReviewSummary(user.id),
    getUserReviewActivity(user.id),
  ]);

  return (
    <StudyDashboard
      activity={activity}
      conversations={data.conversations}
      courses={data.courses}
      dueReviews={dueReviews}
      folderCounts={folderCounts}
      folders={data.folders}
    />
  );
}
