import { describe, expect, it } from "vitest";

import { buildInviteUrl, generateInviteToken, hashInviteToken, inviteStatus } from "./invites";

describe("invite tokens", () => {
  it("generates a token and stores only its hash", () => {
    const { token, tokenHash } = generateInviteToken();
    expect(token.length).toBeGreaterThan(30);
    expect(tokenHash).toBe(hashInviteToken(token));
    expect(tokenHash).not.toBe(token);
  });

  it("detects active, used, and expired invitations", () => {
    const future = new Date(Date.now() + 60_000);
    const past = new Date(Date.now() - 60_000);

    expect(inviteStatus({ usedAt: null, expiresAt: future })).toBe("active");
    expect(inviteStatus({ usedAt: new Date(), expiresAt: future })).toBe("used");
    expect(inviteStatus({ usedAt: null, expiresAt: past })).toBe("expired");
  });

  it("builds an absolute signup URL", () => {
    process.env.AUTH_URL = "https://chat.example.com";
    expect(buildInviteUrl("abc", "http://localhost:3000")).toBe(
      "https://chat.example.com/sign-up?invite=abc",
    );
  });
});
