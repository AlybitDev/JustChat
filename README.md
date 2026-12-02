# JustChat

**An open-source, self-hosted AI study workspace in development.**

JustChat currently ships a focused chat foundation: your deployment admin connects the AI providers, curates the model catalogue, and decides what each person can use. Users sign in, chat with the model the admin assigned, and keep their history. API keys never leave the server.

The next milestone is a study workspace that turns a learner's own notes and PDFs into grounded explanations, flashcards, quizzes, and review sessions. The chat foundation is usable today; the study layer is planned, not shipped.

> **Status:** Chat foundation implemented. Study workspace in development. Hardening, rate limits, audit logs, and end-to-end tests are still in progress.

## Why JustChat?

- **Admin-managed providers.** Add OpenAI, Anthropic, Google, OpenRouter, Ollama, or any OpenAI-compatible endpoint.
- **Curated models.** Enable only the models you want, set a global default, and override it per user.
- **Admin-defined thinking.** Set deep-thinking availability and fast/deep reasoning effort per model.
- **Invite-only by default.** Public signup is off. When the admin enables invites, members can create single-use links.
- **Context and image limits.** Cap the context used by every chat and set the maximum images per message.
- **Self-hosted.** PostgreSQL, local image storage, Docker Compose, and no required cloud services.
- **Open source.** AGPL-3.0 licensed, no telemetry by default.

## Direction

JustChat is growing into a study workspace. The plan is to keep the current chat foundation and add:

- **Courses and material.** Group chats, notes, and PDFs by course.
- **Grounded tutoring.** Answers cite the learner's own material instead of generic web knowledge.
- **Active recall.** Generate validated flashcards and quizzes, then review them on a schedule.
- **Math-first tools.** KaTeX rendering plus deterministic function graphs, with verified results separated from model reasoning.

These features are planned, not shipped. The phase breakdown and acceptance criteria are in [docs/study-roadmap.md](docs/study-roadmap.md); the architecture decision is [ADR 0002](docs/adr/0002-study-workspace.md).

## Design

JustChat mixes two interfaces:

- **Claude palette.** Warm charcoal surfaces, cream text, and a calm blue accent (`#2563EB` in light, `#7C9EFF` in dark), with a cream light theme.
- **ChatGPT structure.** A collapsible left sidebar, a focused message canvas, a centered composer, and a sparse, distraction-free empty state.
- **Claude details.** A serif display face for greeting moments, rounded “thinking” controls, soft surfaces, and calm spacing.

The result should feel like a quiet place to study, not an admin dashboard.

## Screenshots

Chat, markdown, and code in the dark theme:

![Chat workspace showing a TypeScript answer with a code block](docs/screenshots/chat.png)

| New chat                                               | Admin model catalogue                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| ![New chat empty state](docs/screenshots/new-chat.png) | ![Admin model catalogue with curated models](docs/screenshots/admin-models.png) |

The screenshots use demo data. No real provider keys or conversations are shown.

## Features

| Area      | What it does                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| Providers | Admin CRUD, encrypted API keys, per-provider connection test, enable/disable                                |
| Models    | Curated catalogue, context window, vision support, deep-thinking support, fast/deep effort, default model   |
| Users     | Admin and user roles, per-user default model, last-admin protection                                         |
| Access    | Credentials auth, first-admin CLI, invite-only signup, user-created single-use invite links                 |
| Chat      | Streaming responses, conversation history, markdown and code blocks, stop, regenerate, admin-assigned model |
| Images    | Image attachments with an admin-set cap (5 by default) and vision checks                                    |
| Context   | Admin-set token budget per chat, estimated context meter, automatic trimming                                |
| Thinking  | Per-model deep-thinking toggle and fast/deep reasoning effort levels                                        |
| Ops       | Docker Compose, PostgreSQL, Drizzle migrations, production Next.js image, health check                      |

### Admin settings

The admin panel controls:

- Provider credentials, base URLs, and enabled state
- The model catalogue and capabilities
- The global default model and each user’s default model
- Whether members can create invite links
- The maximum context tokens used per chat
- The maximum images per message (default `5`)
- Fast-thinking effort and deep-thinking effort per model
- User roles

## Stack

- **App:** Next.js App Router, React, TypeScript
- **UI:** Tailwind CSS v4, hand-built shadcn-style primitives, Radix UI, Lucide icons
- **Data:** PostgreSQL, Drizzle ORM
- **Auth:** Auth.js credentials with JWT sessions and Argon2id hashing
- **AI:** Vercel AI SDK with OpenAI, Anthropic, Google, OpenRouter, and OpenAI-compatible providers
- **Tooling:** pnpm, ESLint, Prettier, Vitest
- **Deploy:** Docker Compose, production Next.js server

