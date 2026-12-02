# 0004. Configure providers, models, and app settings with TOML

- **Status:** Accepted
- **Date:** 2026-12-02
- **Supersedes:** the admin provider/model/settings control plane

## Context

JustChat is self-hosted first. The first release managed providers, API keys, the model catalogue, invites, and deployment limits through an `/admin` panel. That required a first-admin bootstrap, gave deployments two sources of truth (database and environment), and made reproducible installs harder than editing a file.

The project also has no team or billing features yet. A full admin control plane is more surface area than a single-operator deployment needs. Provider secrets should still stay out of source control and out of the readable config file.

## Decision

1. **`justchat.toml` is the only source of truth** for providers, models, and app settings.
   - The path is `JUSTCHAT_CONFIG` when set, otherwise `./justchat.toml`.
   - Missing, unreadable, or invalid configuration is a deployment error. The app returns a safe error instead of silently starting with no models.
2. **Secrets stay in the environment.** A provider entry names an environment variable:
   ```toml
   api_key_env = "OPENAI_API_KEY"
   ```
   The TOML file never contains the key itself. Keys are encrypted at rest with the existing `ENCRYPTION_KEY` path.
3. **The config is synced into PostgreSQL at startup.** The database keeps `providers`, `models`, and `app_settings` as a cache so existing foreign keys and chat history keep working.
   - Provider `name` and model `(provider name, provider_model_id)` are stable keys.
   - Rows removed from the config are disabled, never deleted. Existing conversations keep their model references and snapshots.
   - Exactly one enabled model must have `default = true`.
4. **The entire admin area is removed.** There is no `/admin` page or `/api/admin` route. Users have no role or per-user model override. `pnpm user:create` creates or resets the first account; invite links remain the normal signup path.
5. **Changes require a restart.** The file is read once per process. There is no file watcher or hot reload in this release.

## Alternatives considered

- **Read the TOML directly and drop the provider/model tables.** Cleaner long term, but it would replace conversation and message model foreign keys with string keys in one risky migration. The sync keeps those constraints and can be simplified later.
- **Keep the admin panel and add TOML import/export.** This keeps the dual-source problem and still needs a first-admin bootstrap.
- **Store provider keys in TOML.** Rejected: config files are copied, shared, and committed by mistake. Environment references keep secrets in the existing secret store.

## Consequences

- Deployments become reviewable files plus environment secrets, with no admin bootstrap before configuring AI access.
- A bad config blocks all AI features until fixed. Startup logs name the file and field, never a secret value.
- Renaming a provider or changing a model's `provider_model_id` creates a new row. Old conversations keep the old disabled row and remain readable, but cannot continue until a new chat starts.
- Removed models stay in the database as disabled rows. A later cleanup migration can delete them after a retention window.
- User roles and per-user model overrides are removed. Migration `0004` drops `users.role`, `users.default_model_id`, and the `user_role` enum. Existing accounts keep their credentials.
- The Docker image requires a mounted `justchat.toml`; the container checks for it before starting.

## Security

- `api_key_env` values are validated as environment variable names. Missing values for enabled hosted providers fail the sync.
- Base URLs are validated as HTTP(S) URLs in the config and still go through the existing SSRF checks before requests.
- Provider keys are encrypted at rest with AES-256-GCM and are never returned to the client or written to logs.
- Local OpenAI-compatible providers may have no key. They still require `ALLOW_PRIVATE_PROVIDER_URLS=true` for loopback or private addresses.
