import Link from "next/link";
import type { ReactNode } from "react";

import { Logo, Wordmark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-background relative flex min-h-dvh flex-col overflow-hidden">
      <div className="bg-accent/10 pointer-events-none absolute top-1/3 -left-40 size-[28rem] rounded-full blur-3xl" />
      <div className="bg-accent/10 pointer-events-none absolute -top-32 -right-40 size-[26rem] rounded-full blur-3xl" />

      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <Link
          href="/"
          className="focus-visible:ring-ring rounded-lg outline-none focus-visible:ring-2"
        >
          <Wordmark />
        </Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-20">
        <div className="mb-8 text-center">
          <Logo className="mx-auto mb-5" size={38} />
          <h1 className="font-serif text-4xl font-medium tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">{description}</p>
        </div>
        {children}
      </main>

      <footer className="text-muted-foreground relative z-10 pb-6 text-center text-xs">
        JustChat is open source and self-hosted.
      </footer>
    </div>
  );
}
