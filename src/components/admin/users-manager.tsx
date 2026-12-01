"use client";

import { Loader2, Shield, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";
import { formatRelativeTime } from "@/lib/utils";
import type { AdminUserDTO, ModelDTO } from "@/types/admin";

export function UsersManager({ users, models }: { users: AdminUserDTO[]; models: ModelDTO[] }) {
  const router = useRouter();
  const [savingId, setSavingId] = useState<string | null>(null);

  async function updateUser(
    user: AdminUserDTO,
    patch: { role?: "admin" | "user"; defaultModelId?: string | null },
  ) {
    setSavingId(user.id);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not update the user");
      }
      toast.success("User updated");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the user");
      router.refresh();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-accent text-xs font-medium tracking-[0.18em] uppercase">People</p>
        <h1 className="mt-2 font-serif text-3xl tracking-tight">Users</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
          Promote admins and give someone a personal default model. The last admin cannot be
          demoted.
        </p>
      </div>

      {users.length === 0 ? (
        <div className="border-border bg-card/50 rounded-2xl border border-dashed p-10 text-center">
          <p className="font-medium">No accounts yet</p>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
            Create your first admin with the CLI, then enable invite links in settings.
          </p>
        </div>
      ) : (
        <div className="border-border bg-card overflow-hidden rounded-2xl border">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-border bg-muted/40 text-muted-foreground border-b text-xs tracking-wide uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Default model</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr className="border-border/60 border-b last:border-0" key={user.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="bg-accent-soft text-accent flex size-8 shrink-0 items-center justify-center rounded-full">
                          {user.role === "admin" ? (
                            <Shield className="size-4" />
                          ) : (
                            <UserRound className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{user.name}</p>
                          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <NativeSelect
                        aria-label={`Role for ${user.name}`}
                        className="h-8 w-32 text-xs"
                        disabled={savingId === user.id}
                        onChange={(event) =>
                          updateUser(user, {
                            role: event.target.value as "admin" | "user",
                          })
                        }
                        value={user.role}
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                      </NativeSelect>
                    </td>
                    <td className="px-4 py-3">
                      <NativeSelect
                        aria-label={`Default model for ${user.name}`}
                        className="h-8 w-52 text-xs"
                        disabled={savingId === user.id}
                        onChange={(event) =>
                          updateUser(user, {
                            defaultModelId: event.target.value || null,
                          })
                        }
                        value={user.defaultModelId ?? ""}
                      >
                        <option value="">Global default</option>
                        {models.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.displayName}
                          </option>
                        ))}
                      </NativeSelect>
                    </td>
                    <td className="text-muted-foreground px-4 py-3 text-xs">
                      {formatRelativeTime(user.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {savingId === user.id ? (
                        <Loader2 className="text-muted-foreground ml-auto size-4 animate-spin" />
                      ) : user.role === "admin" ? (
                        <Badge variant="secondary">Admin</Badge>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
