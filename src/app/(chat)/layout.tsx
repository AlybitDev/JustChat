import type { ReactNode } from "react";

import { ChatShell } from "@/components/chat/chat-shell";
import { requireUserPage } from "@/lib/auth/session";
import { loadSidebarData, toSessionUser } from "@/lib/chat/page-data";

export default async function ChatLayout({ children }: { children: ReactNode }) {
  const user = await requireUserPage();
  const data = await loadSidebarData(user.id);

  return (
    <ChatShell
      conversations={data.conversations}
      courses={data.courses}
      folders={data.folders}
      invitesEnabled={data.settings.invitesEnabled}
      user={toSessionUser(user)}
    >
      {children}
    </ChatShell>
  );
}
