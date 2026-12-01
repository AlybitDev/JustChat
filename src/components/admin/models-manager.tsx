"use client";

import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import Link from "next/link";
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
import type { ModelDTO, ProviderDTO } from "@/types/admin";
import { THINKING_EFFORTS, type ThinkingEffort } from "@/types/chat";

const effortLabels: Record<ThinkingEffort, string> = {
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  max: "Max",
};

type ModelFormState = {
  providerId: string;
  providerModelId: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsVision: boolean;
  supportsDeepThinking: boolean;
  fastThinkingEffort: ThinkingEffort;
  deepThinkingEffort: ThinkingEffort;
  enabled: boolean;
  isDefault: boolean;
  sortOrder: number;
};

function initialForm(providers: ProviderDTO[], model: ModelDTO | null): ModelFormState {
  if (model) {
    return {
      providerId: model.providerId,
      providerModelId: model.providerModelId,
      displayName: model.displayName,
      contextWindow: model.contextWindow,
      maxOutputTokens: model.maxOutputTokens,
      supportsVision: model.supportsVision,
      supportsDeepThinking: model.supportsDeepThinking,
      fastThinkingEffort: model.fastThinkingEffort,
      deepThinkingEffort: model.deepThinkingEffort,
      enabled: model.enabled,
      isDefault: model.isDefault,
      sortOrder: model.sortOrder,
    };
  }

  return {
    providerId: providers[0]?.id ?? "",
    providerModelId: "",
    displayName: "",
    contextWindow: 128000,
    maxOutputTokens: 8192,
    supportsVision: false,
    supportsDeepThinking: false,
    fastThinkingEffort: "low",
    deepThinkingEffort: "high",
    enabled: true,
    isDefault: false,
    sortOrder: 0,
  };
}

