import { NextResponse } from "next/server";

import { listProvidersWithCounts } from "@/lib/admin/queries";
import { ApiError, handleRouteError, isUniqueViolation, parseJsonBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { providers } from "@/lib/db/schema";
import { assertProviderTransportSecurity, assertSafeProviderUrl } from "@/lib/ssrf";
import { createProviderSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ providers: await listProvidersWithCounts() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, createProviderSchema);
    const baseUrl = input.baseUrl.trim() || null;

    if (baseUrl) await assertSafeProviderUrl(baseUrl);
    if (input.type === "openai-compatible" && !baseUrl) {
      throw new ApiError(400, "OpenAI-compatible providers require a base URL");
    }

    const apiKey = input.apiKey.trim();
    assertProviderTransportSecurity(baseUrl, Boolean(apiKey));
    const db = getDb();
    const [provider] = await db
      .insert(providers)
      .values({
        name: input.name,
        type: input.type,
        baseUrl,
        apiKeyEncrypted: encryptSecret(apiKey),
        apiKeyHint: maskSecret(apiKey),
        enabled: input.enabled,
      })
      .returning({ id: providers.id });

    return NextResponse.json({ ok: true, id: provider?.id });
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
