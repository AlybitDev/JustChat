import { parse } from "smol-toml";
import { z } from "zod";

import { hasModelContextRoom, providerTypeSchema, thinkingEffortSchema } from "@/lib/validators";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const RESERVED_ENV_NAMES = new Set([
  "AUTH_SECRET",
  "AUTH_URL",
  "DATABASE_URL",
  "ENCRYPTION_KEY",
  "JUSTCHAT_CONFIG",
  "POSTGRES_PASSWORD",
]);

const appConfigSchema = z
  .object({
    invites_enabled: z.boolean().default(false),
    max_context_tokens: z.number().int().min(1024).max(1_000_000).default(32_000),
    max_images_per_message: z.number().int().min(0).max(20).default(5),
    material_tools_enabled: z.boolean().default(false),
    generation_enabled: z.boolean().default(false),
    physics_pack_enabled: z.boolean().default(false),
    max_cards_per_set: z.number().int().min(1).max(50).default(20),
    max_generations_per_user_per_day: z.number().int().min(1).max(10_000).default(20),
    max_generations_per_day: z.number().int().min(1).max(1_000_000).default(200),
  })
  .strict()
  .superRefine((app, context) => {
    if (app.max_generations_per_user_per_day > app.max_generations_per_day) {
      context.addIssue({
        code: "custom",
        path: ["max_generations_per_user_per_day"],
        message: "The per-user daily cap cannot exceed the deployment daily cap",
      });
    }
  });

const providerConfigSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a provider name").max(80),
    type: providerTypeSchema,
    base_url: z.string().trim().max(500).optional(),
    api_key_env: z
      .string()
      .trim()
      .regex(ENV_NAME_PATTERN, "Use an environment variable name, such as OPENAI_API_KEY")
      .optional(),
    enabled: z.boolean().default(true),
  })
  .strict();

