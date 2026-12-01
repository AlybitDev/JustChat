import "server-only";

import type { LanguageModel } from "ai";

import { ApiError } from "@/lib/api";
import { getModelWithProvider } from "@/lib/ai/models";
import { decryptSecret } from "@/lib/crypto";
import type { Model, Provider } from "@/lib/db/schema";
import { getLanguageModel } from "@/lib/providers/registry";
import { assertProviderTransportSecurity, assertSafeProviderUrl } from "@/lib/ssrf";

export type ResolvedModel = {
  model: Model;
  provider: Provider;
  languageModel: LanguageModel;
  apiKey: string;
};

export async function resolveModel(modelId: string): Promise<ResolvedModel> {
  const row = await getModelWithProvider(modelId);

  if (row.provider.baseUrl) {
    await assertSafeProviderUrl(row.provider.baseUrl);
  }

  let apiKey = "";
  try {
    apiKey = decryptSecret(row.provider.apiKeyEncrypted);
  } catch {
    throw new ApiError(500, "The provider API key could not be decrypted");
  }

  if (!apiKey && row.provider.type !== "openai-compatible") {
    throw new ApiError(400, "The provider API key is not configured");
  }

  assertProviderTransportSecurity(row.provider.baseUrl, Boolean(apiKey));

  return {
    model: row.model,
    provider: row.provider,
    languageModel: getLanguageModel(row.provider, apiKey, row.model.providerModelId),
    apiKey,
  };
}
