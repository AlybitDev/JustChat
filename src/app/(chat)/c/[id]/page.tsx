import { notFound } from "next/navigation";

import { ChatShell } from "@/components/chat/chat-shell";
import { ChatView } from "@/components/chat/chat-view";
import { requireUserPage } from "@/lib/auth/session";
import { loadShellData } from "@/lib/chat/page-data";
import { getConversation, toChatMessages } from "@/lib/chat/service";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ConversationPage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId } = await params;
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) notFound();
  const id = parsedId.data;
  const conversation = await getConversation(user.id, id);
  if (!conversation) notFound();

  const [data, messageData] = await Promise.all([loadShellData(user), toChatMessages(id)]);
  const conversationModelId = data.models.some((model) => model.id === conversation.modelId)
    ? conversation.modelId
    : null;

  return (
    <ChatShell
      conversations={data.conversations}
      invitesEnabled={data.settings.invitesEnabled}
      user={data.user}
    >
      <ChatView
        conversationId={conversation.id}
        defaultModelId={conversationModelId ?? data.defaultModelId}
        initialMessages={messageData.messages}
        key={conversation.id}
        models={data.models}
        settings={data.settings}
      />
    </ChatShell>
  );
}
