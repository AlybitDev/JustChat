import { notFound } from "next/navigation";

import { ChatView } from "@/components/chat/chat-view";
import { requireUserPage } from "@/lib/auth/session";
import { loadChatData } from "@/lib/chat/page-data";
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

  const [data, messageData] = await Promise.all([loadChatData(user), toChatMessages(id)]);

  return (
    <ChatView
      conversationId={conversation.id}
      courseId={conversation.courseId}
      defaultModelId={conversation.modelId}
      initialMessages={messageData.messages}
      initialMode={conversation.mode}
      key={conversation.id}
      models={data.models}
      settings={data.settings}
    />
  );
}
