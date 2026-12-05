"use client";

import { BookOpen, CheckCircle2, GraduationCap, Loader2, Play, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Markdown } from "@/components/chat/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isCardDue } from "@/lib/study/scheduler";
import type { CardRating, StudyCard, StudyCardReview } from "@/types/study";

const RATING_OPTIONS: Array<{
  rating: CardRating;
  label: string;
  hint: string;
  className: string;
}> = [
  {
    rating: "again",
    label: "Again",
    hint: "Forgot it",
    className:
      "border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/10",
  },
  {
    rating: "hard",
    label: "Hard",
    hint: "Barely",
    className:
      "border-amber-500/30 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400 dark:hover:bg-amber-500/10",
  },
  {
    rating: "good",
    label: "Good",
    hint: "Knew it",
    className:
      "border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400 dark:hover:bg-emerald-500/10",
  },
  {
    rating: "easy",
    label: "Easy",
    hint: "Too easy",
    className: "border-accent/40 text-accent hover:bg-accent-soft",
  },
];

type Session = {
  cardIds: string[];
  index: number;
  revealed: boolean;
  ratings: Record<string, CardRating>;
};

type ReviewResponse = {
  review?: StudyCardReview;
  error?: string;
};

export function FlashcardReview({
  courseId,
  studySetId,
  materialFilename,
  cards,
  now,
}: {
  courseId: string;
  studySetId: string;
  materialFilename: string;
  cards: StudyCard[];
  now: string;
}) {
  const router = useRouter();
  const cardById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const [localReviews, setLocalReviews] = useState<Record<string, StudyCardReview>>({});
  const [clockMs, setClockMs] = useState(() => new Date(now).getTime());
  const [session, setSession] = useState<Session | null>(null);
  const [pendingRating, setPendingRating] = useState<CardRating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const revealRef = useRef<HTMLButtonElement>(null);
  const inFlightRef = useRef(false);
  const reviewAttemptRef = useRef<{
    cardId: string;
    rating: CardRating;
    reviewId: string;
  } | null>(null);

  // Prefer a local save only when it is at least as new as the refreshed server
  // review, so a slow refresh cannot replace the rating this tab just saved.
  const reviewByCard = useMemo(() => {
    const effective = new Map<string, StudyCardReview | null>();
    for (const card of cards) {
      const local = localReviews[card.id];
      const server = card.review;
      effective.set(
        card.id,
        local && (!server || Date.parse(local.reviewedAt) >= Date.parse(server.reviewedAt))
          ? local
          : server,
      );
    }
    return effective;
  }, [cards, localReviews]);

  const nowDate = useMemo(() => new Date(clockMs), [clockMs]);
  const dueCards = cards.filter((card) =>
    isCardDue(reviewByCard.get(card.id)?.dueAt ?? null, nowDate),
  );
  const dueCount = dueCards.length;
  const sessionIndex = session?.index;
  const sessionRevealed = session?.revealed;

  useEffect(() => {
    const current = Date.now();
    let nextDeadline: number | null = null;
    for (const review of reviewByCard.values()) {
      if (!review) continue;
      const due = Date.parse(review.dueAt);
      if (!Number.isFinite(due) || due <= clockMs) continue;
      if (nextDeadline === null || due < nextDeadline) nextDeadline = due;
    }
    if (nextDeadline === null) return;

    // Measure from the wall clock, not the render snapshot. A page that was
    // hidden or a review saved after mount may already be due.
    const delay = Math.min(Math.max(0, nextDeadline - current + 1_000), 2_147_483_647);
    const timer = window.setTimeout(() => setClockMs(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [reviewByCard, clockMs]);

  useEffect(() => {
    if (session && !sessionRevealed) revealRef.current?.focus();
  }, [session, sessionIndex, sessionRevealed]);

  function startSession(mode: "due" | "all") {
    const selected = mode === "due" ? dueCards : cards;
    if (selected.length === 0) return;

    reviewAttemptRef.current = null;
    setError(null);
    setPendingRating(null);
    setSession({
      cardIds: selected.map((card) => card.id),
      index: 0,
      revealed: false,
      ratings: {},
    });
  }

  function endSession() {
    reviewAttemptRef.current = null;
    setSession(null);
    setError(null);
    setPendingRating(null);
    router.refresh();
  }

  async function rate(rating: CardRating) {
    if (!session || inFlightRef.current) return;

    const card = cardById.get(session.cardIds[session.index] ?? "");
    if (!card) return;

    let attempt = reviewAttemptRef.current;
    if (!attempt || attempt.cardId !== card.id || attempt.rating !== rating) {
      attempt = { cardId: card.id, rating, reviewId: crypto.randomUUID() };
      reviewAttemptRef.current = attempt;
    }

    inFlightRef.current = true;
    setPendingRating(rating);
    setError(null);

    try {
      const response = await fetch(`/api/courses/${courseId}/study-sets/${studySetId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId: attempt.reviewId, cardId: card.id, rating }),
      });
      const payload = (await response.json().catch(() => null)) as ReviewResponse | null;
      if (!response.ok || !payload?.review) {
        throw new Error(payload?.error ?? "Could not save the review");
      }

      const savedReview = payload.review;
      const isLastCard = session.index >= session.cardIds.length - 1;
      reviewAttemptRef.current = null;

      setLocalReviews((current) => ({ ...current, [card.id]: savedReview }));
      setSession((current) => {
        if (!current || current.cardIds[current.index] !== card.id) return current;
        return {
          ...current,
          index: current.index + 1,
          revealed: false,
          ratings: { ...current.ratings, [card.id]: rating },
        };
      });

      if (isLastCard) router.refresh();
    } catch (rateError) {
      setError(rateError instanceof Error ? rateError.message : "Could not save the review");
    } finally {
      inFlightRef.current = false;
      setPendingRating(null);
    }
  }

  const total = session?.cardIds.length ?? 0;

  if (!session) {
    return (
      <section aria-labelledby="review-heading" className="mt-8">
        <div className="border-border bg-card rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium" id="review-heading">
                <GraduationCap className="text-muted-foreground size-4" />
                Review
              </h2>
              <p className="text-muted-foreground mt-1 max-w-prose text-sm leading-relaxed">
                {dueCount > 0
                  ? `${dueCount} of ${cards.length} ${cards.length === 1 ? "card is" : "cards are"} due. Reveal each answer, then rate how well you knew it.`
                  : `All ${cards.length} ${cards.length === 1 ? "card is" : "cards are"} scheduled for later. You can still review them now.`}
              </p>
            </div>
            <Badge variant={dueCount > 0 ? "warning" : "success"}>
              {dueCount > 0 ? `${dueCount} due` : "Caught up"}
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={dueCount === 0} onClick={() => startSession("due")}>
              <Play className="size-4" />
              Review {dueCount} due
            </Button>
            <Button onClick={() => startSession("all")} variant="outline">
              Review all {cards.length}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (session.index >= total) {
    const ratingCounts = RATING_OPTIONS.map((option) => ({
      ...option,
      count: Object.values(session.ratings).filter((rating) => rating === option.rating).length,
    }));

    return (
      <section aria-labelledby="review-heading" className="mt-8">
        <div className="border-border bg-card rounded-2xl border p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-medium" id="review-heading">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            Session complete
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            You reviewed {total} {total === 1 ? "card" : "cards"}. Each rating set the next due
            date.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ratingCounts.map((option) => (
              <div className="bg-muted/60 rounded-xl px-3 py-2 text-center" key={option.rating}>
                <p className="text-muted-foreground text-xs">{option.label}</p>
                <p className="mt-0.5 text-lg font-medium tabular-nums">{option.count}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={endSession}>Done</Button>
            <Button onClick={() => startSession("all")} variant="outline">
              <RotateCcw className="size-4" />
              Review all again
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const card = cardById.get(session.cardIds[session.index] ?? "");
  if (!card) return null;

  const busy = pendingRating !== null;

  return (
    <section aria-labelledby="review-heading" className="mt-8">
      <div className="mb-2 flex items-center justify-between gap-3 text-xs">
        <h2 className="text-muted-foreground font-medium" id="review-heading">
          Review · card {session.index + 1} of {total}
        </h2>
        <span className="text-muted-foreground tabular-nums">
          {Object.keys(session.ratings).length} rated
        </span>
      </div>
      <div
        aria-label="Review progress"
        aria-valuemax={total}
        aria-valuemin={0}
        aria-valuenow={session.index}
        className="bg-muted h-1.5 overflow-hidden rounded-full"
        role="progressbar"
      >
        <div
          className="bg-accent h-full transition-[width]"
          style={{ width: `${(session.index / total) * 100}%` }}
        />
      </div>

      <div className="border-border bg-card mt-3 rounded-2xl border p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="text-muted-foreground text-xs font-medium tabular-nums">
            {card.position + 1}
          </span>
          {card.topic ? <span className="text-muted-foreground text-xs">{card.topic}</span> : null}
        </div>

        <div className="mt-4 text-base leading-relaxed">
          <Markdown>{card.front}</Markdown>
        </div>

        {session.revealed ? (
          <div className="border-border mt-6 border-t pt-5">
            <p className="text-muted-foreground text-xs font-medium tracking-[0.16em] uppercase">
              Answer
            </p>
            <div className="mt-2 text-sm leading-relaxed">
              <Markdown>{card.back}</Markdown>
            </div>

            <div className="mt-4">
              <Badge variant="outline">
                <BookOpen className="size-3" />
                {card.sourceFilename ?? materialFilename}
                {card.sourcePageNumber ? `, p. ${card.sourcePageNumber}` : ""}
              </Badge>
            </div>
          </div>
        ) : null}
      </div>

      {session.revealed ? (
        <div className="mt-4">
          <p className="text-muted-foreground text-xs">How well did you know this?</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RATING_OPTIONS.map((option) => (
              <Button
                className={`h-auto flex-col gap-0.5 border py-2 ${option.className}`}
                disabled={busy}
                key={option.rating}
                onClick={() => rate(option.rating)}
                variant="outline"
              >
                <span className="flex items-center gap-1.5">
                  {pendingRating === option.rating ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  {option.label}
                </span>
                <span className="text-[11px] font-normal opacity-70">{option.hint}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <Button
          className="mt-4 w-full"
          onClick={() => setSession({ ...session, revealed: true })}
          ref={revealRef}
        >
          Show answer
        </Button>
      )}

      {error ? (
        <p className="text-destructive mt-3 text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-2 flex justify-end">
        <Button disabled={busy} onClick={endSession} size="sm" variant="ghost">
          End session
        </Button>
      </div>
    </section>
  );
}
