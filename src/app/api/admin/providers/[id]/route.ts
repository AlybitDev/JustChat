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
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { providers } from "@/lib/db/schema";
import { assertProviderTransportSecurity, assertSafeProviderUrl } from "@/lib/ssrf";
import { updateProviderSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Provider not found");
    const input = await parseJsonBody(request, updateProviderSchema);
    const db = getDb();

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(providers)
        .where(eq(providers.id, id))
        .limit(1)
        .for("update");

      if (!existing) throw new ApiError(404, "Provider not found");

      const nextType = input.type ?? existing.type;
      const nextBaseUrl =
        input.baseUrl !== undefined ? input.baseUrl.trim() || null : existing.baseUrl;

      if (nextBaseUrl) await assertSafeProviderUrl(nextBaseUrl);
      if (nextType === "openai-compatible" && !nextBaseUrl) {
        throw new ApiError(400, "OpenAI-compatible providers require a base URL");
      }

      const apiKey = input.apiKey?.trim();
      const hasExistingKey = existing.apiKeyHint !== "No key";
      const destinationChanged =
        nextBaseUrl !== existing.baseUrl ||
        (input.type !== undefined && input.type !== existing.type);

      if (destinationChanged && hasExistingKey && !apiKey) {
        throw new ApiError(
          400,
          "Re-enter the provider API key when changing the provider destination",
        );
      }

      assertProviderTransportSecurity(nextBaseUrl, Boolean(apiKey) || hasExistingKey);
      const updates: Partial<typeof providers.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (input.name !== undefined) updates.name = input.name;
      if (input.type !== undefined) updates.type = input.type;
      if (input.baseUrl !== undefined) updates.baseUrl = nextBaseUrl;
      if (input.enabled !== undefined) updates.enabled = input.enabled;
      if (apiKey) {
        updates.apiKeyEncrypted = encryptSecret(apiKey);
        updates.apiKeyHint = maskSecret(apiKey);
      }

      await tx.update(providers).set(updates).where(eq(providers.id, existing.id));
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "A provider with this name already exists" },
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
    const id = parseUuidParam(rawId, "Provider not found");
    const db = getDb();
    const [existing] = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
    if (!existing) throw new ApiError(404, "Provider not found");

    await db.delete(providers).where(eq(providers.id, existing.id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
