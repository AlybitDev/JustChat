import type { Metadata } from "next";

import { StudyDashboard } from "@/components/study/dashboard";
import { requireUserPage } from "@/lib/auth/session";
import { loadSidebarData } from "@/lib/chat/page-data";
import { countFolderItems } from "@/lib/study/folders";
import { getUserReviewActivity } from "@/lib/study/reviews";

export const metadata: Metadata = {
  title: "Study",
};

export default async function HomePage() {
  const user = await requireUserPage();
  const [data, folderCounts, activity] = await Promise.all([
    loadSidebarData(user.id),
    countFolderItems(user.id),
    getUserReviewActivity(user.id),
  ]);

  return (
    <StudyDashboard
      activity={activity}
      conversations={data.conversations}
      courses={data.courses}
      folderCounts={folderCounts}
      folders={data.folders}
    />
  );
}
