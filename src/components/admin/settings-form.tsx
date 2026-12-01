"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function SettingsForm({
  initial,
}: {
  initial: {
    invitesEnabled: boolean;
    maxContextTokens: number;
    maxImagesPerMessage: number;
  };
}) {
  const router = useRouter();
  const [invitesEnabled, setInvitesEnabled] = useState(initial.invitesEnabled);
  const [maxContextTokens, setMaxContextTokens] = useState(initial.maxContextTokens);
  const [maxImagesPerMessage, setMaxImagesPerMessage] = useState(initial.maxImagesPerMessage);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitesEnabled,
          maxContextTokens,
          maxImagesPerMessage,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not save the settings");
      }

      toast.success("Settings saved");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="max-w-3xl space-y-6" onSubmit={onSubmit}>
      <div>
        <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">Deployment</p>
        <h1 className="mt-2 font-serif text-3xl tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Access and chat limits apply to everyone. Changes take effect on the next request.
        </p>
      </div>

      <section className="border-border bg-card rounded-2xl border p-5">
        <h2 className="font-medium">Access</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Public signup is always off. Invite links let existing members bring people in.
        </p>

        <div className="border-border mt-5 flex items-center justify-between gap-6 rounded-xl border p-4">
          <div>
            <p className="text-sm font-medium">Invite links</p>
            <p className="text-muted-foreground mt-1 max-w-xl text-xs leading-relaxed">
              When enabled, any signed-in member can create a single-use link that expires after
              seven days. Turning this off pauses new signups without deleting existing accounts.
            </p>
          </div>
          <Switch
            aria-label="Enable invite links"
            checked={invitesEnabled}
            onCheckedChange={setInvitesEnabled}
          />
        </div>
      </section>

      <section className="border-border bg-card rounded-2xl border p-5">
        <h2 className="font-medium">Chat limits</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          These are deployment-wide limits. A model&apos;s own context window can be smaller.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="max-context">Max context per chat</Label>
            <Input
              id="max-context"
              max={1_000_000}
              min={1024}
              onChange={(event) => setMaxContextTokens(Number(event.target.value))}
              required
              type="number"
              value={maxContextTokens}
            />
            <p className="text-muted-foreground text-xs leading-relaxed">
              Estimated tokens sent to the model, including history. Older messages are trimmed when
              the budget is reached.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="max-images">Max images per message</Label>
            <Input
              id="max-images"
              max={20}
              min={0}
              onChange={(event) => setMaxImagesPerMessage(Number(event.target.value))}
              required
              type="number"
              value={maxImagesPerMessage}
            />
            <p className="text-muted-foreground text-xs leading-relaxed">
              Default is 5. Set to 0 to disable image uploads on this deployment.
            </p>
          </div>
        </div>
      </section>

      <div className="border-border bg-card flex items-center justify-between gap-4 rounded-2xl border p-4">
        <p className="text-muted-foreground text-xs">
          Provider keys, model settings, and user roles live in their own sections.
        </p>
        <Button disabled={saving} type="submit">
          <Save className="size-4" />
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}
