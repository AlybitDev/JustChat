import { ChatShell } from "@/components/chat/chat-shell";
import { ChatView } from "@/components/chat/chat-view";
import { LandingPage } from "@/components/landing/landing-page";
import { getCurrentUser } from "@/lib/auth/session";
import { loadShellData } from "@/lib/chat/page-data";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) return <LandingPage />;

  const data = await loadShellData(user);

  return (
    <ChatShell
      conversations={data.conversations}
      invitesEnabled={data.settings.invitesEnabled}
      user={data.user}
    >
      <ChatView
        conversationId={null}
        defaultModelId={data.defaultModelId}
        initialMessages={[]}
        models={data.models}
        settings={data.settings}
      />
    </ChatShell>
  );
}
