import { z } from "zod";

import {
  MAX_CARD_BACK_CHARS,
  MAX_CARD_FRONT_CHARS,
  MAX_CARD_TOPIC_CHARS,
  MAX_CARDS_PER_SET_LIMIT,
} from "@/lib/study/generation-limits";

export const generatedCardSchema = z.object({
  front: z.string().trim().min(1).max(MAX_CARD_FRONT_CHARS),
  back: z.string().trim().min(1).max(MAX_CARD_BACK_CHARS),
  topic: z.string().trim().max(MAX_CARD_TOPIC_CHARS).nullish(),
  sourcePageNumber: z.coerce.number().int().positive().nullish(),
});

export const generatedCardsSchema = z.object({
  cards: z.array(generatedCardSchema).min(1).max(MAX_CARDS_PER_SET_LIMIT),
});

export type GeneratedCard = z.infer<typeof generatedCardSchema>;

/**
 * Comparison key for duplicate detection. Case, whitespace, and terminal
 * punctuation are ignored so "What is  x?" and "what is x" collapse.
 */
export function normalizeCardKey(front: string): string {
  return front
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s?!.,;:]+$/u, "")
    .trim();
}

export type PreparedCard = {
  front: string;
  back: string;
  topic: string | null;
  sourcePageNumber: number | null;
};

/**
 * Drop empty and duplicate cards, clamp each front/back, cap the count, and
 * turn out-of-range source pages into null instead of keeping a bad citation.
 */
export function prepareGeneratedCards(
  cards: GeneratedCard[],
  options: { limit: number; pageCount: number },
): { cards: PreparedCard[]; duplicates: number; dropped: number } {
  const limit = Math.max(0, Math.min(options.limit, MAX_CARDS_PER_SET_LIMIT));
  const seen = new Set<string>();
  const prepared: PreparedCard[] = [];
  let duplicates = 0;
  let dropped = 0;

  for (const card of cards) {
    const front = card.front.trim().slice(0, MAX_CARD_FRONT_CHARS);
    const back = card.back.trim().slice(0, MAX_CARD_BACK_CHARS);
    if (!front || !back) {
      dropped += 1;
      continue;
    }

    const key = normalizeCardKey(front);
    if (!key || seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);

    if (prepared.length >= limit) {
      dropped += 1;
      continue;
    }

    const page = card.sourcePageNumber;
    prepared.push({
      front,
      back,
      topic: card.topic?.trim().slice(0, MAX_CARD_TOPIC_CHARS) || null,
      sourcePageNumber:
        page != null && Number.isInteger(page) && page >= 1 && page <= options.pageCount
          ? page
          : null,
    });
  }

  return { cards: prepared, duplicates, dropped };
}
