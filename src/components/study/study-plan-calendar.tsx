"use client";

import { CheckCircle2, Sparkles } from "lucide-react";
import { useRef, useState } from "react";

import { StudyPlanDayDialog } from "@/components/study/study-plan-day-dialog";
import { cn } from "@/lib/utils";
import {
  addDaysToDateKey,
  formatStudyPlanDate,
  formatStudyPlanMonth,
  todayDateKey,
} from "@/lib/study/plan-dates";
import type {
  MaterialSummary,
  StudyPlanDaySummary,
  StudyPlanDetail,
  StudyPlanItem,
} from "@/types/study";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday-first weekday index for a `YYYY-MM-DD` key. */
function weekdayIndex(dateKey: string): number {
  return (new Date(`${dateKey}T00:00:00.000Z`).getUTCDay() + 6) % 7;
}

type CalendarMonth = {
  key: string;
  label: string;
  days: Array<{ date: string; dayOfMonth: number } | null>;
};

function buildMonths(from: string, to: string): CalendarMonth[] {
  const months: CalendarMonth[] = [];
  let cursor = `${from.slice(0, 7)}-01`;

  while (cursor <= to) {
    const monthKey = cursor.slice(0, 7);
    const firstOfMonth = `${monthKey}-01`;
    const startOffset = weekdayIndex(firstOfMonth);
    const nextMonth = addDaysToDateKey(`${monthKey}-28`, 7).slice(0, 7);
    const daysInMonth =
      (new Date(`${nextMonth}-01T00:00:00.000Z`).getTime() -
        new Date(`${firstOfMonth}T00:00:00.000Z`).getTime()) /
      86_400_000;

    const cells: CalendarMonth["days"] = Array.from({ length: startOffset }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        date: `${monthKey}-${String(day).padStart(2, "0")}`,
        dayOfMonth: day,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);

    months.push({ key: monthKey, label: formatStudyPlanMonth(firstOfMonth), days: cells });
    cursor = `${nextMonth}-01`;
  }

  return months;
}

function itemsForDay(plan: StudyPlanDetail, date: string): StudyPlanItem[] {
  return plan.days.find((day) => day.date === date)?.items ?? [];
}

function summarizeDay(items: StudyPlanItem[]): {
  count: number;
  completed: number;
  hasAi: boolean;
} {
  return {
    count: items.length,
    completed: items.filter((item) => item.completedAt !== null).length,
    hasAi: items.some((item) => item.source === "ai"),
  };
}

function emptyDay(date: string): StudyPlanDaySummary {
  return { date, items: [], completedItems: 0 };
}

/**
 * Month calendars between today and the exam. Every day opens a dialog with
 * that day's items, their material links, and completion toggles, so a busy
 * day stays compact in the calendar.
 */
export function StudyPlanCalendar({
  courseId,
  plan,
  materials,
}: {
  courseId: string;
  plan: StudyPlanDetail;
  materials: MaterialSummary[];
}) {
  const today = todayDateKey();
  const firstItemDate = plan.days[0]?.date;
  const from = firstItemDate && firstItemDate < today ? firstItemDate : today;
  const months = buildMonths(from, plan.examDate);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Radix returns focus only to a real trigger. The calendar has one button per
  // day and no DialogTrigger, so remember the button that opened the dialog.
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // Keep the dialog mounted after closing so Radix can run its close autofocus
  // handler and return focus to the day button. Unmounting it skips that step.
  const openDay = selectedDate
    ? (plan.days.find((day) => day.date === selectedDate) ?? emptyDay(selectedDate))
    : null;

  return (
    <div className="space-y-6">
      {months.map((month) => (
        <section aria-labelledby={`plan-month-${month.key}`} key={month.key}>
          <h3 className="mb-2 text-sm font-medium" id={`plan-month-${month.key}`}>
            {month.label}
          </h3>
          <div className="border-border bg-card overflow-hidden rounded-2xl border">
            <div className="text-muted-foreground grid grid-cols-7 border-b px-2 py-2 text-center text-[11px] font-medium tracking-wide uppercase">
              {WEEKDAYS.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 p-2">
              {month.days.map((cell, index) => {
                if (!cell) {
                  return (
                    <span aria-hidden className="min-h-16 rounded-lg" key={`blank-${index}`} />
                  );
                }

                const items = itemsForDay(plan, cell.date);
                const summary = summarizeDay(items);
                const isToday = cell.date === today;
                const isExam = cell.date === plan.examDate;
                const isPast = cell.date < today;
                const isAfterExam = cell.date > plan.examDate;
                const isBeforePlan = cell.date < (firstItemDate ?? today) && !items.length;
                const clickable = !isExam && !isAfterExam;

                return (
                  <button
                    aria-label={`${formatStudyPlanDate(cell.date)}${
                      summary.count > 0
                        ? `, ${summary.count} ${summary.count === 1 ? "study item" : "study items"}`
                        : ", no study items"
                    }`}
                    className={cn(
                      "focus-visible:ring-ring relative flex min-h-16 flex-col items-start rounded-lg border border-transparent p-1.5 text-left transition outline-none focus-visible:ring-2",
                      clickable && "hover:border-accent/30 hover:bg-muted/60",
                      isToday && "border-accent/40 bg-accent-soft/40",
                      isExam && "bg-muted/40 cursor-default",
                      isAfterExam && "cursor-default opacity-30",
                      isPast && !isToday && "opacity-60",
                      isBeforePlan && !isToday && "opacity-40",
                    )}
                    disabled={!clickable}
                    key={cell.date}
                    onClick={(event) => {
                      triggerRef.current = event.currentTarget;
                      setSelectedDate(cell.date);
                      setDialogOpen(true);
                    }}
                    type="button"
                  >
                    <span
                      className={cn(
                        "text-xs font-medium tabular-nums",
                        isToday && "text-accent",
                        isExam && "text-muted-foreground",
                      )}
                    >
                      {cell.dayOfMonth}
                    </span>
                    {isToday ? (
                      <span className="text-accent text-[10px] font-medium">Today</span>
                    ) : null}
                    {isExam ? (
                      <span className="text-muted-foreground text-[10px] font-medium">Exam</span>
                    ) : null}
                    {summary.count > 0 ? (
                      <span className="mt-auto flex items-center gap-1 text-[10px]">
                        {summary.completed === summary.count ? (
                          <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                        ) : null}
                        {summary.hasAi ? (
                          <Sparkles className="text-muted-foreground size-3" />
                        ) : null}
                        <span className="text-muted-foreground tabular-nums">
                          {summary.completed}/{summary.count}
                        </span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ))}

      {openDay ? (
        <StudyPlanDayDialog
          courseId={courseId}
          day={openDay}
          key={openDay.date}
          materials={materials}
          onOpenChange={setDialogOpen}
          open={dialogOpen}
          plan={plan}
          returnFocusTo={triggerRef}
        />
      ) : null}
    </div>
  );
}
