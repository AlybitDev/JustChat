import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ConfigError, parseConfig, readProviderApiKey } from "./schema";

const example = readFileSync(
  fileURLToPath(new URL("../../../justchat.example.toml", import.meta.url)),
  "utf8",
);

function providerBlock(extra = "") {
  return `
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "OPENAI_API_KEY"
${extra}`;
}

function modelBlock({
  provider = "OpenAI",
  id = "gpt-5.1",
  displayName = "GPT-5.1",
  isDefault = true,
  extra = "",
} = {}) {
  return `
[[models]]
provider = "${provider}"
provider_model_id = "${id}"
display_name = "${displayName}"
default = ${isDefault}
${extra}`;
}

function config(parts: { app?: string; providers?: string; models?: string } = {}) {
  return `
${parts.app ?? ""}
${parts.providers ?? providerBlock()}
${parts.models ?? modelBlock()}
`;
}

function parse(parts: Parameters<typeof config>[0] = {}) {
  return parseConfig(config(parts), "test.toml");
}

describe("parseConfig", () => {
  it("parses the checked-in example configuration", () => {
    expect(() => parseConfig(example, "justchat.example.toml")).not.toThrow();
  });

  it("applies safe defaults to app and model settings", () => {
    const parsed = parse();

    expect(parsed.app).toEqual({
      invites_enabled: false,
      max_context_tokens: 32_000,
      max_images_per_message: 5,
      physics_pack_enabled: false,
      material_tools_enabled: false,
      generation_enabled: false,
      max_cards_per_set: 20,
      max_generations_per_user_per_day: 20,
      max_generations_per_day: 200,
    });
    expect(parsed.models[0]).toEqual({
      provider: "OpenAI",
      provider_model_id: "gpt-5.1",
      display_name: "GPT-5.1",
      context_window: 128_000,
      max_output_tokens: 8_192,
      supports_vision: false,
      supports_deep_thinking: false,
      supports_tools: false,
      fast_thinking_effort: "low",
      deep_thinking_effort: "high",
      enabled: true,
      default: true,
      sort_order: 0,
    });
  });

  it("requires explicit opt-in for material tools", () => {
    const defaults = parse();
    expect(defaults.app.material_tools_enabled).toBe(false);
    expect(defaults.models[0]?.supports_tools).toBe(false);

    const enabled = parse({
      app: "[app]\nmaterial_tools_enabled = true",
      models: modelBlock({ extra: "supports_tools = true" }),
    });
    expect(enabled.app.material_tools_enabled).toBe(true);
    expect(enabled.models[0]?.supports_tools).toBe(true);
  });

  it("requires explicit opt-in for generation and validates caps", () => {
    const defaults = parse();
    expect(defaults.app.generation_enabled).toBe(false);

    const enabled = parse({
      app: "[app]\ngeneration_enabled = true\nmax_cards_per_set = 12",
    });
    expect(enabled.app.generation_enabled).toBe(true);
    expect(enabled.app.max_cards_per_set).toBe(12);

    expect(() => parse({ app: "[app]\nmax_cards_per_set = 51" })).toThrow(ConfigError);
    expect(() =>
      parse({
        app: "[app]\nmax_generations_per_user_per_day = 30\nmax_generations_per_day = 20",
      }),
    ).toThrow(ConfigError);
  });

  it("accepts a local OpenAI-compatible provider without an API key", () => {
    const parsed = parseConfig(
      `
[app]
invites_enabled = true

[[providers]]
name = "Ollama"
type = "openai-compatible"
base_url = "http://localhost:11434/v1"

[[models]]
provider = "Ollama"
provider_model_id = "llama3.3:70b"
display_name = "Llama 3.3 70B"
default = true
`,
      "test.toml",
    );

    expect(parsed.app.invites_enabled).toBe(true);
    expect(parsed.providers[0]?.api_key_env).toBeUndefined();
  });

  it("reports invalid TOML without echoing file contents", () => {
    expect(() => parseConfig("[[providers]\nname =", "test.toml")).toThrow(
      /Could not parse test\.toml/,
    );
  });

  it("rejects unknown keys", () => {
    expect(() => parseConfig(`${config()}\nunknown = true`, "test.toml")).toThrow(
      /Unrecognized key/,
    );
    expect(() => parse({ models: modelBlock({ extra: "max_output_token = 100" }) })).toThrow(
      /Unrecognized key/,
    );
  });
});