## Quick start with Docker Compose

```bash
[ -f .env ] || cp .env.example .env
```

Generate the required secrets and put them in `.env`:

```bash
openssl rand -base64 32   # AUTH_SECRET
openssl rand -base64 32   # ENCRYPTION_KEY
openssl rand -hex 24      # POSTGRES_PASSWORD
```

Generate `ENCRYPTION_KEY` for a new installation only. If you already have provider keys encrypted with an existing key, keep that key; replacing it makes those keys unreadable until you run a rotation procedure.

If you change `POSTGRES_PASSWORD`, also update the password in your local `DATABASE_URL`. Docker Compose builds its own database URL from `POSTGRES_PASSWORD`.

Changing `POSTGRES_PASSWORD` on an existing `postgres_data` volume does not change the password stored for the `justchat` role. Either run `ALTER USER justchat WITH PASSWORD '...';` inside the running `db` container and then update `.env`, or stop the stack and remove only the database volume:

```bash
docker compose down
db_volume=$(docker volume ls -q \
  --filter label=com.docker.compose.project=justchat \
  --filter label=com.docker.compose.volume=postgres_data)
test -n "$db_volume" && docker volume rm "$db_volume"
```

That preserves uploaded image bytes but deletes all database data, including attachment records. The orphaned files in the `uploads` volume cannot be served without restoring the database. Back up the database first if you need to recover those references. `docker compose down -v` also works, but it deletes both the database and the `uploads` volume.

Then start the stack:

```bash
docker compose up -d --build
docker compose exec -it app node scripts/create-admin.mjs
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the admin you just created.

For a public deployment, set `AUTH_URL` to the real HTTPS URL and change `POSTGRES_PASSWORD`. The container refuses to start if `AUTH_SECRET` or `ENCRYPTION_KEY` is missing, or if `POSTGRES_PASSWORD` is still the default.

The app container runs database migrations on startup. PostgreSQL data and uploaded images are kept in named Docker volumes.

### First admin

```bash
docker compose exec -it app node scripts/create-admin.mjs
```

The command prompts for a name, email, and password. It refuses to create a second admin unless you pass `--force`.

### Invite-only access

Public account creation is always off. After signing in as the admin:

1. Open **Admin → Settings**.
2. Enable **Invite links**.
3. Any signed-in member can use **Invite people** in the sidebar to create a single-use link.
4. The invitee opens the link and creates an account.

Disabling invite links blocks new signups without deleting existing accounts.

## Local development

Requirements: Node.js current LTS, pnpm, and PostgreSQL 16+ (or Docker for the database).

Generate `AUTH_SECRET`, `ENCRYPTION_KEY`, and `POSTGRES_PASSWORD` in `.env` before starting Compose. Generate `ENCRYPTION_KEY` only for a new installation; if your existing `.env` already encrypts provider API keys, preserve that key. Update `DATABASE_URL` too if you change the database password. If an existing `postgres_data` volume was initialized with a different password, update the `justchat` role with `ALTER USER` (see the Quick start section) before running `pnpm db:migrate`; changing the environment alone does not update it.

```bash
corepack enable
pnpm install
[ -f .env ] || cp .env.example .env
# Fill the generated values in .env before continuing.
docker compose up -d db
pnpm db:migrate
pnpm admin:create
pnpm dev
```

Run the checks:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Configuration

| Variable                               | Required    | Description                                                                          |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| `DATABASE_URL`                         | Yes         | PostgreSQL connection string. Compose overrides it with the `db` service host.       |
| `AUTH_SECRET`                          | Yes         | Auth.js session secret. Generate with `openssl rand -base64 32`.                     |
| `AUTH_URL`                             | Yes         | Public app URL, for example `http://localhost:3000`.                                 |
| `AUTH_TRUST_HOST`                      | Self-hosted | Set `true` behind a reverse proxy or on a non-Vercel host.                           |
| `ENCRYPTION_KEY`                       | Yes         | 32-byte base64 key for encrypting provider API keys.                                 |
| `ALLOW_PRIVATE_PROVIDER_URLS`          | No          | Allow private/loopback provider URLs for local Ollama. Default `false`.              |
| `UPLOAD_DIR`                           | No          | Image storage directory. Default `./data/uploads`; Compose uses `/app/data/uploads`. |
| `MAX_USER_STORAGE_MB`                  | No          | Per-user image storage cap. Default `1024` MB.                                       |
| `NEXT_TELEMETRY_DISABLED`              | No          | Set to `1` to keep Next.js telemetry off.                                            |
| `POSTGRES_PASSWORD`                    | Compose     | Password for the bundled PostgreSQL service.                                         |
| `APP_PORT`                             | Compose     | Host port for the app. Default `3000`.                                               |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | No          | Reserved for post-MVP OAuth.                                                         |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | No          | Reserved for post-MVP OAuth.                                                         |

