# Configuration

JustChat reads providers, models, and app settings from `justchat.toml`. The file is synced into PostgreSQL at startup and is the only source of truth for AI access.

Start from [`justchat.example.toml`](../justchat.example.toml):

```bash
cp justchat.example.toml justchat.toml
```

The default path is `./justchat.toml` in the app's working directory. Set `JUSTCHAT_CONFIG` to use another path. Restart the app after editing the file; there is no hot reload.

## Secrets

Provider keys belong in the environment, not in the TOML file. Each provider names the variable to read:

```toml
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "OPENAI_API_KEY"
```

Then set `OPENAI_API_KEY` in `.env` or your process manager. The key is encrypted at rest with `ENCRYPTION_KEY`, using the same AES-256-GCM path as before.

- An enabled hosted provider (`openai`, `anthropic`, `google`, `openrouter`) fails the configuration sync if its variable is missing or empty.
- `openai-compatible` providers may omit `api_key_env`; the AI SDK receives a placeholder key.
- Never commit `justchat.toml` or `.env`. Both are ignored by Git.

## App settings

```toml
[app]
invites_enabled = false
max_context_tokens = 32000
max_images_per_message = 5
material_tools_enabled = true
generation_enabled = true
max_cards_per_set = 20
max_generations_per_user_per_day = 20
max_generations_per_day = 200
```

| Key                                | Default | Meaning                                                       |
| ---------------------------------- | ------- | ------------------------------------------------------------- |
| `invites_enabled`                  | `false` | Allow signed-in members to create single-use invite links.    |
| `max_context_tokens`               | `32000` | Context budget per chat before model-window limits apply.     |
| `max_images_per_message`           | `5`     | Maximum images attached to one message. Use `0` to disable.   |
| `material_tools_enabled`           | `false` | Opt in to course-chat material retrieval via tools.           |
| `generation_enabled`               | `false` | Opt in to flashcard and quiz generation from course material. |
| `max_cards_per_set`                | `20`    | Maximum cards or questions generated in one set (1–50).       |
| `max_generations_per_user_per_day` | `20`    | Study generations allowed per user per UTC day.               |
| `max_generations_per_day`          | `200`   | Study generations allowed deployment-wide per UTC day.        |

When generation is enabled, the configured default model receives one material's extracted pages and returns validated flashcards or quiz questions. Failed model calls still count against the daily caps so a broken provider cannot loop for free. The per-user cap cannot exceed the deployment cap. Generation stops with a safe message when either cap is reached; both reset at 00:00 UTC. A crash after a reservation leaves a `pending` event that still counts; there is no cleanup worker yet.

When material tools are enabled, a course chat can send material filenames, excerpts, and page text to the configured model provider. Leave `material_tools_enabled = false` to prevent new lookups. Assistant messages that already quote material remain in chat history and are still sent as context, so disabling retrieval does not scrub earlier answers.

Deterministic math tools do not read material, so they require only `supports_tools = true` and enough context headroom for the math-tool reserve. Plot specifications are validated on the server, stored on the assistant message, and re-rendered in the browser from the expressions and range. Numeric checks, unit conversions, significant-figure helpers, and step explanations are evaluated by the app and stored on the assistant message. The math tools do not add an app-level setting and do not send uploaded files to the provider.

## Providers

```toml
[[providers]]
name = "OpenAI"
type = "openai"
base_url = "https://api.openai.com/v1" # optional
api_key_env = "OPENAI_API_KEY"
enabled = true
```

- `name` is the stable key used by models. Renaming it creates a new provider and leaves the old one disabled.
- `type` is one of `openai`, `anthropic`, `google`, `openrouter`, or `openai-compatible`.
- `openai-compatible` requires `base_url`.
- Setting `enabled = false` disables the provider and requires its models to be disabled too.
- Private and loopback base URLs require `ALLOW_PRIVATE_PROVIDER_URLS=true`.

## Models

