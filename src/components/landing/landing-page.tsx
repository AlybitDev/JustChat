import {
  ArrowRight,
  ArrowUp,
  Brain,
  Code2,
  Database,
  ImageIcon,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";

import { Logo, Wordmark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const features = [
  {
    icon: Database,
    title: "Your providers",
    description:
      "OpenAI, Anthropic, Google, OpenRouter, Ollama, or any OpenAI-compatible endpoint. Keys stay encrypted on your server.",
  },
  {
    icon: ShieldCheck,
    title: "Invite-only access",
    description:
      "Public signup is off. When the admin enables it, members create single-use links for the people they trust.",
  },
  {
    icon: Brain,
    title: "Thinking by model",
    description:
      "Set deep-thinking availability and fast/deep reasoning effort per model. Users get a simple toggle, not a wall of settings.",
  },
  {
    icon: ImageIcon,
    title: "Images, capped",
    description:
      "Attach images to a message with an admin-set limit — five by default — and only for models that can see them.",
  },
  {
    icon: Sparkles,
    title: "Context that fits",
    description:
      "Every chat respects an admin token budget. The context meter shows what is being sent, and old messages trim cleanly.",
  },
  {
    icon: Users,
    title: "Admin control plane",
    description:
      "Curate models, set the global default, override it per person, promote admins, and adjust limits without touching code.",
  },
];

export function LandingPage() {
  return (
    <div className="bg-background relative min-h-dvh overflow-hidden">
      <div className="bg-accent/10 pointer-events-none absolute top-0 left-1/2 h-[32rem] w-[52rem] -translate-x-1/2 rounded-full blur-3xl" />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Wordmark />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            className="text-muted-foreground hover:text-foreground hidden text-sm transition sm:block"
            href="https://github.com/AlybitDev/JustChat"
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </Link>
          <Button asChild size="sm">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto flex max-w-4xl flex-col items-center px-6 pt-16 pb-16 text-center sm:pt-24">
          <Badge className="mb-6" variant="outline">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Open source · Self-hosted
          </Badge>

          <h1 className="max-w-3xl font-serif text-5xl leading-[1.05] font-medium tracking-tight sm:text-7xl">
            A calmer place
            <br />
            to think.
          </h1>
          <p className="text-muted-foreground mt-6 max-w-xl text-base leading-relaxed sm:text-lg">
            JustChat is a quiet, admin-controlled AI workspace. Your providers, your models, your
            invite list — with the warmth of Claude and the focus of ChatGPT.
          </p>

          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/sign-in">
                Sign in
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="https://github.com/AlybitDev/JustChat" rel="noreferrer" target="_blank">
                <Code2 className="size-4" />
                View source
              </Link>
            </Button>
          </div>

          <div className="animate-slide-up mt-14 w-full max-w-2xl text-left">
            <div className="border-border bg-card/80 rounded-[1.75rem] border p-3 shadow-2xl shadow-black/10 backdrop-blur">
              <div className="text-muted-foreground flex items-center gap-3 px-2 pt-2 pb-3">
                <div className="border-border bg-muted flex size-9 items-center justify-center rounded-full border">
                  <span className="text-lg leading-none">+</span>
                </div>
                <span className="text-sm">How can I help you today?</span>
              </div>
              <div className="border-border bg-background/40 flex items-center justify-between rounded-2xl border px-3 py-2">
                <span className="text-muted-foreground flex items-center gap-2 text-xs">
                  <Logo size={14} />
                  Admin-managed model
                </span>
                <span className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-full">
                  <ArrowUp className="size-4" />
                </span>
              </div>
            </div>
            <p className="text-muted-foreground mt-3 text-center text-xs">
              Sign in to open the real workspace. Public signup is off.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">
                Built for control
              </p>
              <h2 className="mt-2 font-serif text-3xl tracking-tight sm:text-4xl">
                Everything the admin needs. Nothing the model shouldn&apos;t see.
              </h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div
                className="border-border bg-card/60 hover:bg-card rounded-2xl border p-5 transition-colors"
                key={feature.title}
              >
                <feature.icon className="text-accent size-5" />
                <h3 className="mt-4 font-medium">{feature.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="border-border bg-sidebar text-sidebar-foreground overflow-hidden rounded-3xl border p-8 sm:p-12">
            <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div>
                <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">
                  Deploy in minutes
                </p>
                <h2 className="mt-3 font-serif text-3xl tracking-tight sm:text-4xl">
                  Your server. Your database. Your keys.
                </h2>
                <p className="text-muted-foreground mt-4 max-w-xl text-sm leading-relaxed">
                  One Docker Compose stack brings up the app, PostgreSQL, migrations, and persistent
                  image storage. Add your first admin with one command.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button asChild>
                    <Link href="/sign-in">
                      Sign in
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link
                      href="https://github.com/AlybitDev/JustChat"
                      rel="noreferrer"
                      target="_blank"
                    >
                      Read the README
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="border-border bg-card text-card-foreground rounded-2xl border p-4">
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Logo size={16} />
                    Admin settings
                  </span>
                  <Badge variant="success">Live</Badge>
                </div>
                <div className="space-y-3 text-sm">
                  {[
                    ["Invite links", "Enabled"],
                    ["Max context", "32,000 tokens"],
                    ["Images per message", "5"],
                    ["Default model", "Claude Sonnet"],
                    ["Fast thinking", "Low"],
                  ].map(([label, value]) => (
                    <div
                      className="border-border flex items-center justify-between border-b pb-2 last:border-0 last:pb-0"
                      key={label}
                    >
                      <span className="text-muted-foreground">{label}</span>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-border relative z-10 border-t px-6 py-8">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-xs sm:flex-row">
          <span className="flex items-center gap-2">
            <Logo size={14} />
            JustChat · MIT licensed
          </span>
          <span>Invite-only by default. No telemetry.</span>
        </div>
      </footer>
    </div>
  );
}
