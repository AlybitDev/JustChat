import "server-only";

import { createHash, randomBytes } from "node:crypto";

export function generateInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function inviteStatus(invite: {
  usedAt: Date | null;
  expiresAt: Date;
}): "active" | "expired" | "used" {
  if (invite.usedAt) return "used";
  if (invite.expiresAt.getTime() <= Date.now()) return "expired";
  return "active";
}

export function buildInviteUrl(token: string, origin: string) {
  const base = process.env.AUTH_URL || origin;
  return new URL(`/sign-up?invite=${encodeURIComponent(token)}`, base).toString();
}
