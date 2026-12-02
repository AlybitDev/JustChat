import type { Metadata } from "next";

import { StudyDashboard } from "@/components/study/dashboard";
import { requireUserPage } from "@/lib/auth/session";
import { loadSidebarData } from "@/lib/chat/page-data";

export const metadata: Metadata = {
  title: "Study",
};

export default async function HomePage() {
  const user = await requireUserPage();
  const data = await loadSidebarData(user.id);

  return (
    <StudyDashboard
      conversations={data.conversations}
      courses={data.courses}
      folders={data.folders}
    />
  );
}
