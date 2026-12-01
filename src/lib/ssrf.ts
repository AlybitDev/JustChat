import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { ApiError } from "@/lib/api";

function isPrivateIpv4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  if (a === undefined || b === undefined) return true;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIpv6(ip: string) {
  const normalized = ip.toLowerCase();

  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9")) return true;
  if (normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
  if (normalized.startsWith("ff")) return true;

  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length);
    return isIP(mapped) === 4 ? isPrivateIpv4(mapped) : true;
  }

  return false;
}

export function isPrivateIp(ip: string) {
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

export function assertProviderTransportSecurity(baseUrl: string | null, hasApiKey: boolean) {
  if (!hasApiKey || !baseUrl) return;
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ApiError(400, "Provider base URL must be a valid URL");
  }
  if (url.protocol !== "https:") {
    throw new ApiError(400, "Provider API keys require an HTTPS base URL");
  }
}

function shouldAllowPrivateUrls() {
  return process.env.ALLOW_PRIVATE_PROVIDER_URLS === "true";
}

export async function assertSafeProviderUrl(rawUrl: string) {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ApiError(400, "Provider base URL must be a valid URL");
  }

  const allowPrivate = shouldAllowPrivateUrls();
  if (url.protocol !== "https:" && !(allowPrivate && url.protocol === "http:")) {
    throw new ApiError(400, "Provider base URL must use HTTPS");
  }
  if (url.username || url.password) {
    throw new ApiError(400, "Provider base URL cannot contain credentials");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostname === "localhost" || hostname.endsWith(".local")) {
    if (allowPrivate) return url;
    throw new ApiError(400, "Private provider URLs are disabled");
  }

  if (isIP(hostname)) {
    if (isPrivateIp(hostname) && !allowPrivate) {
      throw new ApiError(400, "Private provider URLs are disabled");
    }
    return url;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ApiError(400, "Could not resolve the provider host");
  }

  if (addresses.length === 0) {
    throw new ApiError(400, "Could not resolve the provider host");
  }

  if (!allowPrivate && addresses.some((entry) => isPrivateIp(entry.address))) {
    throw new ApiError(400, "Private provider URLs are disabled");
  }

  return url;
}
