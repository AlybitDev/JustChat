export const FOLDER_SCOPES = ["course", "chat"] as const;

export type FolderScope = (typeof FOLDER_SCOPES)[number];

export type FolderSummary = {
  id: string;
  name: string;
  scope: FolderScope;
  createdAt: string;
  updatedAt: string;
};

export type FolderCounts = {
  courses: Record<string, number>;
  chats: Record<string, number>;
};

export type CourseSummary = {
  id: string;
  name: string;
  description: string;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MaterialSummary = {
  id: string;
  courseId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  createdAt: string;
};

export type StudySetKind = "flashcard" | "quiz";

export type StudySetSummary = {
  id: string;
  courseId: string;
  materialId: string | null;
  materialFilename: string;
  kind: StudySetKind;
  title: string;
  cardCount: number;
  createdAt: string;
};

export type StudyCard = {
  id: string;
  position: number;
  front: string;
  back: string;
  topic: string | null;
  sourcePageNumber: number | null;
};

export type StudySetDetail = StudySetSummary & {
  cards: StudyCard[];
};
