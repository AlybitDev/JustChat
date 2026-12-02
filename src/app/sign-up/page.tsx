import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { invites, users } from "@/lib/db/schema";
import { hashInviteToken, inviteStatus } from "@/lib/invites";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Create account",
};

type PageProps = {
  searchParams: Promise<{ invite?: string | string[] }>;
};

function AccessMessage({ title, description }: { title: string; description: string }) {
  return (
    <div className="border-border bg-card rounded-2xl border p-6 text-center">
      <h2 className="font-serif text-2xl">{title}</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{description}</p>
      <Link className={cn(buttonVariants({ variant: "outline" }), "mt-6 w-full")} href="/sign-in">
        Back to sign in
      </Link>
    </div>
  );
}

export default async function SignUpPage({ searchParams }: PageProps) {
  // A stale session or an unavailable database should still show the invite flow.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect("/");

  const params = await searchParams;
  const token = Array.isArray(params.invite) ? params.invite[0] : params.invite;

  const settings = await getSettings();
  if (!settings.invitesEnabled) {
    return (
      <AuthShell
        description="The admin has paused new account creation."
        title="Invites are paused"
      >
        <AccessMessage
          description="Ask an existing member to let the admin know, then try again once invite links are enabled."
          title="Signups are temporarily closed"
        />
      </AuthShell>
    );
  }

  if (!token) {
    return (
      <AuthShell
        description="JustChat is invite-only. You need a personal invite link to create an account."
        title="Invitation required"
      >
        <AccessMessage
          description="Ask someone who already uses this JustChat deployment to create an invite link for you."
          title="This door needs a key"
        />
      </AuthShell>
    );
  }

  const db = getDb();
  const [found] = await db
    .select({
      invite: invites,
      inviterName: users.name,
    })
    .from(invites)
    .innerJoin(users, eq(invites.createdBy, users.id))
    .where(and(eq(invites.tokenHash, hashInviteToken(token)), isNull(invites.usedAt)))
    .limit(1);

  if (!found || inviteStatus(found.invite) !== "active") {
    return (
      <AuthShell
        description="This invite is no longer valid. Ask for a fresh link."
        title="Invite expired"
      >
        <AccessMessage
          description="Invite links are single-use and expire after seven days by default. Ask a member for a new one."
          title="This link has expired"
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      description={`${found.inviterName} invited you. Choose a name and password to join.`}
      title="You're invited"
    >
      <SignUpForm inviteToken={token} inviterName={found.inviterName} />
    </AuthShell>
  );
}