function ModelForm({
  model,
  providers,
  onSaved,
  onCancel,
}: {
  model: ModelDTO | null;
  providers: ProviderDTO[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ModelFormState>(() => initialForm(providers, model));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ModelFormState>(key: K, value: ModelFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(model ? `/api/admin/models/${model.id}` : "/api/admin/models", {
        method: model ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not save the model");
      }

      toast.success(model ? "Model updated" : "Model added");
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the model");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div className="space-y-2">
        <Label htmlFor="model-provider">Provider</Label>
        <NativeSelect
          id="model-provider"
          onChange={(event) => update("providerId", event.target.value)}
          required
          value={form.providerId}
        >
          {providers.length === 0 ? <option value="">Add a provider first</option> : null}
          {providers.map((provider) => (
            <option key={provider.id} value={provider.id}>
              {provider.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="model-provider-id">Provider model ID</Label>
          <Input
            id="model-provider-id"
            onChange={(event) => update("providerModelId", event.target.value)}
            placeholder="claude-sonnet-4-5"
            required
            value={form.providerModelId}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="model-display-name">Display name</Label>
          <Input
            id="model-display-name"
            onChange={(event) => update("displayName", event.target.value)}
            placeholder="Claude Sonnet"
            required
            value={form.displayName}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="model-context">Context window</Label>
          <Input
            id="model-context"
            min={2048}
            onChange={(event) => update("contextWindow", Number(event.target.value))}
            required
            type="number"
            value={form.contextWindow}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="model-max-output">Max output tokens</Label>
          <Input
            id="model-max-output"
            min={128}
            onChange={(event) => update("maxOutputTokens", Number(event.target.value))}
            required
            type="number"
            value={form.maxOutputTokens}
          />
        </div>
      </div>
      <p className="text-muted-foreground -mt-2 text-xs">
        Max output must be smaller than the context window. The admin context limit is applied
        separately.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="fast-effort">Fast thinking effort</Label>
          <NativeSelect
            id="fast-effort"
            onChange={(event) => update("fastThinkingEffort", event.target.value as ThinkingEffort)}
            value={form.fastThinkingEffort}
          >
            {THINKING_EFFORTS.map((effort) => (
              <option key={effort} value={effort}>
                {effortLabels[effort]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="deep-effort">Deep thinking effort</Label>
          <NativeSelect
            disabled={!form.supportsDeepThinking}
            id="deep-effort"
            onChange={(event) => update("deepThinkingEffort", event.target.value as ThinkingEffort)}
            value={form.deepThinkingEffort}
          >
            {THINKING_EFFORTS.map((effort) => (
              <option key={effort} value={effort}>
                {effortLabels[effort]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="border-border space-y-2 rounded-xl border p-3">
        <div className="flex items-center justify-between gap-4 py-1">
          <div>
            <p className="text-sm font-medium">Vision</p>
            <p className="text-muted-foreground text-xs">Allow image attachments for this model.</p>
          </div>
          <Switch
            aria-label="Enable vision"
            checked={form.supportsVision}
            onCheckedChange={(value) => update("supportsVision", value)}
          />
        </div>
        <div className="border-border flex items-center justify-between gap-4 border-t py-1 pt-3">
          <div>
            <p className="text-sm font-medium">Deep thinking</p>
            <p className="text-muted-foreground text-xs">
              Show the deep-thinking toggle and use the deep effort.
            </p>
          </div>
          <Switch
            aria-label="Enable deep thinking"
            checked={form.supportsDeepThinking}
            onCheckedChange={(value) => update("supportsDeepThinking", value)}
          />
        </div>
        <div className="border-border flex items-center justify-between gap-4 border-t py-1 pt-3">
          <div>
            <p className="text-sm font-medium">Enabled</p>
            <p className="text-muted-foreground text-xs">Disabled models are hidden from users.</p>
          </div>
          <Switch
            aria-label="Enable model"
            checked={form.enabled}
            onCheckedChange={(value) => update("enabled", value)}
          />
        </div>
        <div className="border-border flex items-center justify-between gap-4 border-t py-1 pt-3">
          <div>
            <p className="text-sm font-medium">Default model</p>
            <p className="text-muted-foreground text-xs">
              New conversations start here unless a user has an override.
            </p>
          </div>
          <Switch
            aria-label="Use as default model"
            checked={form.isDefault}
            onCheckedChange={(value) => update("isDefault", value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="sort-order">Sort order</Label>
        <Input
          id="sort-order"
          min={0}
          onChange={(event) => update("sortOrder", Number(event.target.value))}
          type="number"
          value={form.sortOrder}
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
        <Button disabled={saving || !form.providerId} type="submit">
          {saving ? "Saving…" : model ? "Save changes" : "Add model"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ModelsManager({
  models,
  providers,
}: {
  models: ModelDTO[];
  providers: ProviderDTO[];
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ModelDTO | null>(null);
  const sessionRef = useRef(0);
  const [session, setSession] = useState(0);

  function beginSession(nextEditing: ModelDTO | null) {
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

  async function removeModel(model: ModelDTO) {
    if (!window.confirm(`Delete “${model.displayName}” from the catalogue?`)) return;

    try {
      const response = await fetch(`/api/admin/models/${model.id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the model");
      }
      toast.success("Model deleted");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the model");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">Catalogue</p>
          <h1 className="mt-2 font-serif text-3xl tracking-tight">Models</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
            Curate what people can use. Each model carries its own context window, vision support,
            and fast/deep thinking effort.
          </p>
        </div>
        <Button disabled={providers.length === 0} onClick={openNew}>
          <Plus className="size-4" />
          Add model
        </Button>
      </div>

      {providers.length === 0 ? (
        <div className="border-border bg-card/50 rounded-2xl border border-dashed p-10 text-center">
          <p className="font-medium">Add a provider first</p>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
            Models belong to providers. Connect one, then come back to create the catalogue.
          </p>
          <Button asChild className="mt-5" variant="outline">
            <Link href="/admin/providers">Go to providers</Link>
          </Button>
        </div>
      ) : models.length === 0 ? (
        <div className="border-border bg-card/50 rounded-2xl border border-dashed p-10 text-center">
          <p className="font-medium">No models yet</p>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
            Add the provider model IDs your people should be able to chat with.
          </p>
          <Button className="mt-5" onClick={openNew}>
            <Plus className="size-4" />
            Add your first model
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {models.map((model) => (
            <div
              className="border-border bg-card flex flex-col gap-4 rounded-2xl border p-4 lg:flex-row lg:items-center lg:justify-between"
              key={model.id}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{model.displayName}</h2>
                  {model.isDefault ? (
                    <Badge>
                      <Star className="size-3" />
                      Default
                    </Badge>
                  ) : null}
                  <Badge variant="secondary">{model.providerName}</Badge>
                  <Badge variant={model.enabled ? "success" : "warning"}>
                    {model.enabled ? "Enabled" : "Disabled"}
                  </Badge>
                  {model.supportsVision ? <Badge variant="outline">Vision</Badge> : null}
                  {model.supportsDeepThinking ? <Badge variant="outline">Deep</Badge> : null}
                </div>
                <p className="text-muted-foreground mt-1 truncate text-xs">
                  {model.providerModelId} · {model.contextWindow.toLocaleString()} context ·{" "}
                  {model.maxOutputTokens.toLocaleString()} max output · fast{" "}
                  {effortLabels[model.fastThinkingEffort].toLowerCase()} · deep{" "}
                  {effortLabels[model.deepThinkingEffort].toLowerCase()}
                </p>
              </div>

              <div className="flex shrink-0 gap-1.5">
                <Button
                  aria-label={`Edit ${model.displayName}`}
                  onClick={() => {
                    beginSession(model);
                  }}
                  size="icon"
                  variant="ghost"
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  aria-label={`Delete ${model.displayName}`}
                  className="text-red-500 hover:text-red-600"
                  onClick={() => removeModel(model)}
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
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit model" : "Add model"}</DialogTitle>
            <DialogDescription>
              Use the provider&apos;s exact model ID. Thinking effort is passed to the provider
              where supported.
            </DialogDescription>
          </DialogHeader>
          <ModelForm
            key={editing?.id ?? "new"}
            model={editing}
            onCancel={closeDialog}
            onSaved={() => handleSaved(session)}
            providers={providers}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
