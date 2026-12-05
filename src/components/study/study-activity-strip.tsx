import { Flame } from "lucide-react";

import type { ReviewActivitySummary } from "@/lib/study/streaks";

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
}

/**
 * Compact dashboard summary. Activity still comes from card reviews, but the
 * dashboard presents it as study activity instead of review progress.
 */
export function StudyActivityStrip({ activity }: { activity: ReviewActivitySummary }) {
  const maxCount = Math.max(1, ...activity.days.map((day) => day.count));
  const cardsLabel = `${activity.reviewsLast7Days} ${
    activity.reviewsLast7Days === 1 ? "card" : "cards"
  } in the last 7 days`;

  return (
    <section aria-labelledby="study-activity-heading" className="mt-6">
      <div className="border-border bg-card flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3">
        <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
          <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Flame className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-medium" id="study-activity-heading">
              Study activity
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {activity.currentStreak > 0
                ? `${activity.currentStreak}-day streak · ${cardsLabel}.`
                : activity.reviewsLast7Days > 0
                  ? `No active streak · ${cardsLabel}.`
                  : "No study activity yet. Practice a card to start a streak."}
            </p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <div
            aria-label={`Study activity for the last seven days. ${cardsLabel}.`}
            className="flex h-8 items-end gap-1"
            role="img"
          >
            {activity.days.map((day) => (
              <div className="flex h-full w-2 flex-col justify-end" key={day.date}>
                <div
                  className="bg-accent/70 w-full rounded-t"
                  style={{
                    height:
                      day.count === 0 ? 3 : Math.max(8, Math.round((day.count / maxCount) * 32)),
                  }}
                  title={`${day.date}: ${day.count} ${day.count === 1 ? "card" : "cards"}`}
                />
              </div>
            ))}
          </div>
          <span className="text-muted-foreground text-xs">
            {activity.activeDays} of 7 active {activity.activeDays === 1 ? "day" : "days"}
          </span>
        </div>
        <ul className="sr-only">
          {activity.days.map((day) => (
            <li key={day.date}>
              {dayLabel(day.date)} {day.date}: {day.count}{" "}
              {day.count === 1 ? "card studied" : "cards studied"}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
