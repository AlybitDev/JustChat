import { notFound } from "next/navigation";

import { ChatView } from "@/components/chat/chat-view";
import { requireUserPage } from "@/lib/auth/session";
import { loadChatData } from "@/lib/chat/page-data";
import { getCourse } from "@/lib/study/courses";
import { parseStudyMode } from "@/lib/study/modes";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function singleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewChatPage({ searchParams }: PageProps) {
  const user = await requireUserPage();
  const params = await searchParams;
  const rawCourseId = singleValue(params.courseId);

  let course = null;
  if (rawCourseId) {
    const parsedCourseId = uuidParamSchema.safeParse(rawCourseId);
    if (!parsedCourseId.success) notFound();
    course = await getCourse(user.id, parsedCourseId.data);
    if (!course) notFound();
  }

  const mode = parseStudyMode(singleValue(params.mode));
  const data = await loadChatData(user);

  return (
    <ChatView
      conversationId={null}
      courseId={course?.id ?? null}
      courseName={course?.name ?? null}
      defaultModelId={data.defaultModelId}
      initialMessages={[]}
      initialMode={mode}
      key={`${course?.id ?? "general"}-${mode}`}
      models={data.models}
      settings={data.settings}
    />
  );
}
