"use client";

import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { RelativeTime } from "@/components/ui/relative-time";
import { isCardDue } from "@/lib/study/scheduler";

export function CardDueBadge({
  dueAt,
  reviewed,
  now,
}: {
  dueAt: string | null;
  reviewed: boolean;
  now: string;
}) {
  const [clockMs, setClockMs] = useState(() => new Date(now).getTime());
  const nowDate = useMemo(() => new Date(clockMs), [clockMs]);
  const due = isCardDue(dueAt, nowDate);

  useEffect(() => {
    if (!dueAt) return;
    const deadline = Date.parse(dueAt);
    if (!Number.isFinite(deadline) || deadline <= clockMs) return;

    const delay = Math.min(Math.max(0, deadline - Date.now() + 1_000), 2_147_483_647);
    const timer = window.setTimeout(() => setClockMs(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [dueAt, clockMs]);

  if (!reviewed) return <Badge variant="secondary">New</Badge>;
  if (!dueAt) return <Badge variant="secondary">Reviewed</Badge>;
  if (due) return <Badge variant="warning">Due now</Badge>;

  return (
    <Badge variant="secondary">
      Next review <RelativeTime value={dueAt} />
    </Badge>
  );
}
