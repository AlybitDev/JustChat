import { Target } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  TOPIC_MASTERY_MIN_EVIDENCE,
  type CourseTopicMastery,
  type TopicMastery,
  type TopicMasteryBand,
} from "@/lib/study/mastery";

const MAX_VISIBLE_TOPICS = 6;

const BAND_META: Record<
  TopicMasteryBand,
  { label: string; badge: NonNullable<BadgeProps["variant"]>; bar: string }
> = {
  strong: { label: "Strong", badge: "success", bar: "bg-emerald-500" },
  developing: { label: "Developing", badge: "warning", bar: "bg-amber-500" },
  weak: { label: "Focus", badge: "danger", bar: "bg-red-500" },
  limited: { label: "Limited data", badge: "secondary", bar: "bg-muted-foreground/40" },
};

function percent(value: number): number {
  return Math.round(value * 100);
}

function evidenceLabel(topic: TopicMastery): string {
  const parts: string[] = [];
  if (topic.cardCount > 0) {
    parts.push(`${topic.cardCount} ${topic.cardCount === 1 ? "card" : "cards"}`);
  }
  if (topic.quizQuestionCount > 0) {
    parts.push(
      `${topic.quizQuestionCount} quiz ${topic.quizQuestionCount === 1 ? "question" : "questions"}`,
    );
  }
  return parts.join(" · ");
}

export function TopicMasteryPanel({ mastery }: { mastery: CourseTopicMastery }) {
  const visibleTopics = mastery.topics.slice(0, MAX_VISIBLE_TOPICS);
  const hiddenCount = mastery.topics.length - visibleTopics.length;
  const focusTopics = mastery.weakTopics.slice(0, MAX_VISIBLE_TOPICS);
  const hiddenFocusCount = mastery.weakTopics.length - focusTopics.length;
  const overallPercent = mastery.overallMastery === null ? null : percent(mastery.overallMastery);

  return (
    <section aria-labelledby="mastery-heading" className="mt-3">
      <div className="border-border bg-card rounded-2xl border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
              <Target className="size-5" />
            </span>
            <div>
              <h2 className="font-medium" id="mastery-heading">
                Topic mastery
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {overallPercent === null
                  ? "Review cards or take a quiz; topic estimates appear here."
                  : `${mastery.topics.length} ${
                      mastery.topics.length === 1 ? "topic" : "topics"
                    } tracked · ${overallPercent}% overall.`}
              </p>
            </div>
          </div>
          {mastery.weakTopics.length > 0 ? (
            <Badge variant="danger">
              {mastery.weakTopics.length} need{mastery.weakTopics.length === 1 ? "s" : ""} practice
            </Badge>
          ) : null}
        </div>

        {mastery.topics.length === 0 ? (
          <p className="text-muted-foreground mt-4 rounded-xl border border-dashed p-4 text-sm leading-relaxed">
            New cards and quiz questions include a topic label. Review a card or answer a quiz
            question to build the first estimate.
          </p>
        ) : (
          <>
            {mastery.weakTopics.length > 0 ? (
              <div className="mt-4">
                <h3 className="text-muted-foreground text-xs font-medium tracking-[0.16em] uppercase">
                  Focus next
                </h3>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {focusTopics.map((topic) => (
                    <li key={topic.topic}>
                      <Badge className="max-w-full break-words" variant="danger">
                        {topic.topic} · {percent(topic.mastery)}%
                      </Badge>
                    </li>
                  ))}
                  {hiddenFocusCount > 0 ? (
                    <li>
                      <Badge variant="secondary">+{hiddenFocusCount} more</Badge>
                    </li>
                  ) : null}
                </ul>
              </div>
            ) : null}

            <ul className="mt-4 space-y-3">
              {visibleTopics.map((topic) => {
                const meta = BAND_META[topic.band];
                const topicPercent = percent(topic.mastery);
                return (
                  <li key={topic.topic}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">{topic.topic}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {topicPercent}%
                        </span>
                        <Badge variant={meta.badge}>{meta.label}</Badge>
                      </span>
                    </div>
                    <div
                      aria-label={`${topic.topic}: ${topicPercent}% mastery`}
                      aria-valuemax={100}
                      aria-valuemin={0}
                      aria-valuenow={topicPercent}
                      className="bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full"
                      role="progressbar"
                    >
                      <div
                        className={`h-full rounded-full ${meta.bar}`}
                        style={{ width: `${topicPercent}%` }}
                      />
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">{evidenceLabel(topic)}</p>
                  </li>
                );
              })}
            </ul>

            {hiddenCount > 0 ? (
              <p className="text-muted-foreground mt-3 text-xs">
                Showing {visibleTopics.length} of {mastery.topics.length} topics. Weak topics stay
                at the top of this list.
              </p>
            ) : null}

            <p className="text-muted-foreground border-border mt-4 border-t pt-3 text-xs leading-relaxed">
              Based on each card&apos;s latest rating and each quiz question&apos;s latest answer.
              Topics need {TOPIC_MASTERY_MIN_EVIDENCE} signals before they can be listed as weak or
              strong.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
