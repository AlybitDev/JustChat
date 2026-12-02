export const STUDY_MODES = ["tutor", "explain", "quiz", "summarize"] as const;

export type StudyMode = (typeof STUDY_MODES)[number];

export const DEFAULT_STUDY_MODE: StudyMode = "tutor";

export const STUDY_MODE_META: Record<
  StudyMode,
  {
    label: string;
    shortLabel: string;
    description: string;
    emptyTitle: string;
    placeholder: string;
  }
> = {
  tutor: {
    label: "Tutor",
    shortLabel: "Tutor",
    description: "Guided questions and hints that help you work it out.",
    emptyTitle: "What are we studying?",
    placeholder: "Ask a question or paste what you're studying…",
  },
  explain: {
    label: "Explain",
    shortLabel: "Explain",
    description: "Step-by-step explanations with examples.",
    emptyTitle: "What should I explain?",
    placeholder: "What concept should I break down?",
  },
  quiz: {
    label: "Quiz me",
    shortLabel: "Quiz",
    description: "Practice questions with feedback, one at a time.",
    emptyTitle: "Ready for a quiz?",
    placeholder: "Tell me the topic and I'll quiz you…",
  },
  summarize: {
    label: "Summarize",
    shortLabel: "Summary",
    description: "Turn notes into key points and a quick self-check.",
    emptyTitle: "What should I summarize?",
    placeholder: "Paste notes or name a topic to summarize…",
  },
};

export function isStudyMode(value: unknown): value is StudyMode {
  return typeof value === "string" && STUDY_MODES.some((mode) => mode === value);
}

export function parseStudyMode(value: unknown): StudyMode {
  return isStudyMode(value) ? value : DEFAULT_STUDY_MODE;
}
