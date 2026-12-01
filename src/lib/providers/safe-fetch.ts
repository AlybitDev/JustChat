import "server-only";

import { lookup as dnsLookup } from "node:dns";
import { Agent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from "undici";

import { isPrivateIp } from "@/lib/ssrf";

const allowPrivate = process.env.ALLOW_PRIVATE_PROVIDER_URLS === "true";

const agent = new Agent({
  connect: {
    lookup(hostname, _options, callback) {
      dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
        if (error) {
          callback(error, "", 4);
          return;
        }

        if (!allowPrivate && addresses.some((entry) => isPrivateIp(entry.address))) {
          callback(new Error("Private provider addresses are disabled"), "", 4);
          return;
        }

        const first = addresses[0];
        if (!first) {
          callback(new Error("Could not resolve the provider host"), "", 4);
          return;
        }

        callback(null, first.address, first.family);
      });
    },
  },
});

/**
 * Fetches through a dispatcher that validates the IP address used for the
 * actual connection, closing the DNS-rebinding gap between the save-time URL
 * check and the outbound request. Redirects are rejected.
 */
export function safeProviderFetch(input: RequestInfo | URL, init?: RequestInit) {
  const requestInit: UndiciRequestInit = {
    ...(init as UndiciRequestInit),
    dispatcher: agent,
    redirect: "error",
  };
  return undiciFetch(input as string | URL, requestInit) as unknown as Promise<Response>;
}