Provider API keys are added in the admin panel and stored encrypted. They are never environment variables.

## Project structure

```text
src/
  app/                    Next.js routes, API handlers, auth pages, admin pages
  components/             UI primitives, chat shell, admin forms, study UI (planned)
  lib/
    ai/                   model resolution, context trimming, reasoning options
    db/                   Drizzle schema and client
    providers/            provider factories and connection tests
    auth/                 Auth.js config and authorization helpers
    study/                study ownership, generation, scheduling (planned)
    subjects/             math and other subject tool packs (planned)
scripts/                  migrations, first-admin bootstrap
drizzle/                  generated SQL migrations
docker-compose.yml        app + PostgreSQL
Dockerfile                production image (Next.js server + migrations)
```

## Roadmap

The study workspace has its own phase breakdown in [docs/study-roadmap.md](docs/study-roadmap.md). The phases below track the shipped chat foundation and hardening work.

### Phase 0 — Foundation

- [x] Public repository, AGPL-3.0 license, README
- [x] `AGENTS.md` with architecture, conventions, PR flow, and CodeRabbit guide
- [x] CodeRabbit configuration and branch protection
- [x] PR → CodeRabbit → fixes → squash merge workflow

### Phase 1 — App foundation and design

- [x] Next.js App Router, TypeScript, Tailwind v4
- [x] Claude-inspired warm palette and ChatGPT-inspired workspace layout
- [x] Responsive sidebar, empty state, composer, message canvas
- [x] Light and dark themes
- [x] Dockerfile and `docker-compose.yml` with PostgreSQL and uploads volumes
- [x] Health endpoint and startup migrations
- [x] Screenshots in the README
- [ ] Demo recording

### Phase 2 — Access and admin control plane

- [x] Auth.js credentials sign-in, Argon2id hashing, JWT sessions
- [x] First-admin CLI bootstrap
- [x] Admin provider CRUD, encrypted keys, connection tests
- [x] Admin model catalogue, default model, capabilities, thinking effort
- [x] Admin user roles and per-user default model
- [x] Admin settings for invites, context limit, and image limit
- [x] Invite-only signup with single-use member-created links
- [ ] Audit log for admin actions

### Phase 3 — Chat experience

- [x] Streaming responses and server-side persistence
- [x] Conversation list, rename, delete, and auto-title
- [x] Markdown, code blocks, copy button, stop and regenerate
- [x] Server-enforced model assignment (no user-facing picker)
- [x] Image uploads with admin-set maximum (default 5)
- [x] Per-chat context meter and automatic history trimming
- [x] Deep-thinking toggle and per-model fast/deep reasoning effort
- [ ] Message editing and branching
- [ ] Prompt library and saved system prompts

### Phase 4 — Hardening and self-hosting

- [x] Unit tests for crypto, invites, tokens, and security helpers
- [x] GitHub Actions CI for lint, typecheck, tests, and build
- [ ] Rate limiting for auth, invites, uploads, and chat
- [ ] Encryption-key rotation script
- [ ] Backup and restore guide
- [ ] Playwright end-to-end tests
- [ ] Usage analytics and per-user quotas

### Phase 5 — Later

- [ ] OAuth providers
- [ ] Public conversation sharing
- [ ] Teams and shared workspaces
- [ ] Image generation
- [ ] Tools and MCP support
- [ ] Mobile apps

## Contributing

Read [AGENTS.md](./AGENTS.md) before opening a PR. The short version:

1. Branch from `main`.
2. Keep the change focused and add tests.
3. Open a PR using the template.
4. Fix or answer every CodeRabbit finding.
5. A maintainer squash-merges after CI and review are green.

Never commit secrets, real API keys, or `.env` files. Report vulnerabilities privately via [SECURITY.md](./SECURITY.md).

## License

JustChat is licensed under the [GNU Affero General Public License v3.0 only](./LICENSE).

If you modify JustChat and make it available to users over a network, the AGPL requires you to offer those users the corresponding source under the same license. The software is provided without warranty.

The JustChat name and logo are not covered by the software license; see [TRADEMARKS.md](./TRADEMARKS.md). External contributions require agreement to the [CLA](./CLA.md).