describe("provider validation", () => {
  it("requires an API key environment variable for hosted providers", () => {
    expect(() =>
      parse({
        providers: `
[[providers]]
name = "OpenAI"
type = "openai"
`,
      }),
    ).toThrow(/needs an api_key_env/);
  });

  it("requires a base URL for an enabled OpenAI-compatible provider", () => {
    expect(() =>
      parse({
        providers: `
[[providers]]
name = "OpenAI"
type = "openai-compatible"
`,
      }),
    ).toThrow(/needs a base_url/);
  });

  it("rejects duplicate provider names", () => {
    expect(() =>
      parse({
        providers: `${providerBlock()}
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "OTHER_KEY"
`,
      }),
    ).toThrow(/Duplicate provider name/);
  });

  it("rejects invalid base URLs", () => {
    expect(() => parse({ providers: providerBlock('base_url = "ftp://example.com"') })).toThrow(
      /http or https URL/,
    );
    expect(() =>
      parse({ providers: providerBlock('base_url = "https://user:pass@example.com"') }),
    ).toThrow(/Do not embed credentials/);
  });

  it("rejects invalid environment variable names", () => {
    expect(() =>
      parse({
        providers: `
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "not a name"
`,
      }),
    ).toThrow(/environment variable name/);
  });

  it("rejects reserved deployment variables for provider keys", () => {
    expect(() =>
      parse({
        providers: `
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "ENCRYPTION_KEY"
`,
      }),
    ).toThrow(/reserved variable ENCRYPTION_KEY/);
  });
});

describe("model validation", () => {
  it("rejects unknown providers and duplicate model IDs", () => {
    expect(() => parse({ models: modelBlock({ provider: "Anthropic" }) })).toThrow(
      /Unknown provider/,
    );
    expect(() =>
      parse({
        models: `${modelBlock()}
${modelBlock({ displayName: "Duplicate" })}`,
      }),
    ).toThrow(/Duplicate model/);
  });

  it("requires exactly one enabled default model", () => {
    expect(() => parse({ models: modelBlock({ isDefault: false }) })).toThrow(
      /exactly one enabled model/,
    );
    expect(() =>
      parse({
        models: `${modelBlock()}
${modelBlock({ id: "gpt-5.1-mini", displayName: "GPT-5.1 mini" })}`,
      }),
    ).toThrow(/Only one model can be the default/);
  });

  it("rejects a disabled default and a model under a disabled provider", () => {
    expect(() => parse({ models: modelBlock({ extra: "enabled = false" }) })).toThrow(
      /default model must be enabled/,
    );
    expect(() =>
      parse({
        providers: providerBlock("enabled = false"),
      }),
    ).toThrow(/provider "OpenAI" is disabled/);
  });

  it("requires context room for the output budget", () => {
    expect(() =>
      parse({
        models: modelBlock({ extra: "context_window = 8192\nmax_output_tokens = 8192" }),
      }),
    ).toThrow(/1280 tokens of context room/);
  });
});

describe("readProviderApiKey", () => {
  const provider = {
    name: "OpenAI",
    type: "openai" as const,
    api_key_env: "OPENAI_API_KEY",
    enabled: true,
  };

  it("reads the configured environment variable", () => {
    expect(readProviderApiKey(provider, { OPENAI_API_KEY: "  sk-test  " })).toBe("sk-test");
  });

  it("fails when an enabled provider has no key", () => {
    expect(() => readProviderApiKey(provider, {})).toThrow(ConfigError);
    expect(() => readProviderApiKey(provider, { OPENAI_API_KEY: "  " })).toThrow(
      /OPENAI_API_KEY is empty/,
    );
  });

  it("allows a keyless compatible provider", () => {
    expect(
      readProviderApiKey({ name: "Ollama", type: "openai-compatible", enabled: true }, {}),
    ).toBe("");
  });
});
