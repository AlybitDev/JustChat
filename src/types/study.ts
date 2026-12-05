export const FOLDER_SCOPES = ["course", "chat"] as const;

export type FolderScope = (typeof FOLDER_SCOPES)[number];

export const CARD_RATINGS = ["again", "hard", "good", "easy"] as const;

export type CardRating = (typeof CARD_RATINGS)[number];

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

export const STUDY_SET_KINDS = ["flashcard", "quiz"] as const;

export type StudySetKind = (typeof STUDY_SET_KINDS)[number];

export const STUDY_SET_SCOPES = ["material", "course"] as const;

export type StudySetScope = (typeof STUDY_SET_SCOPES)[number];

export type StudySetSummary = {
  id: string;
  courseId: string;
  scope: StudySetScope;
  materialId: string | null;
  materialFilename: string;
  kind: StudySetKind;
  title: string;
  cardCount: number;
  createdAt: string;
};

export type StudyCardReview = {
  rating: CardRating;
  reviewedAt: string;
  dueAt: string;
  intervalDays: number;
  ease: number;
};

export type StudyCard = {
  id: string;
  position: number;
  front: string;
  back: string;
  topic: string | null;
  sourceFilename: string | null;
  sourcePageNumber: number | null;
  review: StudyCardReview | null;
};

export type CourseDueCard = StudyCard & {
  studySetId: string;
  studySetTitle: string;
  materialFilename: string;
};

export type QuizAttemptAnswer = {
  questionId: string;
  selectedIndex: number;
};

export type QuizQuestion = {
  id: string;
  position: number;
  prompt: string;
  choices: string[];
  topic: string | null;
  sourceFilename: string | null;
  sourcePageNumber: number | null;
};

export type QuizQuestionResult = QuizQuestion & {
  correctIndex: number;
  explanation: string;
  selectedIndex: number;
  correct: boolean;
};

export type QuizAttemptSummary = {
  id: string;
  score: number;
  total: number;
  createdAt: string;
};

export type StudySetDetail = StudySetSummary & {
  cards: StudyCard[];
  reviewsAvailable: boolean;
  quizQuestions: QuizQuestion[];
  attempts: QuizAttemptSummary[];
};

export const STUDY_PLAN_SESSION_KINDS = ["material", "custom"] as const;

export type StudyPlanSessionKind = (typeof STUDY_PLAN_SESSION_KINDS)[number];

export type StudyPlanSession = {
  id: string;
  kind: StudyPlanSessionKind;
  date: string;
  position: number;
  title: string;
  materialId: string | null;
  materialFilename: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  estimatedMinutes: number;
  completedAt: string | null;
};

export type StudyPlanDaySummary = {
  date: string;
  sessions: StudyPlanSession[];
  totalMinutes: number;
  completedMinutes: number;
  completedSessions: number;
  overCapacityMinutes: number;
};

export type StudyPlanDetail = {
  id: string;
  courseId: string;
  examDate: string;
  minutesPerDay: number;
  unscheduledPages: number;
  createdAt: string;
  updatedAt: string;
  status: "active" | "expired";
  daysUntilExam: number;
  today: StudyPlanDaySummary | null;
  days: StudyPlanDaySummary[];
  totalSessions: number;
  completedSessions: number;
  totalMinutes: number;
  completedMinutes: number;
  overCapacityMinutes: number;
};
