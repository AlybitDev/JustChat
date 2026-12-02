import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { invites } from "@/lib/db/schema";
import { buildInviteUrl, generateInviteToken, inviteStatus } from "@/lib/invites";
import { getSettings } from "@/lib/settings";
import { inviteCreateSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    const db = getDb();
    const rows = await db
      .select()
      .from(invites)
      .where(eq(invites.createdBy, user.id))
      .orderBy(desc(invites.createdAt))
      .limit(50);

    return NextResponse.json({
      invites: rows.map((invite) => ({
        id: invite.id,
        createdAt: invite.createdAt.toISOString(),
        expiresAt: invite.expiresAt.toISOString(),
        usedAt: invite.usedAt?.toISOString() ?? null,
        status: inviteStatus(invite),
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const settings = await getSettings();
    if (!settings.invitesEnabled) {
      throw new ApiError(403, "Invite links are disabled in justchat.toml");
    }

    const input = await parseJsonBody(request, inviteCreateSchema);
    const { token, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);

    const db = getDb();
    const [invite] = await db
      .insert(invites)
      .values({
        tokenHash,
        createdBy: user.id,
        expiresAt,
      })
      .returning();

    if (!invite) throw new ApiError(500, "Could not create the invite");

    return NextResponse.json({
      invite: {
        id: invite.id,
        createdAt: invite.createdAt.toISOString(),
        expiresAt: invite.expiresAt.toISOString(),
        usedAt: null,
        status: "active",
        url: buildInviteUrl(token, new URL(request.url).origin),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
