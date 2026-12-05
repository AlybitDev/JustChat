import type { CardRating } from "@/types/study";

/**
 * A topic needs at least this many card or quiz signals before it can be
 * labelled weak or strong. One signal is shown as limited data.
 */
export const TOPIC_MASTERY_MIN_EVIDENCE = 2;

export const TOPIC_MASTERY_WEAK_THRESHOLD = 0.6;
export const TOPIC_MASTERY_STRONG_THRESHOLD = 0.8;

/**
 * Card ratings map to a 0..1 mastery signal. Again contributes nothing; hard
 * and good are partial credit; easy is full credit.
 */
export const CARD_RATING_MASTERY: Record<CardRating, number> = {
  again: 0,
  hard: 1 / 3,
  good: 2 / 3,
  easy: 1,
};

/**
 * Integer thirds keep sums and threshold comparisons exact, so the total does
 * not depend on the input order.
 */
const CARD_RATING_THIRDS: Record<CardRating, number> = {
  again: 0,
  hard: 1,
  good: 2,
  easy: 3,
};

export type TopicMasteryBand = "strong" | "developing" | "weak" | "limited";

export type TopicMastery = {
  topic: string;
  /** 0..1, rounded to three decimals. */
  mastery: number;
  band: TopicMasteryBand;
  cardCount: number;
  quizQuestionCount: number;
  evidenceCount: number;
};

export type CourseTopicMastery = {
  /** Weak, then developing, then strong, then limited data. */
  topics: TopicMastery[];
  weakTopics: TopicMastery[];
  /** Total score divided by all tagged evidence, or null without evidence. */
  overallMastery: number | null;
  evidenceCount: number;
};

export type TopicMasteryCardSignal = {
  topic: string | null;
  rating: CardRating;
};

export type TopicMasteryQuizSignal = {
  topic: string | null;
  correct: boolean;
};

type TopicBucket = {
  labels: Map<string, number>;
  thirds: number;
  cardCount: number;
  quizQuestionCount: number;
};

const BAND_ORDER: Record<TopicMasteryBand, number> = {
  weak: 0,
  developing: 1,
  strong: 2,
  limited: 3,
};

/** Canonical label: NFKC, collapsed whitespace, trimmed. */
export function normalizeTopicLabel(topic: string): string {
  return topic.normalize("NFKC").replace(/\s+/g, " ").trim();
}

function bucketFor(buckets: Map<string, TopicBucket>, rawTopic: string | null) {
  if (!rawTopic) return null;

  const label = normalizeTopicLabel(rawTopic);
  if (!label) return null;

  const key = label.toLowerCase();
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { labels: new Map(), thirds: 0, cardCount: 0, quizQuestionCount: 0 };
    buckets.set(key, bucket);
  }

  bucket.labels.set(label, (bucket.labels.get(label) ?? 0) + 1);
  return bucket;
}

/** Locale-independent comparison so displayed labels are stable across hosts. */
function compareLabels(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Prefer mixed case over all lowercase, and both over all caps, on a tie. */
function labelQuality(label: string): number {
  const hasLower = /\p{Ll}/u.test(label);
  const hasUpper = /\p{Lu}/u.test(label);
  if (hasLower && hasUpper) return 2;
  return hasLower ? 1 : 0;
}

/**
 * Pick the most common spelling of a grouped topic. Ties prefer mixed case,
 * then the code-point-first label, so the result does not depend on row order
 * or the server locale.
 */
function displayLabel(bucket: TopicBucket): string {
  const entries = [...bucket.labels.entries()].sort(
    ([leftLabel, leftCount], [rightLabel, rightCount]) =>
      rightCount - leftCount ||
      labelQuality(rightLabel) - labelQuality(leftLabel) ||
      compareLabels(leftLabel, rightLabel),
  );
  return entries[0]?.[0] ?? "";
}

function roundMastery(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function bandFor(mastery: number, evidenceCount: number): TopicMasteryBand {
  if (evidenceCount < TOPIC_MASTERY_MIN_EVIDENCE) return "limited";
  if (mastery >= TOPIC_MASTERY_STRONG_THRESHOLD) return "strong";
  if (mastery < TOPIC_MASTERY_WEAK_THRESHOLD) return "weak";
  return "developing";
}

/**
 * Estimate mastery per topic from the latest card review per card and the
 * latest answer per quiz question. Inputs without a topic are ignored. A topic
 * with a single signal is shown as limited data instead of being called weak.
 */
export function summarizeTopicMastery(input: {
  cards: ReadonlyArray<TopicMasteryCardSignal>;
  quizzes: ReadonlyArray<TopicMasteryQuizSignal>;
}): CourseTopicMastery {
  const buckets = new Map<string, TopicBucket>();
  let totalThirds = 0;
  let evidenceCount = 0;

  for (const card of input.cards) {
    const bucket = bucketFor(buckets, card.topic);
    if (!bucket) continue;

    const thirds = CARD_RATING_THIRDS[card.rating];
    bucket.thirds += thirds;
    bucket.cardCount += 1;
    totalThirds += thirds;
    evidenceCount += 1;
  }

  for (const quiz of input.quizzes) {
    const bucket = bucketFor(buckets, quiz.topic);
    if (!bucket) continue;

    const thirds = quiz.correct ? 3 : 0;
    bucket.thirds += thirds;
    bucket.quizQuestionCount += 1;
    totalThirds += thirds;
    evidenceCount += 1;
  }

  const topics = [...buckets.values()].map((bucket): TopicMastery => {
    const topicEvidence = bucket.cardCount + bucket.quizQuestionCount;
    const rawMastery = bucket.thirds / (topicEvidence * 3);

    return {
      topic: displayLabel(bucket),
      // Classify the raw mean; rounding first can move a 0.5995 topic over the
      // 0.6 threshold and hide it from the focus list.
      mastery: roundMastery(rawMastery),
      band: bandFor(rawMastery, topicEvidence),
      cardCount: bucket.cardCount,
      quizQuestionCount: bucket.quizQuestionCount,
      evidenceCount: topicEvidence,
    };
  });

  topics.sort(
    (left, right) =>
      BAND_ORDER[left.band] - BAND_ORDER[right.band] ||
      left.mastery - right.mastery ||
      right.evidenceCount - left.evidenceCount ||
      compareLabels(left.topic, right.topic),
  );

  return {
    topics,
    weakTopics: topics.filter((topic) => topic.band === "weak"),
    overallMastery: evidenceCount > 0 ? roundMastery(totalThirds / (evidenceCount * 3)) : null,
    evidenceCount,
  };
}
