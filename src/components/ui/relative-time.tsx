import { formatRelativeTime } from "@/lib/utils";

const absoluteFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/**
 * Show relative time without a hydration mismatch. Server and client format
 * against different clock readings, which can cross a rounding boundary
 * ("9 seconds ago" vs "8 seconds ago"); the deterministic absolute title is
 * rendered alongside and the text difference is suppressed.
 */
export function RelativeTime({ value }: { value: string }) {
  return (
    <time
      dateTime={value}
      suppressHydrationWarning
      title={`${absoluteFormatter.format(new Date(value))} UTC`}
    >
      {formatRelativeTime(value)}
    </time>
  );
}
