import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import {
  ApiError,
  handleRouteError,
  parseUuidParam,
  isUniqueViolation,
  parseJsonBody,
} from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { models, providers } from "@/lib/db/schema";
import { hasModelContextRoom, updateModelSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Model not found");
    const input = await parseJsonBody(request, updateModelSchema);
    const db = getDb();

    if (input.providerId !== undefined) {
      const [provider] = await db
        .select({ id: providers.id })
        .from(providers)
        .where(eq(providers.id, input.providerId))
        .limit(1);
      if (!provider) throw new ApiError(400, "Choose a valid provider");
    }

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(models)
        .where(eq(models.id, id))
        .limit(1)
        .for("update");

      if (!existing) throw new ApiError(404, "Model not found");

      const nextContextWindow = input.contextWindow ?? existing.contextWindow;
      const nextMaxOutputTokens = input.maxOutputTokens ?? existing.maxOutputTokens;
      if (!hasModelContextRoom(nextContextWindow, nextMaxOutputTokens)) {
        throw new ApiError(
          400,
          "Context window must leave room for input, output, and the system reserve",
        );
      }

      const updates: Partial<typeof models.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (input.providerId !== undefined) updates.providerId = input.providerId;
      if (input.providerModelId !== undefined) updates.providerModelId = input.providerModelId;
      if (input.displayName !== undefined) updates.displayName = input.displayName;
      if (input.contextWindow !== undefined) updates.contextWindow = input.contextWindow;
      if (input.maxOutputTokens !== undefined) updates.maxOutputTokens = input.maxOutputTokens;
      if (input.supportsVision !== undefined) updates.supportsVision = input.supportsVision;
      if (input.supportsDeepThinking !== undefined) {
        updates.supportsDeepThinking = input.supportsDeepThinking;
      }
      if (input.fastThinkingEffort !== undefined) {
        updates.fastThinkingEffort = input.fastThinkingEffort;
      }
      if (input.deepThinkingEffort !== undefined) {
        updates.deepThinkingEffort = input.deepThinkingEffort;
      }
      if (input.enabled !== undefined) updates.enabled = input.enabled;
      if (input.isDefault !== undefined) updates.isDefault = input.isDefault;
      if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;

      if (input.isDefault) {
        await tx.update(models).set({ isDefault: false }).where(eq(models.isDefault, true));
      }
      await tx.update(models).set(updates).where(eq(models.id, existing.id));
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "This provider model already exists in the catalogue" },
        { status: 409 },
      );
    }
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Model not found");
    const db = getDb();
    const [existing] = await db.select().from(models).where(eq(models.id, id)).limit(1);
    if (!existing) throw new ApiError(404, "Model not found");
    if (existing.isDefault) {
      throw new ApiError(400, "Choose another default model before deleting this one");
    }

    await db.delete(models).where(eq(models.id, existing.id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
