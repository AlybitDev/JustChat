"use client";

import { Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RelativeTime } from "@/components/ui/relative-time";
import { formatDateTime } from "@/lib/utils";
import type { CreatedInvite, InviteInfo } from "@/types/chat";

export function InviteDialog({
  open,
  onOpenChange,
  onClosed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClosed?: () => void;
}) {
  const [invites, setInvites] = useState<InviteInfo[]>([]);
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    fetch("/api/invites")
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? "Could not load invites");
        }
        return (await response.json()) as { invites: InviteInfo[] };
      })
      .then((data) => {
        if (!cancelled) setInvites(data.invites);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not load invites");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setCreated(null);
      setCopied(false);
    }
  }

  async function createInvite() {
    setCreating(true);
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not create an invite");
      }
      const data = (await response.json()) as { invite: CreatedInvite };
      setCreated(data.invite);
      setInvites((current) => [data.invite, ...current]);
      toast.success("Invite link created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create an invite");
    } finally {
      setCreating(false);
    }
  }

  async function copyLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the invite link");
    }
  }

  async function revoke(id: string) {
    if (!window.confirm("Revoke this invite? The link will stop working.")) return;
    try {
      const response = await fetch(`/api/invites/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not revoke the invite");
      }
      setInvites((current) => current.filter((invite) => invite.id !== id));
      if (created?.id === id) setCreated(null);
      toast.success("Invite revoked");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not revoke the invite");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed?.();
        }}
      >
        <DialogHeader>
          <DialogTitle>Invite people</DialogTitle>
          <DialogDescription>
            Invite links are single-use and expire after seven days. Anyone with a link can create
            an account while invites are enabled.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-sm">
            {invites.filter((invite) => invite.status === "active").length} active invite
            {invites.filter((invite) => invite.status === "active").length === 1 ? "" : "s"}
          </p>
          <Button disabled={creating} onClick={createInvite} size="sm">
            {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create link
          </Button>
        </div>

        {created ? (
          <div className="border-accent/30 bg-accent-soft/60 space-y-2 rounded-xl border p-3">
            <p className="text-accent text-xs font-medium tracking-wide uppercase">New link</p>
            <div className="flex gap-2">
              <Input className="text-xs" readOnly value={created.url} />
              <Button
                aria-label="Copy invite link"
                onClick={copyLink}
                size="icon"
                variant="outline"
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              Share it directly with one person. It stops working after the first signup.
            </p>
          </div>
        ) : null}

        <div className="max-h-64 scrollbar-thin space-y-2 overflow-y-auto pr-1">
          {invites.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">No invite links yet.</p>
          ) : (
            invites.map((invite) => (
              <div
                className="border-border flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                key={invite.id}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        invite.status === "active"
                          ? "success"
                          : invite.status === "used"
                            ? "secondary"
                            : "warning"
                      }
                    >
                      {invite.status}
                    </Badge>
                    <span className="text-muted-foreground truncate text-xs">
                      Created <RelativeTime value={invite.createdAt} />
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-1 truncate text-xs">
                    {invite.status === "active"
                      ? `Expires ${formatDateTime(invite.expiresAt)}`
                      : invite.usedAt
                        ? `Used ${formatDateTime(invite.usedAt)}`
                        : `Expired ${formatDateTime(invite.expiresAt)}`}
                  </p>
                </div>
                <Button
                  aria-label="Revoke invite"
                  onClick={() => revoke(invite.id)}
                  size="icon"
                  variant="ghost"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
