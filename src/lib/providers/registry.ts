import "server-only";

import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

import { ApiError } from "@/lib/api";
import type { Provider } from "@/lib/db/schema";
import { assertProviderTransportSecurity, assertSafeProviderUrl } from "@/lib/ssrf";
import { safeProviderFetch } from "@/lib/providers/safe-fetch";

const DEFAULT_BASE_URLS = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com",
  google: "https://generativelanguage.googleapis.com",
  openrouter: "https://openrouter.ai/api/v1",
} as const;

export function getLanguageModel(
  provider: Provider,
  apiKey: string,
  providerModelId: string,
): LanguageModel {
  const baseURL = provider.baseUrl || undefined;

  switch (provider.type) {
    case "openai":
      return createOpenAI({ apiKey, baseURL, fetch: safeProviderFetch })(providerModelId);
    case "anthropic":
      return createAnthropic({ apiKey, baseURL, fetch: safeProviderFetch })(providerModelId);
    case "google":
      return createGoogle({ apiKey, baseURL, fetch: safeProviderFetch })(providerModelId);
    case "openrouter":
      return createOpenAICompatible({
        name: "openrouter",
        apiKey,
        baseURL: baseURL || DEFAULT_BASE_URLS.openrouter,
        fetch: safeProviderFetch,
        headers: {
          "HTTP-Referer": process.env.AUTH_URL || "http://localhost:3000",
          "X-Title": "JustChat",
        },
      })(providerModelId);
    case "openai-compatible":
      if (!baseURL) {
        throw new ApiError(400, "This provider needs a base URL");
      }
      return createOpenAICompatible({
        name: "openaiCompatible",
        apiKey: apiKey || "not-required",
        baseURL,
        fetch: safeProviderFetch,
      })(providerModelId);
    default:
      throw new ApiError(400, "Unsupported provider type");
  }
}

function modelsEndpoint(provider: Provider) {
  const base =
    provider.baseUrl || DEFAULT_BASE_URLS[provider.type as keyof typeof DEFAULT_BASE_URLS];
  if (!base) return null;
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/models`;
  return url;
}

export type ProviderTestResult = {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  message: string;
};

export async function testProviderConnection(
  provider: Provider,
  apiKey: string,
): Promise<ProviderTestResult> {
  assertProviderTransportSecurity(provider.baseUrl, Boolean(apiKey));

  const startedAt = Date.now();
  const baseUrl =
    provider.baseUrl || DEFAULT_BASE_URLS[provider.type as keyof typeof DEFAULT_BASE_URLS] || null;

  if (!baseUrl) {
    throw new ApiError(400, "This provider needs a base URL");
  }

  if (provider.baseUrl) {
    await assertSafeProviderUrl(provider.baseUrl);
  }

  let url: URL;
  let headers: HeadersInit = {};

  switch (provider.type) {
    case "openai":
    case "openrouter":
    case "openai-compatible": {
      const endpoint = modelsEndpoint(provider);
      if (!endpoint) throw new ApiError(400, "This provider needs a base URL");
      url = endpoint;
      headers = { Authorization: `Bearer ${apiKey}` };
      break;
    }
    case "anthropic": {
      url = new URL("/v1/models", baseUrl);
      headers = {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      };
      break;
    }
    case "google": {
      url = new URL("/v1beta/models", baseUrl);
      url.searchParams.set("key", apiKey);
      break;
    }
    default:
      throw new ApiError(400, "Unsupported provider type");
  }

  try {
    const response = await safeProviderFetch(url, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    return {
      ok: response.ok,
      status: response.status,
      latencyMs: Date.now() - startedAt,
      message: response.ok ? "Connection successful" : `Provider returned HTTP ${response.status}`,
    };
  } catch {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - startedAt,
      message: "Could not reach the provider",
    };
  }
}
