import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { decryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { providers } from "@/lib/db/schema";
import { testProviderConnection } from "@/lib/providers/registry";
import { providerTestSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, providerTestSchema);
    const db = getDb();
    const [provider] = await db.select().from(providers).where(eq(providers.id, input.id)).limit(1);

    if (!provider) throw new ApiError(404, "Provider not found");

    let apiKey = "";
    try {
      apiKey = decryptSecret(provider.apiKeyEncrypted);
    } catch {
      throw new ApiError(500, "The provider API key could not be decrypted");
    }

    const result = await testProviderConnection(provider, apiKey);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
