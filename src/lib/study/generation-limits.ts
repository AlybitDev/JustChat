import { CHARS_PER_TOKEN_ESTIMATE } from "@/lib/ai/tokens";

/** Default cards generated per flashcard set. */
export const DEFAULT_MAX_CARDS_PER_SET = 20;

/** Hard upper bound accepted for one generation request. */
export const MAX_CARDS_PER_SET_LIMIT = 50;

/** Default flashcard generations allowed per user per UTC day. */
export const DEFAULT_MAX_GENERATIONS_PER_USER_PER_DAY = 20;

/** Default flashcard generations allowed across the deployment per UTC day. */
export const DEFAULT_MAX_GENERATIONS_PER_DAY = 200;

/** Maximum stored study sets, including quizzes, per course. */
export const MAX_STUDY_SETS_PER_COURSE = 100;

export const MAX_CARD_FRONT_CHARS = 600;
export const MAX_CARD_BACK_CHARS = 4_000;
export const MAX_CARD_TOPIC_CHARS = 80;

export const MIN_QUIZ_CHOICES = 2;
export const MAX_QUIZ_CHOICES = 6;
export const MAX_QUIZ_PROMPT_CHARS = 600;
export const MAX_QUIZ_CHOICE_CHARS = 300;
export const MAX_QUIZ_EXPLANATION_CHARS = 2_000;

/** Room kept for instructions and the JSON schema in the generation prompt. */
export const GENERATION_PROMPT_OVERHEAD_TOKENS = 768;

/**
 * Character budget available to one grounded generation call. The caller
 * computes the context limit from the model window first, so this cannot
 * exceed the provider's capacity.
 */
export function getGenerationMaterialCharBudget(contextLimit: number): number {
  const available = Math.max(0, contextLimit - GENERATION_PROMPT_OVERHEAD_TOKENS);
  return available * CHARS_PER_TOKEN_ESTIMATE;
}
