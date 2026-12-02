import { ArrowRight, Folder } from "lucide-react";
import Link from "next/link";

import type { FolderSummary } from "@/types/study";

export function FolderCard({ folder, countLabel }: { folder: FolderSummary; countLabel: string }) {
  return (
    <Link
      className="group border-border bg-card hover:border-accent/30 focus-visible:ring-ring rounded-2xl border p-4 transition outline-none focus-visible:ring-2"
      href={`/folders/${folder.id}`}
    >
      <div className="flex items-center gap-2.5">
        <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
          <Folder className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
        <ArrowRight className="text-muted-foreground size-4 shrink-0 transition group-hover:translate-x-0.5" />
      </div>
      <p className="text-muted-foreground mt-3 text-xs">{countLabel}</p>
    </Link>
  );
}
