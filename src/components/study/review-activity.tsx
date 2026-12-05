import { Flame } from "lucide-react";

import type { ReviewActivitySummary } from "@/lib/study/streaks";
import { cn } from "@/lib/utils";

function weekdayLabel(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
}

export function ReviewActivity({
  activity,
  className,
  headingLevel = 2,
}: {
  activity: ReviewActivitySummary;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const maxCount = Math.max(1, ...activity.days.map((day) => day.count));
  const reviewsLabel = `${activity.reviewsLast7Days} ${
    activity.reviewsLast7Days === 1 ? "review" : "reviews"
  } in the last 7 days`;

  return (
    <section aria-labelledby="activity-heading" className={cn("mt-3", className)}>
      <div className="border-border bg-card h-full rounded-2xl border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
              <Flame className="size-5" />
            </span>
            <div>
              <Heading className="font-medium" id="activity-heading">
                Review activity
              </Heading>
              <p className="text-muted-foreground mt-1 text-sm">
                {activity.currentStreak > 0
                  ? `${activity.currentStreak}-day streak · ${reviewsLabel}.`
                  : activity.reviewsLast7Days > 0
                    ? `No active streak · ${reviewsLabel}.`
                    : "No active streak yet. Review a due card to start one."}
              </p>
            </div>
          </div>
          <span className="text-muted-foreground text-xs">
            {activity.activeDays} of 7 active {activity.activeDays === 1 ? "day" : "days"}
          </span>
        </div>

        <div
          aria-label={`Review activity for the last seven days. ${reviewsLabel}.`}
          className="mt-5 flex h-24 items-end gap-1.5"
          role="img"
        >
          {activity.days.map((day) => (
            <div className="flex h-full flex-1 flex-col justify-end gap-1" key={day.date}>
              <span className="text-muted-foreground text-center text-[10px] tabular-nums">
                {day.count}
              </span>
              <div
                className="bg-accent/70 w-full rounded-t"
                style={{
                  height:
                    day.count === 0 ? 4 : Math.max(12, Math.round((day.count / maxCount) * 64)),
                }}
                title={`${day.date}: ${day.count} ${day.count === 1 ? "review" : "reviews"}`}
              />
              <span className="text-muted-foreground text-center text-[10px]">
                {weekdayLabel(day.date)}
              </span>
            </div>
          ))}
        </div>

        <ul className="sr-only">
          {activity.days.map((day) => (
            <li key={day.date}>
              {weekdayLabel(day.date)} {day.date}: {day.count}{" "}
              {day.count === 1 ? "review" : "reviews"}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
