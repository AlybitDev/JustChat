import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { listModelsForAdmin } from "@/lib/admin/queries";
import { ApiError, handleRouteError, isUniqueViolation, parseJsonBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { models, providers } from "@/lib/db/schema";
import { createModelSchema, hasModelContextRoom } from "@/lib/validators";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ models: await listModelsForAdmin() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, createModelSchema);
    if (!hasModelContextRoom(input.contextWindow, input.maxOutputTokens)) {
      throw new ApiError(
        400,
        "Context window must leave room for input, output, and the system reserve",
      );
    }

    const db = getDb();
    const [provider] = await db
      .select({ id: providers.id })
      .from(providers)
      .where(eq(providers.id, input.providerId))
      .limit(1);
    if (!provider) throw new ApiError(400, "Choose a valid provider");

    const created = await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx.update(models).set({ isDefault: false }).where(eq(models.isDefault, true));
      }
      const [model] = await tx
        .insert(models)
        .values({
          providerId: input.providerId,
          providerModelId: input.providerModelId,
          displayName: input.displayName,
          contextWindow: input.contextWindow,
          maxOutputTokens: input.maxOutputTokens,
          supportsVision: input.supportsVision,
          supportsDeepThinking: input.supportsDeepThinking,
          fastThinkingEffort: input.fastThinkingEffort,
          deepThinkingEffort: input.deepThinkingEffort,
          enabled: input.enabled,
          isDefault: input.isDefault,
          sortOrder: input.sortOrder,
        })
        .returning({ id: models.id });
      return model;
    });

    return NextResponse.json({ ok: true, id: created?.id });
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
