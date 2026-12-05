"use client";

import { CheckCircle2, ListChecks, Loader2, RotateCcw, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Markdown } from "@/components/chat/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  QuizAttemptAnswer,
  QuizAttemptSummary,
  QuizQuestion,
  QuizQuestionResult,
} from "@/types/study";

type AttemptResponse = {
  attempt?: QuizAttemptSummary;
  results?: QuizQuestionResult[];
  error?: string;
};

type QuizResult = {
  attempt: QuizAttemptSummary;
  results: QuizQuestionResult[];
};

export function QuizRunner({
  courseId,
  studySetId,
  questions,
  materialFilename,
}: {
  courseId: string;
  studySetId: string;
  questions: QuizQuestion[];
  materialFilename: string;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Partial<Record<string, number>>>({});
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const attemptRef = useRef<{ id: string; answersKey: string } | null>(null);

  const total = questions.length;
  const question = questions[index];
  const answeredCount = questions.filter((item) => answers[item.id] !== undefined).length;
  const allAnswered = answeredCount === total;

  function selectAnswer(questionId: string, choiceIndex: number) {
    setAnswers((current) => ({ ...current, [questionId]: choiceIndex }));
  }

  function retake() {
    attemptRef.current = null;
    setAnswers({});
    setIndex(0);
    setResult(null);
    setError(null);
  }

  async function submit() {
    if (!allAnswered || inFlightRef.current) return;

    const submittedAnswers: QuizAttemptAnswer[] = [];
    for (const item of questions) {
      const selected = answers[item.id];
      if (selected === undefined) {
        setError("Answer every question before submitting.");
        return;
      }
      submittedAnswers.push({ questionId: item.id, selectedIndex: selected });
    }

    const answersKey = JSON.stringify(submittedAnswers);
    let attempt = attemptRef.current;
    if (!attempt || attempt.answersKey !== answersKey) {
      attempt = { id: crypto.randomUUID(), answersKey };
      attemptRef.current = attempt;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/study-sets/${studySetId}/attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: attempt.id, answers: submittedAnswers }),
      });
      const payload = (await response.json().catch(() => null)) as AttemptResponse | null;
      if (!response.ok || !payload?.attempt || !payload?.results) {
        throw new Error(payload?.error ?? "Could not submit the quiz");
      }

      attemptRef.current = null;
      setResult({ attempt: payload.attempt, results: payload.results });
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not submit the quiz");
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  if (total === 0) {
    return (
      <div className="border-border bg-card mt-8 rounded-2xl border border-dashed p-8 text-center">
        <ListChecks className="text-muted-foreground mx-auto mb-3 size-6" />
        <h2 className="font-medium">This quiz has no questions</h2>
        <p className="text-muted-foreground mt-1 text-sm">Generate a new quiz from a material.</p>
      </div>
    );
  }

  if (result) {
    const { attempt, results } = result;
    const percentage = Math.round((attempt.score / Math.max(1, attempt.total)) * 100);
    const badgeVariant = percentage >= 80 ? "success" : percentage >= 50 ? "warning" : "danger";

    return (
      <section aria-labelledby="quiz-result-heading" className="mt-8">
        <div className="border-border bg-card rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium" id="quiz-result-heading">
                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                Quiz complete
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Your attempt was saved. Review the explanations below, then retake it when ready.
              </p>
            </div>
            <Badge variant={badgeVariant}>
              {attempt.score} / {attempt.total} · {percentage}%
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={retake} variant="outline">
              <RotateCcw className="size-4" />
              Retake quiz
            </Button>
          </div>
        </div>

        <ol className="mt-4 space-y-3">
          {results.map((item) => {
            const selected = item.choices[item.selectedIndex] ?? "No answer";
            const correct = item.choices[item.correctIndex] ?? "Unknown";

            return (
              <li className="border-border bg-card rounded-2xl border p-5" key={item.id}>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground text-xs font-medium tabular-nums">
                    {item.position + 1}
                  </span>
                  <Badge variant={item.correct ? "success" : "danger"}>
                    {item.correct ? (
                      <>
                        <CheckCircle2 className="size-3" />
                        Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="size-3" />
                        Incorrect
                      </>
                    )}
                  </Badge>
                </div>

                <div className="mt-3 text-sm leading-relaxed">
                  <Markdown>{item.prompt}</Markdown>
                </div>

                <div className="bg-muted/40 mt-3 space-y-2 rounded-xl p-3 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs">Your answer</p>
                    <div className="mt-1">
                      <Markdown>{selected}</Markdown>
                    </div>
                  </div>
                  {item.correct ? null : (
                    <div>
                      <p className="text-muted-foreground text-xs">Correct answer</p>
                      <div className="mt-1">
                        <Markdown>{correct}</Markdown>
                      </div>
                    </div>
                  )}
                </div>

                <div className="border-border mt-3 border-t pt-3 text-sm leading-relaxed">
                  <Markdown>{item.explanation}</Markdown>
                </div>

                <div className="mt-3">
                  <Badge variant="outline">
                    Source: {item.sourceFilename ?? materialFilename}
                    {item.sourcePageNumber ? `, p. ${item.sourcePageNumber}` : ""}
                  </Badge>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  if (!question) return null;

  const selectedIndex = answers[question.id];

  return (
    <section aria-labelledby="quiz-question-heading" className="mt-8">
      <div className="mb-2 flex items-center justify-between gap-3 text-xs">
        <h2 className="text-muted-foreground font-medium" id="quiz-question-heading">
          Quiz · question {index + 1} of {total}
        </h2>
        <span className="text-muted-foreground tabular-nums">
          {answeredCount} of {total} answered
        </span>
      </div>
      <div
        aria-label="Quiz progress"
        aria-valuemax={total}
        aria-valuemin={0}
        aria-valuenow={index}
        className="bg-muted h-1.5 overflow-hidden rounded-full"
        role="progressbar"
      >
        <div
          className="bg-accent h-full transition-[width]"
          style={{ width: `${(index / total) * 100}%` }}
        />
      </div>

      <div className="border-border bg-card mt-3 rounded-2xl border p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="text-muted-foreground text-xs font-medium tabular-nums">
            {question.position + 1}
          </span>
          {question.topic ? (
            <span className="text-muted-foreground text-xs">{question.topic}</span>
          ) : null}
        </div>

        <div className="mt-4 text-base leading-relaxed">
          <Markdown>{question.prompt}</Markdown>
        </div>

        <fieldset className="mt-5" disabled={submitting}>
          <legend className="text-muted-foreground text-xs">Select one answer</legend>
          <div className="mt-2 space-y-2">
            {question.choices.map((choice, choiceIndex) => {
              const checked = selectedIndex === choiceIndex;

              return (
                <label
                  className={cn(
                    "border-border hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                    checked && "border-accent bg-accent-soft",
                  )}
                  key={`${question.id}-${choiceIndex}`}
                >
                  <input
                    checked={checked}
                    className="accent-accent mt-1"
                    name={`question-${question.id}`}
                    onChange={() => selectAnswer(question.id, choiceIndex)}
                    type="radio"
                    value={choiceIndex}
                  />
                  <div className="min-w-0 flex-1 text-sm leading-relaxed">
                    <Markdown>{choice}</Markdown>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      {error ? (
        <p className="text-destructive mt-3 text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button
          disabled={index === 0 || submitting}
          onClick={() => setIndex((current) => Math.max(0, current - 1))}
          variant="ghost"
        >
          Previous
        </Button>

        {index < total - 1 ? (
          <Button
            disabled={selectedIndex === undefined}
            onClick={() => setIndex((current) => Math.min(total - 1, current + 1))}
          >
            Next question
          </Button>
        ) : (
          <Button disabled={!allAnswered || submitting} onClick={submit}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {submitting ? "Submitting…" : "Submit quiz"}
          </Button>
        )}
      </div>
    </section>
  );
}
