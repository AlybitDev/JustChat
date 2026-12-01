import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { handleRouteError, parseJsonBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { appSettings } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { settingsSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    const settings = await getSettings();
    return NextResponse.json({
      settings: {
        invitesEnabled: settings.invitesEnabled,
        maxContextTokens: settings.maxContextTokens,
        maxImagesPerMessage: settings.maxImagesPerMessage,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, settingsSchema);
    await getSettings();
    const db = getDb();
    const [settings] = await db
      .update(appSettings)
      .set({
        invitesEnabled: input.invitesEnabled,
        maxContextTokens: input.maxContextTokens,
        maxImagesPerMessage: input.maxImagesPerMessage,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, 1))
      .returning();

    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    return handleRouteError(error);
  }
}