```toml
[[models]]
provider = "OpenAI"
provider_model_id = "gpt-5.1"
display_name = "GPT-5.1"
context_window = 400000
max_output_tokens = 128000
supports_vision = true
supports_deep_thinking = true
supports_tools = true
fast_thinking_effort = "low"
deep_thinking_effort = "high"
default = true
```

| Key                      | Default  | Meaning                                                                      |
| ------------------------ | -------- | ---------------------------------------------------------------------------- |
| `provider`               | required | `name` of a provider in this file.                                           |
| `provider_model_id`      | required | Native model ID used for API calls.                                          |
| `display_name`           | required | Name shown in the app and stored on messages.                                |
| `context_window`         | `128000` | Provider context window.                                                     |
| `max_output_tokens`      | `8192`   | Output budget per response.                                                  |
| `supports_vision`        | `false`  | Allow image attachments.                                                     |
| `supports_deep_thinking` | `false`  | Show the fast/deep toggle and pass reasoning options.                        |
| `supports_tools`         | `false`  | Enable tool calling, including course material and deterministic math tools. |
| `fast_thinking_effort`   | `"low"`  | `minimal`, `low`, `medium`, `high`, or `max`.                                |
| `deep_thinking_effort`   | `"high"` | `minimal`, `low`, `medium`, `high`, or `max`.                                |
| `enabled`                | `true`   | Include the model in the available catalogue.                                |
| `default`                | `false`  | Exactly one enabled model must set this to `true`.                           |
| `sort_order`             | `0`      | Lower numbers appear first.                                                  |

`context_window` must leave at least 1280 tokens beyond `max_output_tokens`.

Enable `supports_tools` only for models that accept tool definitions. The route does not retry with a different model or a tool-free fallback when a provider rejects tools. A tool-capable model receives the deterministic math tools without any app-level opt-in. Course material tools additionally require `material_tools_enabled = true`.

## What happens on sync

1. The file is parsed with strict validation. Unknown keys and invalid references fail the sync.
2. Providers and models are upserted by their stable keys.
3. Rows missing from the file are disabled. They are not deleted, so old conversations keep their model references and snapshots.
4. The single default model is marked as default.
5. `[app]` values replace the stored settings.

A successful sync is cached for the process lifetime. If the sync fails, the error is logged with the file path and field, AI features return a safe configuration error, and the next request retries. Editing the file after a successful sync requires a restart.

## Upgrading from the admin panel

The admin panel and `/api/admin` routes no longer exist. Before upgrading an existing deployment:

1. Create `justchat.toml` with the same provider `name` values and model `provider_model_id` values that are in the database. Keeping these stable preserves conversation model references.
2. Put each provider key in the environment variable named by `api_key_env`.
3. Run migrations. Migration `0004` drops the unused `users.role`, `users.default_model_id`, and `user_role` objects.
4. Restart the app.

If you omit an existing provider or model, it is disabled rather than deleted. Chats that used it remain readable, but sending a new message returns the existing "model is no longer available" error.

## Rolling back

Builds before the material tools change do not understand `app.material_tools_enabled` or `models.supports_tools`. Builds before flashcard generation do not understand `app.generation_enabled`, `app.max_cards_per_set`, `app.max_generations_per_user_per_day`, or `app.max_generations_per_day`. Builds before the physics pack do not understand `app.physics_pack_enabled`, and they reject it even when it is `false`. Remove those keys from `justchat.toml` before starting an older build, because the older strict parser rejects unknown keys; a rejected key fails per request rather than at startup.

Builds before quiz generation list quiz sets as flashcard sets. The older list shows the quiz's question count as “cards” and does not label the set's kind, so identify quiz sets before deleting anything. After running migration `0008`, query the database directly:

```sql
select id, title, card_count from study_sets where kind = 'quiz';
```

Do not delete a quiz set from an older build: deletion cascades to its questions and attempts. Roll forward instead, or back up the database before rolling back.

## Docker Compose

`docker-compose.yml` mounts `./justchat.toml` read-only at `/app/justchat.toml` and passes `.env` into the container. The container refuses to start if the configuration file is missing.
