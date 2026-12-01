import { describe, expect, it } from "vitest";

import { assertProviderTransportSecurity, isPrivateIp } from "./ssrf";

describe("private address detection", () => {
  it("rejects loopback, private, link-local, and metadata addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "172.31.254.254",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "2606:4700::1111"]) {
      expect(isPrivateIp(ip), ip).toBe(false);
    }
  });

  it("treats invalid values as private", () => {
    expect(isPrivateIp("not-an-ip")).toBe(true);
  });

  it("requires HTTPS when a provider key is attached", () => {
    expect(() => assertProviderTransportSecurity("http://127.0.0.1:11434/v1", false)).not.toThrow();
    expect(() => assertProviderTransportSecurity("http://provider.example.com", true)).toThrow();
    expect(() =>
      assertProviderTransportSecurity("https://provider.example.com", true),
    ).not.toThrow();
  });
});