const modelConfigSchema = z
  .object({
    provider: z.string().trim().min(1, "Enter the provider name").max(80),
    provider_model_id: z.string().trim().min(1, "Enter the provider model ID").max(200),
    display_name: z.string().trim().min(1, "Enter a display name").max(120),
    context_window: z.number().int().min(2048).max(2_000_000).default(128_000),
    max_output_tokens: z.number().int().min(128).max(200_000).default(8_192),
    supports_vision: z.boolean().default(false),
    supports_deep_thinking: z.boolean().default(false),
    supports_tools: z.boolean().default(false),
    fast_thinking_effort: thinkingEffortSchema.default("low"),
    deep_thinking_effort: thinkingEffortSchema.default("high"),
    enabled: z.boolean().default(true),
    default: z.boolean().default(false),
    sort_order: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

const configSchema = z
  .object({
    app: appConfigSchema.default({
      invites_enabled: false,
      max_context_tokens: 32_000,
      max_images_per_message: 5,
      material_tools_enabled: false,
      generation_enabled: false,
      physics_pack_enabled: false,
      max_cards_per_set: 20,
      max_generations_per_user_per_day: 20,
      max_generations_per_day: 200,
    }),
    providers: z.array(providerConfigSchema).min(1, "Add at least one provider"),
    models: z.array(modelConfigSchema).min(1, "Add at least one model"),
  })
  .strict()
  .superRefine((config, context) => {
    const providerNames = new Set<string>();
    for (const [index, provider] of config.providers.entries()) {
      if (providerNames.has(provider.name)) {
        context.addIssue({
          code: "custom",
          path: ["providers", index, "name"],
          message: `Duplicate provider name "${provider.name}"`,
        });
      }
      providerNames.add(provider.name);

      if (provider.base_url) {
        try {
          const url = new URL(provider.base_url);
          if (url.protocol !== "http:" && url.protocol !== "https:") {
            throw new Error("Unsupported protocol");
          }
          if (url.username || url.password) {
            context.addIssue({
              code: "custom",
              path: ["providers", index, "base_url"],
              message: "Do not embed credentials in base_url; use api_key_env",
            });
          }
        } catch {
          context.addIssue({
            code: "custom",
            path: ["providers", index, "base_url"],
            message: "Use an http or https URL",
          });
        }
      }

      if (provider.enabled && provider.type === "openai-compatible" && !provider.base_url) {
        context.addIssue({
          code: "custom",
          path: ["providers", index, "base_url"],
          message: `Provider "${provider.name}" needs a base_url`,
        });
      }

      if (provider.enabled && provider.type !== "openai-compatible" && !provider.api_key_env) {
        context.addIssue({
          code: "custom",
          path: ["providers", index, "api_key_env"],
          message: `Provider "${provider.name}" needs an api_key_env`,
        });
      }

      if (provider.api_key_env && RESERVED_ENV_NAMES.has(provider.api_key_env)) {
        context.addIssue({
          code: "custom",
          path: ["providers", index, "api_key_env"],
          message: `Do not use the reserved variable ${provider.api_key_env} for a provider key`,
        });
      }
    }

    const providerByName = new Map(config.providers.map((provider) => [provider.name, provider]));
    const modelKeys = new Set<string>();
    let enabledDefaults = 0;

    for (const [index, model] of config.models.entries()) {
      const provider = providerByName.get(model.provider);
      if (!provider) {
        context.addIssue({
          code: "custom",
          path: ["models", index, "provider"],
          message: `Unknown provider "${model.provider}"`,
        });
      } else if (model.enabled && !provider.enabled) {
        context.addIssue({
          code: "custom",
          path: ["models", index, "provider"],
          message: `Model "${model.display_name}" is enabled but provider "${provider.name}" is disabled`,
        });
      }

      const modelKey = `${model.provider}\u0000${model.provider_model_id}`;
      if (modelKeys.has(modelKey)) {
        context.addIssue({
          code: "custom",
          path: ["models", index, "provider_model_id"],
          message: `Duplicate model "${model.provider_model_id}" for provider "${model.provider}"`,
        });
      }
      modelKeys.add(modelKey);

      if (!hasModelContextRoom(model.context_window, model.max_output_tokens)) {
        context.addIssue({
          code: "custom",
          path: ["models", index, "max_output_tokens"],
          message: "Leave at least 1280 tokens of context room beyond max_output_tokens",
        });
      }

      if (model.default) {
        if (!model.enabled) {
          context.addIssue({
            code: "custom",
            path: ["models", index, "default"],
            message: "The default model must be enabled",
          });
        }
        enabledDefaults += 1;
      }
    }

    if (enabledDefaults !== 1) {
      context.addIssue({
        code: "custom",
        path: ["models"],
        message:
          enabledDefaults === 0
            ? "Mark exactly one enabled model with default = true"
            : "Only one model can be the default",
      });
    }
  });

export type AppConfig = z.infer<typeof appConfigSchema>;
export type ProviderConfig = z.infer<typeof providerConfigSchema>;
export type ModelConfig = z.infer<typeof modelConfigSchema>;
export type JustChatConfig = z.infer<typeof configSchema>;

export function parseConfig(raw: string, source = "justchat.toml"): JustChatConfig {
  let document: unknown;
  try {
    document = parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid TOML";
    throw new ConfigError(`Could not parse ${source}: ${message}`);
  }

  const result = configSchema.safeParse(document);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length > 0 ? issue.path.join(".") : "config";
    throw new ConfigError(`${source}: ${path}: ${issue.message}`);
  }

  return result.data;
}

export function readProviderApiKey(
  provider: ProviderConfig,
  env: Record<string, string | undefined> = process.env,
): string {
  if (!provider.api_key_env) {
    if (provider.type === "openai-compatible") return "";
    throw new ConfigError(`Provider "${provider.name}" needs an api_key_env`);
  }

  const value = env[provider.api_key_env]?.trim() ?? "";
  if (!value && provider.enabled && provider.type !== "openai-compatible") {
    throw new ConfigError(
      `Provider "${provider.name}" is enabled but ${provider.api_key_env} is empty`,
    );
  }
  return value;
}
