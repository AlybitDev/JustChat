import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { folders, type Folder } from "@/lib/db/schema";
import type { FolderScope, FolderSummary } from "@/types/study";

export function toFolderSummary(folder: Folder): FolderSummary {
  return {
    id: folder.id,
    name: folder.name,
    scope: folder.scope,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
  };
}

export async function listFolders(userId: string, scope?: FolderScope): Promise<FolderSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(folders)
    .where(
      scope
        ? and(eq(folders.userId, userId), eq(folders.scope, scope))
        : eq(folders.userId, userId),
    )
    .orderBy(desc(folders.updatedAt))
    .limit(100);

  return rows.map(toFolderSummary);
}

export async function getFolder(userId: string, folderId: string): Promise<Folder | null> {
  const db = getDb();
  const [folder] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);

  return folder ?? null;
}

export async function createFolder(input: {
  userId: string;
  name: string;
  scope: FolderScope;
}): Promise<Folder> {
  const db = getDb();
  const [folder] = await db
    .insert(folders)
    .values({
      userId: input.userId,
      name: input.name,
      scope: input.scope,
    })
    .returning();

  if (!folder) throw new Error("Could not create folder");
  return folder;
}

export async function updateFolder(
  userId: string,
  folderId: string,
  input: { name?: string },
): Promise<Folder | null> {
  const db = getDb();
  const values: { updatedAt: Date; name?: string } = { updatedAt: new Date() };
  if (input.name !== undefined) values.name = input.name;

  const [folder] = await db
    .update(folders)
    .set(values)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .returning();

  return folder ?? null;
}

export async function deleteFolder(userId: string, folderId: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .returning({ id: folders.id });

  return deleted.length > 0;
}
