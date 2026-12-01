import { beforeEach, describe, expect, it } from "vitest";

import { decryptSecret, encryptSecret, maskSecret } from "./crypto";

const KEY = Buffer.alloc(32, 7).toString("base64");

describe("provider secret encryption", () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = KEY;
  });

  it("round-trips a secret", () => {
    const encrypted = encryptSecret("provider-test-secret-1234");
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain("provider-test-secret");
    expect(decryptSecret(encrypted)).toBe("provider-test-secret-1234");
  });

  it("round-trips an empty key for keyless local providers", () => {
    const encrypted = encryptSecret("");
    expect(decryptSecret(encrypted)).toBe("");
  });

  it("uses a fresh IV for every encryption", () => {
    expect(encryptSecret("same")).not.toBe(encryptSecret("same"));
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptSecret("provider-test-secret");
    const parts = encrypted.split(":");
    const ciphertext = Buffer.from(parts[3]!, "base64");
    ciphertext[0] = ciphertext[0]! ^ 1;
    parts[3] = ciphertext.toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });

  it("rejects a different key", () => {
    const encrypted = encryptSecret("provider-test-secret");
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    expect(() => decryptSecret(encrypted)).toThrow();
  });

  it("masks keys without exposing them", () => {
    expect(maskSecret("provider-key-12345678")).toBe("••••5678");
    expect(maskSecret("abc")).toBe("••••");
    expect(maskSecret("")).toBe("No key");
  });
});
