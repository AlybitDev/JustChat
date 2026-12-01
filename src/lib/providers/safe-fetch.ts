import "server-only";

import { lookup as dnsLookup } from "node:dns";
import { Agent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from "undici";

import { isPrivateIp } from "@/lib/ssrf";

const allowPrivate = process.env.ALLOW_PRIVATE_PROVIDER_URLS === "true";

type LookupAddress = { address: string; family: number };
type ConnectorLookupCallback = (
  error: Error | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

export function formatLookupResult(addresses: LookupAddress[], all: boolean) {
  const first = addresses[0];
  if (!first) throw new Error("Could not resolve the provider host");
  return all ? { addresses } : { address: first.address, family: first.family };
}

const agent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
        const done = callback as unknown as ConnectorLookupCallback;
        if (error) {
          done(error, "", 4);
          return;
        }

        if (!allowPrivate && addresses.some((entry) => isPrivateIp(entry.address))) {
          done(new Error("Private provider addresses are disabled"), "", 4);
          return;
        }

        const result = formatLookupResult(addresses, Boolean(options.all));
        if (result.addresses) {
          done(null, result.addresses);
        } else {
          done(null, result.address, result.family);
        }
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
