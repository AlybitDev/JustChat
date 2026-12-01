"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import type { ProviderDTO } from "@/types/admin";
import type { ProviderType } from "@/types/chat";

const providerTypes: Array<{ value: ProviderType; label: string }> = [
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "google", label: "Google Gemini" },
  { value: "openrouter", label: "OpenRouter" },
  { value: "openai-compatible", label: "OpenAI-compatible / Ollama" },
];

function providerTypeLabel(type: ProviderType) {
  return providerTypes.find((item) => item.value === type)?.label ?? type;
}

type ProviderFormState = {
  name: string;
  type: ProviderType;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
};

const emptyForm: ProviderFormState = {
  name: "",
  type: "openai",
  baseUrl: "",
  apiKey: "",
  enabled: true,
};

function ProviderForm({
  provider,
  onSaved,
  onCancel,
}: {
  provider: ProviderDTO | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ProviderFormState>(
    provider
      ? {
          name: provider.name,
          type: provider.type,
          baseUrl: provider.baseUrl ?? "",
          apiKey: "",
          enabled: provider.enabled,
        }
      : emptyForm,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ProviderFormState>(key: K, value: ProviderFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        provider ? `/api/admin/providers/${provider.id}` : "/api/admin/providers",
        {
          method: provider ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            type: form.type,
            baseUrl: form.baseUrl,
            apiKey: form.apiKey || undefined,
            enabled: form.enabled,
          }),
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not save the provider");
      }

      toast.success(provider ? "Provider updated" : "Provider added");
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the provider");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div className="space-y-2">
        <Label htmlFor="provider-name">Name</Label>
        <Input
          autoFocus
          id="provider-name"
          onChange={(event) => update("name", event.target.value)}
          placeholder="My OpenAI account"
          required
          value={form.name}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="provider-type">Provider type</Label>
        <NativeSelect
          id="provider-type"
          onChange={(event) => update("type", event.target.value as ProviderType)}
          value={form.type}
        >
          {providerTypes.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-2">
        <Label htmlFor="provider-base-url">Base URL</Label>
        <Input
          id="provider-base-url"
          onChange={(event) => update("baseUrl", event.target.value)}
          placeholder={
            form.type === "openai-compatible"
              ? "http://localhost:11434/v1"
              : "Leave blank for the official endpoint"
          }
          value={form.baseUrl}
        />
        <p className="text-muted-foreground text-xs">
          Custom URLs must use HTTPS unless private provider URLs are enabled. OpenAI-compatible
          providers require a base URL.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="provider-api-key">API key</Label>
        <Input
          autoComplete="off"
          id="provider-api-key"
          onChange={(event) => update("apiKey", event.target.value)}
          placeholder={
            provider ? `Leave blank to keep ${provider.apiKeyHint}` : "Paste the provider key"
          }
          type="password"
          value={form.apiKey}
        />
        <p className="text-muted-foreground text-xs">
          Keys are encrypted before they are stored. They are never sent back to the browser.
        </p>
      </div>

      <div className="border-border flex items-center justify-between rounded-xl border px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">Enabled</p>
          <p className="text-muted-foreground text-xs">Disabled providers hide all their models.</p>
        </div>
        <Switch
          aria-label="Enable provider"
          checked={form.enabled}
          onCheckedChange={(value) => update("enabled", value)}
        />
      </div>

      {error ? (
        <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button onClick={onCancel} type="button" variant="ghost">
          Cancel
        </Button>
        <Button disabled={saving} type="submit">
          {saving ? "Saving…" : provider ? "Save changes" : "Add provider"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ProvidersManager({ providers }: { providers: ProviderDTO[] }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderDTO | null>(null);
  const sessionRef = useRef(0);
  const [session, setSession] = useState(0);

  function beginSession(nextEditing: ProviderDTO | null) {
    sessionRef.current += 1;
    setSession(sessionRef.current);
    setEditing(nextEditing);
    setDialogOpen(true);
  }

  function openNew() {
    beginSession(null);
  }

  function closeDialog() {
    sessionRef.current += 1;
    setSession(sessionRef.current);
    setDialogOpen(false);
    setEditing(null);
  }

  function handleSaved(savedSession: number) {
    router.refresh();
    if (sessionRef.current === savedSession) {
      closeDialog();
    }
  }
  const [testingId, setTestingId] = useState<string | null>(null);

  async function testProvider(provider: ProviderDTO) {
    setTestingId(provider.id);
    try {
      const response = await fetch("/api/admin/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: provider.id }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        latencyMs?: number;
        error?: string;
      } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not test the provider");
      if (payload?.ok) {
        toast.success(`${payload.message ?? "Connected"} · ${payload.latencyMs ?? 0}ms`);
      } else {
        toast.error(payload?.message ?? "The provider did not accept the connection");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not test the provider");
    } finally {
      setTestingId(null);
    }
  }

  async function removeProvider(provider: ProviderDTO) {
    if (
      !window.confirm(
        `Delete “${provider.name}”? Its ${provider.modelCount} model${provider.modelCount === 1 ? "" : "s"} will also be removed.`,
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/admin/providers/${provider.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the provider");
      }
      toast.success("Provider deleted");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the provider");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">Connections</p>
          <h1 className="mt-2 font-serif text-3xl tracking-tight">Providers</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
            Add the services that power JustChat. Keys are encrypted at rest and never returned to
            the browser.
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus className="size-4" />
          Add provider
        </Button>
      </div>

      {providers.length === 0 ? (
        <div className="border-border bg-card/50 rounded-2xl border border-dashed p-10 text-center">
          <p className="font-medium">No providers yet</p>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
            Start with your main provider, then add the models people should be able to use.
          </p>
          <Button className="mt-5" onClick={openNew}>
            <Plus className="size-4" />
            Add your first provider
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {providers.map((provider) => (
            <div
              className="border-border bg-card flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
              key={provider.id}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{provider.name}</h2>
                  <Badge variant="secondary">{providerTypeLabel(provider.type)}</Badge>
                  <Badge variant={provider.enabled ? "success" : "warning"}>
                    {provider.enabled ? "Enabled" : "Disabled"}
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-1 truncate text-xs">
                  {provider.baseUrl || "Official endpoint"} · {provider.apiKeyHint} ·{" "}
                  {provider.modelCount} model{provider.modelCount === 1 ? "" : "s"}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-1.5">
                <Button
                  disabled={testingId === provider.id}
                  onClick={() => testProvider(provider)}
                  size="sm"
                  variant="outline"
                >
                  {testingId === provider.id ? "Testing…" : "Test"}
                </Button>
                <Button
                  aria-label={`Edit ${provider.name}`}
                  onClick={() => {
                    beginSession(provider);
                  }}
                  size="icon"
                  variant="ghost"
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  aria-label={`Delete ${provider.name}`}
                  className="text-red-500 hover:text-red-600"
                  onClick={() => removeProvider(provider)}
                  size="icon"
                  variant="ghost"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (open) setDialogOpen(true);
          else closeDialog();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit provider" : "Add provider"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update the connection details. Leave the key blank to keep the existing one."
                : "Connect a hosted API or an OpenAI-compatible endpoint."}
            </DialogDescription>
          </DialogHeader>
          <ProviderForm
            key={editing?.id ?? "new"}
            onCancel={closeDialog}
            onSaved={() => handleSaved(session)}
            provider={editing}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
