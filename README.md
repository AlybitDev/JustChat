# JustChat

**An open-source, self-hosted ChatGPT alternative where the admin controls the AI.**

JustChat gives you a clean, streaming chat experience without handing your API keys or conversation data to a SaaS vendor. The deployment admin connects providers (OpenAI, Anthropic, Google, OpenRouter, Ollama, or any OpenAI-compatible endpoint), curates the model list, and decides which model users get. Users just sign in and chat.

> **Status: pre-alpha / kickoff.** This repository currently contains project docs and workflow setup. The application scaffold is the next milestone; nothing is runnable yet.

## Why JustChat?

- **Admin-managed providers.** Add API providers and keys in the admin panel. Users never see or manage them.
- **Curated models.** Enable only the models you want, set a global default, and override it per user.
- **Self-hosted by default.** Your database, your conversations, your keys.
- **No lock-in.** Works with hosted APIs and local models through OpenAI-compatible endpoints.
- **Open source.** MIT licensed.

## Planned MVP

| Area | What ships |
| --- | --- |
| Auth | Email/password sign-in, `admin` and `user` roles, first-admin CLI bootstrap |
| Admin | Provider CRUD with connection test, model catalogue, default model, per-user default |
| Chat | Streaming responses, conversation history, markdown + code blocks, stop/regenerate, model picker |
| Security | Encrypted provider keys, server-side authorization, SSRF guard, sanitized markdown |
| Ops | PostgreSQL, Docker Compose, migrations, seed/dev scripts |
| UX | Responsive layout, light/dark theme, loading/empty/error states |

Non-goals for v1: teams/SSO, billing, RAG, image generation, agents/tools, mobile apps, public chat sharing.

## Stack

- **App:** Next.js (App Router), React, TypeScript
- **UI:** Tailwind CSS, shadcn/ui
- **Data:** PostgreSQL, Drizzle ORM
- **Auth:** Auth.js
- **AI:** Vercel AI SDK with OpenAI, Anthropic, Google, OpenRouter, and OpenAI-compatible providers
- **Tooling:** pnpm, ESLint, Prettier, Vitest, Playwright

The decisions and conventions are documented in [AGENTS.md](./AGENTS.md) and [docs/adr/0001-initial-stack.md](./docs/adr/0001-initial-stack.md).

## Getting started

The app scaffold is not in place yet. Once it lands, local development will be:

```bash
corepack enable
pnpm install
cp .env.example .env.local
docker compose up -d db
pnpm db:migrate
pnpm admin:create
pnpm dev
```

See [AGENTS.md](./AGENTS.md#4-local-development) for the target environment variables and scripts.

## Contributing

Read [AGENTS.md](./AGENTS.md) before opening a PR. It covers the architecture, coding standards, branch/commit conventions, the PR checklist, and how to work with CodeRabbit.

- Open an issue before large changes.
- Keep PRs focused and small.
- Never commit secrets, `.env` files, or real API keys.
- Report vulnerabilities privately via [SECURITY.md](./SECURITY.md), not in a public issue.

## Roadmap

- [x] Repository, docs, and review workflow
- [ ] App scaffold, CI, Docker Compose
- [ ] Auth, admin providers/models, per-user defaults
- [ ] Streaming chat and conversation history
- [ ] Hardening, self-hosting guide, container image
- [ ] Post-MVP: OAuth, attachments, sharing, teams, usage quotas

## License

[MIT](./LICENSE)
