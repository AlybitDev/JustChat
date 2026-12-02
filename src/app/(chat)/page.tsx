import type { Metadata } from "next";

import { StudyDashboard } from "@/components/study/dashboard";
import { requireUserPage } from "@/lib/auth/session";
import { loadSidebarData } from "@/lib/chat/page-data";
import { countFolderItems } from "@/lib/study/folders";

export const metadata: Metadata = {
  title: "Study",
};

export default async function HomePage() {
  const user = await requireUserPage();
  const [data, folderCounts] = await Promise.all([
    loadSidebarData(user.id),
    countFolderItems(user.id),
  ]);

  return (
    <StudyDashboard
      conversations={data.conversations}
      courses={data.courses}
      folderCounts={folderCounts}
      folders={data.folders}
    />
  );
}
