import {
  ArrowRight,
  Boxes,
  Check,
  Circle,
  MessageSquare,
  SlidersHorizontal,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAdminStats, listRecentUsers } from "@/lib/admin/queries";
import { getSettings } from "@/lib/settings";
import { formatRelativeTime } from "@/lib/utils";
import { requireAdminPage } from "@/lib/auth/session";

export default async function AdminOverviewPage() {
  await requireAdminPage();
  const [stats, recentUsers, settings] = await Promise.all([
    getAdminStats(),
    listRecentUsers(5),
    getSettings(),
  ]);

  const statCards = [
    { label: "Providers", value: stats.providerCount, icon: Boxes, href: "/admin/providers" },
    { label: "Models", value: stats.modelCount, icon: SlidersHorizontal, href: "/admin/models" },
    { label: "Users", value: stats.userCount, icon: Users, href: "/admin/users" },
    {
      label: "Conversations",
      value: stats.conversationCount,
      icon: MessageSquare,
      href: "/admin/users",
    },
  ];

  const setup = [
    {
      label: "Add a provider",
      description: "Connect OpenAI, Anthropic, Google, OpenRouter, or a local endpoint.",
      done: stats.providerCount > 0,
      href: "/admin/providers",
    },
    {
      label: "Add a model",
      description: "Choose the model IDs people can use and set their thinking behaviour.",
      done: stats.modelCount > 0,
      href: "/admin/models",
    },
    {
      label: "Choose a default model",
      description: "This is what new conversations use unless you override it per user.",
      done: stats.hasDefaultModel,
      href: "/admin/models",
    },
    {
      label: "Enable invite links",
      description: "Public signup stays off. Members can then invite people they trust.",
      done: settings.invitesEnabled,
      href: "/admin/settings",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">
            Control room
          </p>
          <h1 className="mt-2 font-serif text-4xl tracking-tight">JustChat admin</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
            Providers, models, access, and the limits that shape every conversation.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/providers">
            Add a provider
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <Link
            className="group border-border bg-card hover:border-accent/30 rounded-2xl border p-5 transition-colors"
            href={card.href}
            key={card.label}
          >
            <div className="flex items-center justify-between">
              <card.icon className="text-accent size-5" />
              <ArrowRight className="text-muted-foreground size-4 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <p className="mt-5 text-3xl font-medium tabular-nums">{card.value}</p>
            <p className="text-muted-foreground mt-1 text-sm">{card.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="border-border bg-card rounded-2xl border p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-medium">Setup checklist</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Get to a working chat in four steps.
              </p>
            </div>
            <Badge
              variant={stats.providerCount > 0 && stats.modelCount > 0 ? "success" : "warning"}
            >
              {stats.providerCount > 0 && stats.modelCount > 0 ? "Online" : "Setup needed"}
            </Badge>
          </div>

          <div className="mt-5 space-y-2">
            {setup.map((item, index) => (
              <Link
                className="border-border/70 hover:bg-muted/50 flex items-start gap-3 rounded-xl border p-3 transition-colors"
                href={item.href}
                key={item.label}
              >
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
                  {item.done ? (
                    <span className="bg-accent text-accent-foreground flex size-5 items-center justify-center rounded-full">
                      <Check className="size-3" />
                    </span>
                  ) : (
                    <Circle className="text-muted-foreground/50 size-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {index + 1}. {item.label}
                  </span>
                  <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
                    {item.description}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="border-border bg-card rounded-2xl border p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-medium">Newest people</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Accounts created through invites.
              </p>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin/users">View all</Link>
            </Button>
          </div>

          <div className="mt-4 space-y-1">
            {recentUsers.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
                No accounts yet. Create your first admin, then enable invites.
              </p>
            ) : (
              recentUsers.map((user) => (
                <div
                  className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5"
                  key={user.id}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="bg-accent-soft text-accent flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium">
                      <UserRound className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{user.name}</p>
                      <p className="text-muted-foreground truncate text-xs">{user.email}</p>
                    </div>
                  </div>
                  <span className="text-muted-foreground shrink-0 text-[11px]">
                    {formatRelativeTime(user.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
