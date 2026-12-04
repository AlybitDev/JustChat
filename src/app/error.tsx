"use client";

import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center px-6 text-center">
      <h1 className="font-serif text-2xl font-medium">Something went wrong</h1>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        The app could not load this page. If this is a new deployment or after an update, check the
        server logs, run <code>pnpm db:migrate</code>, and verify your <code>justchat.toml</code>
        configuration, then restart the app.
      </p>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
