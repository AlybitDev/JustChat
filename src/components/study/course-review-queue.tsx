"use client";

import { BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Markdown } from "@/components/chat/markdown";
import { REVIEW_RATING_OPTIONS } from "@/components/study/review-ratings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CardRating, CourseDueCard, StudyCardReview } from "@/types/study";

type ReviewResponse = {
  review?: StudyCardReview;
  error?: string;
};

export function CourseReviewQueue({
  courseId,
  cards,
  dueCount,
  limit,
}: {
  courseId: string;
  cards: CourseDueCard[];
  dueCount: number;
  limit: number;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [pendingRating, setPendingRating] = useState<CardRating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const revealRef = useRef<HTMLButtonElement>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const inFlightRef = useRef(false);
  const attemptRef = useRef<{ cardId: string; rating: CardRating; reviewId: string } | null>(null);

  const card = cards[index];

  useEffect(() => {
    if (card && !revealed) revealRef.current?.focus();
  }, [card, revealed]);

  useEffect(() => {
    if (!card) completionHeadingRef.current?.focus();
  }, [card]);

  async function rate(rating: CardRating) {
    if (!card || inFlightRef.current) return;

    let attempt = attemptRef.current;
    if (!attempt || attempt.cardId !== card.id || attempt.rating !== rating) {
      attempt = { cardId: card.id, rating, reviewId: crypto.randomUUID() };
      attemptRef.current = attempt;
    }

    inFlightRef.current = true;
    setPendingRating(rating);
    setError(null);

    try {
      const response = await fetch(
        `/api/courses/${courseId}/study-sets/${card.studySetId}/reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewId: attempt.reviewId,
            cardId: card.id,
            rating,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as ReviewResponse | null;
      if (!response.ok || !payload?.review) {
        throw new Error(payload?.error ?? "Could not save the review");
      }

      attemptRef.current = null;
      setReviewedCount((current) => current + 1);
      setRevealed(false);
      setIndex((current) => current + 1);
    } catch (rateError) {
      setError(rateError instanceof Error ? rateError.message : "Could not save the review");
    } finally {
      inFlightRef.current = false;
      setPendingRating(null);
    }
  }

  const remainingDue = Math.max(0, dueCount - reviewedCount);

  if (!card) {
    const nextBatch = remainingDue > 0;
    return (
      <section aria-labelledby="review-complete-heading" className="mt-8">
        <div className="border-border bg-card rounded-2xl border p-8 text-center">
          <CheckCircle2 className="mx-auto size-8 text-emerald-600 dark:text-emerald-400" />
          <h2
            className="focus-visible:ring-ring mt-3 rounded-lg font-medium outline-none focus-visible:ring-2"
            id="review-complete-heading"
            ref={completionHeadingRef}
            tabIndex={-1}
          >
            {nextBatch ? "Batch complete" : "You're caught up"}
          </h2>
          <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-relaxed">
            {reviewedCount > 0
              ? `You reviewed ${reviewedCount} ${reviewedCount === 1 ? "card" : "cards"}.`
              : "There are no cards due right now."}
            {nextBatch
              ? ` ${remainingDue} more ${
                  remainingDue === 1 ? "card is" : "cards are"
                } due outside this batch.`
              : " Come back when the next card is scheduled."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {nextBatch ? (
              <Button onClick={() => window.location.reload()}>Review next batch</Button>
            ) : null}
            <Button asChild variant={nextBatch ? "outline" : "default"}>
              <Link href={`/courses/${courseId}`}>Back to course</Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const progress = Math.round((reviewedCount / Math.max(1, cards.length)) * 100);

  return (
    <section aria-labelledby="review-queue-heading" className="mt-8">
      <div className="border-border bg-card rounded-2xl border p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium" id="review-queue-heading">
            Card {index + 1} of {Math.min(cards.length, limit)}
          </h2>
          <span className="text-muted-foreground text-xs">
            {remainingDue} due across the course
          </span>
        </div>

        <div
          aria-label={`${reviewedCount} of ${cards.length} reviewed`}
          aria-valuemax={cards.length}
          aria-valuemin={0}
          aria-valuenow={reviewedCount}
          className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full"
          role="progressbar"
        >
          <div
            className="bg-accent h-full rounded-full transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground truncate">{card.studySetTitle}</span>
          {card.review ? (
            <Badge variant="warning">Due</Badge>
          ) : (
            <Badge variant="secondary">New</Badge>
          )}
          {card.topic ? <span className="text-muted-foreground">{card.topic}</span> : null}
        </div>

        <div className="mt-5 text-lg leading-relaxed">
          <Markdown>{card.front}</Markdown>
        </div>

        {revealed ? (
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
                {card.sourceFilename ?? card.materialFilename}
                {card.sourcePageNumber ? `, p. ${card.sourcePageNumber}` : ""}
              </Badge>
            </div>

            <fieldset className="mt-5" disabled={pendingRating !== null}>
              <legend className="text-muted-foreground text-xs">How well did you know this?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {REVIEW_RATING_OPTIONS.map((option) => (
                  <Button
                    className={`h-auto flex-col gap-0.5 border py-2 ${option.className}`}
                    disabled={pendingRating !== null}
                    key={option.rating}
                    onClick={() => rate(option.rating)}
                    type="button"
                    variant="outline"
                  >
                    <span className="flex items-center gap-1.5">
                      {pendingRating === option.rating ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : null}
                      {option.label}
                    </span>
                    <span className="text-muted-foreground text-[11px]">{option.hint}</span>
                  </Button>
                ))}
              </div>
            </fieldset>
          </div>
        ) : (
          <Button className="mt-6" onClick={() => setRevealed(true)} ref={revealRef} type="button">
            Reveal answer
          </Button>
        )}

        {error ? (
          <p className="text-destructive mt-3 text-sm" role="alert">
            {error}
          </p>
        ) : null}

        <p className="text-muted-foreground mt-5 text-xs">
          Rating schedules the next review with the same SM-2-style interval used inside a set.
        </p>
      </div>
    </section>
  );
}
