import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getCurrentUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function SignInPage() {
  // A stale session or an unavailable database should still show the form.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect("/");

  let invitesEnabled = false;
  try {
    const settings = await getSettings();
    invitesEnabled = settings.invitesEnabled;
  } catch {
    // The sign-in page can still render while the database is starting.
  }

  return (
    <AuthShell
      description="Your providers, your models, your conversations. Sign in to continue."
      title="Welcome back"
    >
      <SignInForm invitesEnabled={invitesEnabled} />
    </AuthShell>
  );
}
