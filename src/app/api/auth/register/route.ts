import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";

import { ApiError, handleRouteError, isUniqueViolation, parseJsonBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { invites, users } from "@/lib/db/schema";
import { hashInviteToken } from "@/lib/invites";
import { hashPassword } from "@/lib/password";
import { getSettings } from "@/lib/settings";
import { registerSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const settings = await getSettings();

    if (!settings.invitesEnabled) {
      throw new ApiError(403, "Account creation is currently invite-only and disabled");
    }

    const input = await parseJsonBody(request, registerSchema);

    const tokenHash = hashInviteToken(input.inviteToken);
    const db = getDb();

    await db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(invites)
        .where(and(eq(invites.tokenHash, tokenHash), isNull(invites.usedAt)))
        .for("update")
        .limit(1);

      if (!invite || invite.expiresAt.getTime() <= Date.now()) {
        throw new ApiError(400, "This invite link is invalid or has expired");
      }

      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

      if (existing) {
        throw new ApiError(409, "An account with this email already exists");
      }

      const passwordHash = await hashPassword(input.password);

      const [created] = await tx
        .insert(users)
        .values({
          name: input.name,
          email: input.email,
          passwordHash,
          role: "user",
        })
        .returning({ id: users.id });

      if (!created) throw new ApiError(500, "Could not create the account");

      await tx
        .update(invites)
        .set({ usedAt: new Date(), usedBy: created.id })
        .where(eq(invites.id, invite.id));
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 },
      );
    }
    return handleRouteError(error);
  }
}
