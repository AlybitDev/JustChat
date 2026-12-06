# JustChat

**An open-source, self-hosted AI study workspace in development.**

JustChat ships a chat foundation and a study shell: a dashboard, courses, course-scoped chats, four study modes, KaTeX math rendering, private course materials, page-aware chunks with ranked Postgres full-text search, course-scoped tools that list, search, and read those materials with page citations and section labels, grounded flashcard and quiz generation from one material or the whole course with per-item citations, spaced flashcard review with a course-wide due queue, review streaks, seven-day activity, dashboard-wide study activity, described exam study plans with linked materials, generated multiple-choice quizzes with saved attempts, tutor citations marked verified or unverified against the pages the tools actually retrieved, deterministic 2D function plots rendered from validated specifications, numeric equation checks evaluated by the app, deterministic unit conversion with significant-figure helpers, and app-checked step-by-step math explanations. Providers, models, and deployment limits come from a single `justchat.toml` file; API keys stay in environment variables and are encrypted at rest. Users sign in, study with the configured default model, and keep their history.

The subject packs are in progress: the shared pack interface and physics ship first; chemistry, biology, and languages follow.

> **Status:** Chat foundation, study shell, material upload, full-text chunk retrieval, course-material tools, grounded flashcard and quiz generation from one material or the whole course, per-set flashcard review, a course-wide due queue, review streaks, seven-day activity, dashboard-wide study activity, described study plans, generated quizzes, verified tutor citations, deterministic function plots, numeric equation checks, unit conversion with significant-figure helpers, app-checked step-by-step math explanations, and physics vector and dimension tools implemented. Hardening, rate limits, audit logs, and end-to-end tests are still in progress.

## Why JustChat?

- **Configuration as code.** One `justchat.toml` file defines providers, models, the default model, context limits, and invite policy.
- **Bring your own provider.** OpenAI, Anthropic, Google, OpenRouter, Ollama, or any OpenAI-compatible endpoint.
- **Secrets stay secret.** Provider keys come from environment variables, never the config file, and are encrypted at rest.
- **Per-model thinking.** Set deep-thinking availability and fast/deep reasoning effort per model.
- **Invite-only by default.** Public signup is off. Set `invites_enabled = true` in the config file to let members create single-use links.
- **Context and image limits.** Cap the context used by every chat and set the maximum images per message.
- **Study shell.** Organize chats by course and switch between tutor, explain, quiz, and summary modes.
- **Course materials.** Upload PDFs and UTF-8 text; chats in a course can list, search, and read extracted pages with citations.
- **Verifiable citations.** Tutor answers render page citations as source chips and flag any page the tools did not actually retrieve.
- **Grounded flashcards.** Generate validated cards from one material with page citations and daily caps.
- **Spaced review.** Reveal each card, rate it again/hard/good/easy, and see what is due next.
- **Described study plans.** Set an exam date, then add study items with a description, an optional chapter, and an optional linked material and page range. You pick each item's date; AI can suggest items from your materials, and the app spreads those across the days before the exam. Open any day to read its items, follow the material link, and mark work done.
- **Generated quizzes.** Turn one material into a saved multiple-choice quiz with explanations and attempt history.
- **Deterministic plots.** Ask for a function plot and get a theme-aware chart rendered from a validated expression spec, not a screenshot or model-drawn coordinates.
- **Verified numeric checks.** Arithmetic and proposed solutions are checked by the app at substituted values, with verified and failed results shown separately from model reasoning.
- **Deterministic unit conversion.** Convert values between compatible units and count or round significant figures in the app, with results shown separately from model reasoning.
- **App-checked step explanations.** Multi-step algebraic rewrites are checked by the app at substituted values, and each verified or unverified step is rendered separately from model prose.
- **Physics tools.** Resolve vectors, add, subtract, scale, dot, and cross them, and check whether two expressions are numerically equal at substituted values. The app computes every value and shows it separately from model reasoning; a passing check covers only the substituted values. Gated by `physics_pack_enabled` in `justchat.toml`.
- **Math-ready chat.** Render inline and display LaTeX with KaTeX.
- **Self-hosted.** PostgreSQL, local file storage, Docker Compose, and no required cloud services.
- **Open source.** AGPL-3.0 licensed, no telemetry by default.

## Direction

The study shell is in place: courses, folders, a dashboard, course-scoped chats, four study modes, KaTeX math rendering, private PDF/text materials, page-aware material chunks with ranked Postgres full-text search, course-scoped material tools with page citations and section labels, grounded flashcard and quiz generation from one material or the whole course with per-item citations, spaced flashcard review with a course-wide due queue, a review streak, seven-day activity, dashboard-wide study activity, described study plans from an exam date with linked materials and optional AI suggestions, generated quizzes with saved attempts, verified citation rendering in tutor answers, deterministic function plots, numeric equation checks, deterministic unit conversion with significant-figure helpers, and app-checked step-by-step math explanations. The next steps are:

- **Subject packs.** Physics, chemistry, biology, and languages through shared subject tools.

Subject packs are planned, not shipped. The phase breakdown and acceptance criteria are in [docs/study-roadmap.md](docs/study-roadmap.md); the architecture decision is [ADR 0002](docs/adr/0002-study-workspace.md).

## Design

JustChat mixes two interfaces:

- **Claude palette.** Warm charcoal surfaces, cream text, and a calm blue accent (`#2563EB` in light, `#7C9EFF` in dark), with a cream light theme.
- **ChatGPT structure.** A collapsible left sidebar, a focused message canvas, a centered composer, and a sparse, distraction-free empty state.
- **Claude details.** A serif display face for greeting moments, rounded “thinking” controls, soft surfaces, and calm spacing.

The result should feel like a quiet place to study, not an admin dashboard.

## Screenshots

The study dashboard in the dark theme:

![Study dashboard with courses and recent chats](docs/screenshots/dashboard.png)

| Course folder                                                            | Chat folder                                                           |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| ![Course folder containing a course](docs/screenshots/course-folder.png) | ![Chat folder containing two chats](docs/screenshots/chat-folder.png) |

| New chat with study modes                                              | Course workspace                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![New chat with course and mode picker](docs/screenshots/new-chat.png) | ![Course workspace with study modes and materials](docs/screenshots/course.png) |

Math rendering and a study chat:

![Study chat showing rendered eigenvalues and eigenvectors](docs/screenshots/chat.png)

The screenshots use demo data. No real provider keys or conversations are shown.

## Features

| Area        | What it does                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Providers   | TOML-configured OpenAI, Anthropic, Google, OpenRouter, Ollama, or OpenAI-compatible endpoints                                                          |
| Models      | TOML catalogue with context window, vision support, deep-thinking support, fast/deep effort, default                                                   |
| Users       | Credentials accounts created with `pnpm user:create` or invite links; no roles or per-user model picks                                                 |
| Access      | Credentials auth, invite-only signup, member-created single-use invite links                                                                           |
| Chat        | Streaming responses, conversation history, markdown and code blocks, stop, regenerate, config model                                                    |
| Study       | Dashboard, courses, course-scoped chats, tutor/explain/quiz/summary modes, KaTeX math                                                                  |
| Materials   | Private PDF/text upload, page-aware extraction, course-scoped list/search/read tools, page citations                                                   |
| Citations   | Tutor citation chips marked verified when the page was retrieved in the conversation, unverified otherwise                                             |
| Plots       | Deterministic cartesian, parametric, polar, and scatter charts rendered from validated expression specs                                                |
| Math checks | Numeric substitution checks evaluated by the app, with visible verified or failed results                                                              |
| Units       | Deterministic same-dimension conversion and significant-figure counting/rounding, with stored result cards                                             |
| Steps       | Ordered algebraic rewrites checked at substituted values, with verified and unverified steps shown separately                                          |
| Flashcards  | Grounded card generation from one material or the whole course, per-item page citations, deduplication, caps                                           |
| Review      | Reveal/rate cards, dashboard-wide study activity, course due queue, SM-2 intervals, seven-day activity                                                 |
| Plans       | Described exam plans: study items with descriptions, chapters, optional material and page links, AI suggestions, a day dialog, and optional completion |
| Quizzes     | Grounded multiple-choice quizzes from one material or the whole course, saved attempts, score history                                                  |
| Folders     | Separate course folders and chat folders; each item can only move to a folder of its own type                                                          |
| Images      | Image attachments with a configured cap (5 by default) and vision checks                                                                               |
| Context     | Configured token budget per chat, estimated context meter, automatic trimming                                                                          |
| Thinking    | Per-model deep-thinking toggle and fast/deep reasoning effort levels                                                                                   |
| Ops         | Docker Compose, PostgreSQL, Drizzle migrations, production Next.js image, health check                                                                 |

Material retrieval is opt-in. Set `material_tools_enabled = true` under `[app]` and `supports_tools = true` on a model that supports tool calling. Both default to `false`, so existing deployments do not send stored material to a provider until an operator enables it. Disabling retrieval stops new lookups; earlier assistant answers that quote material remain in chat history.

Function plots, numeric equation checks, unit conversion, significant-figure helpers, and step explanations only need `supports_tools = true` and enough context headroom for the math-tool reserve; they do not read course materials and are not gated by `material_tools_enabled`. When enabled, the model can call `plot_function` with a cartesian, parametric, polar, or expression-sampled scatter spec. The server validates the expressions, range, and sample count, stores the specification on the assistant message, and the browser renders the chart from that spec. Plots are not screenshots and do not contain model-authored coordinates.

For numeric checks, the model calls `check_equation` with both sides and finite values to substitute. The app compiles both sides with the same restricted expression parser used for plots and compares the results with a fixed relative tolerance. The verified or failed state is stored with the message and rendered as a check card, so the model cannot turn a wrong result into a verified one. A verified check covers only the substituted values: it is not a symbolic proof, a uniqueness check, or a CAS.

For units, the model calls `convert_units` for compatible units and `significant_figures` to count or round a measured decimal. The app resolves units from a fixed registry, handles the Celsius, Fahrenheit, and Kelvin offsets, rejects unknown units, mismatched dimensions, non-finite values, and temperatures below absolute zero, and stores the result as a card. Significant-figure helpers accept strings so trailing zeros survive; a rounding request that would add precision is rejected instead of padded. A conversion covers only the units and value supplied, not the measurement's real-world accuracy.

For step explanations, the model calls `explain_steps` with ordered algebraic rewrites. Each step has a short label and a `before`/`after` expression, and the app substitutes finite values to check the rewrite. The stored card shows every step with its verified or unverified state, and failed steps stay visible instead of being silently dropped. One explanation card is saved per answer. A passing step covers only the listed substitutions: it is not a symbolic proof of the rewrite or the rest of the derivation.

Tutor answers render material citations as inline source chips. A chip is marked verified when its page was returned by a material tool in the current answer, or when an earlier answer in the same conversation already cited that page as verified. If two materials normalize to the same filename and page, the answer that observed the conflict marks the label unverified, and later answers inherit that marker. A page the model cites without either history is marked unverified. Verification covers the source page, not the claim: the answer is still model text and can misread the page.

Flashcard and quiz generation are separately opt-in with `generation_enabled = true`. Choose one material or the whole course. Whole-course generation samples chunks evenly across every material, falls back to page text for materials without chunks, and labels each excerpt; the server maps each generated item's source label back to the exact material and page. Generation saves only validated cards or questions and enforces per-set, per-user per-day, and deployment per-day caps. Failed calls still count against the daily quotas because provider tokens may already have been spent. Only the excerpts that fit the context budget are sent, so a very large library can be only partly covered.

### Configuration

`justchat.toml` defines providers, models, and app settings. API keys are supplied through environment variables named by `api_key_env` and encrypted at rest:

```toml
[[providers]]
name = "OpenAI"
type = "openai"
api_key_env = "OPENAI_API_KEY"

[[models]]
provider = "OpenAI"
provider_model_id = "gpt-5.1"
display_name = "GPT-5.1"
context_window = 400000
max_output_tokens = 128000
supports_vision = true
supports_tools = true
default = true
```

See [docs/configuration.md](docs/configuration.md) for every option, the sync behavior, and upgrade notes.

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

Create the deployment configuration and add your provider key to `.env`:

```bash
cp justchat.example.toml justchat.toml
# Edit justchat.toml and .env. OPENAI_API_KEY is used by the example config.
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
docker compose exec -it app node scripts/create-user.mjs
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the account you just created.

For a public deployment, set `AUTH_URL` to the real HTTPS URL and change `POSTGRES_PASSWORD`. The container refuses to start if `AUTH_SECRET` or `ENCRYPTION_KEY` is missing, if `justchat.toml` is missing, or if `POSTGRES_PASSWORD` is still the default.

The app container runs database migrations on startup. PostgreSQL data and uploaded files are kept in named Docker volumes.

### First account

```bash
docker compose exec -it app node scripts/create-user.mjs
```

The command prompts for a name, email, and password. Running it again for an existing email resets that account's password.

### Invite-only access

Public account creation is always off. To allow invites:

1. Set `invites_enabled = true` under `[app]` in `justchat.toml`.
2. Restart the app.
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
cp justchat.example.toml justchat.toml
# Fill the generated values in .env and the provider key named by justchat.toml.
docker compose up -d db
pnpm db:migrate
pnpm user:create
pnpm dev
```

Run the checks:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Database integration tests need a dedicated PostgreSQL database. They skip when `JUSTCHAT_TEST_DATABASE_URL` is unset, and they refuse a URL whose effective database name does not contain "test".

Create the database, then point the suite at it. With the Compose database, run `createdb` inside the container and use the password from your `.env` and the published `DB_PORT`:

```bash
docker compose exec db createdb -U justchat justchat_integration_test
JUSTCHAT_TEST_DATABASE_URL="postgresql://justchat:<POSTGRES_PASSWORD>@localhost:${DB_PORT:-5432}/justchat_integration_test" pnpm test:integration
```

If PostgreSQL runs on your host instead, create the database with your normal client and use that host and port. CI provisions an ephemeral PostgreSQL service for this suite.

If chat requests fail after pulling a new version, run `pnpm db:migrate` and restart the app. A schema that is behind the committed migrations now returns a clear "database schema is out of date" error instead of a generic failure. The Docker app container runs migrations on startup, but local, bare-metal, and custom deployments must run the command themselves.

## Configuration

| Variable                               | Required    | Description                                                                    |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`                         | Yes         | PostgreSQL connection string. Compose overrides it with the `db` service host. |
| `AUTH_SECRET`                          | Yes         | Auth.js session secret. Generate with `openssl rand -base64 32`.               |
| `AUTH_URL`                             | Yes         | Public app URL, for example `http://localhost:3000`.                           |
| `AUTH_TRUST_HOST`                      | Self-hosted | Set `true` behind a reverse proxy or on a non-Vercel host.                     |
| `ENCRYPTION_KEY`                       | Yes         | 32-byte base64 key for encrypting provider API keys.                           |
| `JUSTCHAT_CONFIG`                      | No          | Path to `justchat.toml`. Defaults to `./justchat.toml`.                        |
| `OPENAI_API_KEY`                       | Config      | Example provider key; the name must match `api_key_env` in `justchat.toml`.    |
| `ALLOW_PRIVATE_PROVIDER_URLS`          | No          | Allow private/loopback provider URLs for local Ollama. Default `false`.        |
| `UPLOAD_DIR`                           | No          | Upload storage for images and materials. Default `./data/uploads`.             |
| `MAX_USER_STORAGE_MB`                  | No          | Per-user storage cap for images and materials. Default `1024` MB.              |
| `NEXT_TELEMETRY_DISABLED`              | No          | Set to `1` to keep Next.js telemetry off.                                      |
| `POSTGRES_PASSWORD`                    | Compose     | Password for the bundled PostgreSQL service.                                   |
| `APP_PORT`                             | Compose     | Host port for the app. Default `3000`.                                         |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | No          | Reserved for post-MVP OAuth.                                                   |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | No          | Reserved for post-MVP OAuth.                                                   |

Provider API keys are supplied through environment variables named by `api_key_env` in `justchat.toml`. They are stored encrypted and never returned to the client. See [docs/configuration.md](docs/configuration.md) for the full reference.

## Project structure

```text
src/
  app/                    Next.js routes, API handlers, auth pages, error page
  components/             UI primitives, chat shell, study UI
  lib/
    ai/                   model resolution, context trimming, reasoning options, study prompts
    config/               TOML schema, validation, and database sync
    db/                   Drizzle schema and client
    providers/            provider factories and safe fetch
    auth/                 Auth.js config and authorization helpers
    study/                course, folder, and material ownership; PDF/text extraction
    markdown/             display math normalization
    subjects/             subject tool packs (planned)
scripts/                  migrations, first-user bootstrap
drizzle/                  generated SQL migrations
justchat.example.toml     provider, model, and app configuration template
docker-compose.yml        app + PostgreSQL
Dockerfile                production image (Next.js server + migrations)
```

## Roadmap

The study workspace has its own phase breakdown in [docs/study-roadmap.md](docs/study-roadmap.md). The phases below track the shipped chat foundation, study shell, and hardening work.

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

### Phase 2 — Access and configuration

- [x] Auth.js credentials sign-in, Argon2id hashing, JWT sessions
- [x] First-user CLI bootstrap
- [x] `justchat.toml` provider, model, and app settings
- [x] Provider keys from environment variables, encrypted at rest
- [x] Invite-only signup with single-use member-created links
- [ ] Audit log for configuration changes

### Phase 3 — Chat experience

- [x] Streaming responses and server-side persistence
- [x] Conversation list, rename, delete, and auto-title
- [x] Markdown, code blocks, copy button, stop and regenerate
- [x] Server-enforced model assignment (no user-facing picker)
- [x] Image uploads with configured maximum (default 5)
- [x] Per-chat context meter and automatic history trimming
- [x] Deep-thinking toggle and per-model fast/deep reasoning effort
- [ ] Message editing and branching
- [ ] Prompt library and saved system prompts

### Phase 4 — Study workspace

Shipped:

- [x] Courses and a study dashboard
- [x] Course-scoped chats and four study modes
- [x] Separate course and chat folders
- [x] KaTeX inline and display math
- [x] Sidebar grouped by folders, courses, and chats
- [x] Private PDF/text material upload and page-aware extraction
- [x] Page-aware chunks with ranked Postgres full-text search
- [x] Course-scoped material tools with page citations and prompt-injection defenses
- [x] Grounded flashcard generation from one material or the whole course with validation, citations, deduplication, and usage caps
- [x] Flashcard review with again/hard/good/easy ratings and due dates
- [x] A course-wide due review queue
- [x] Review streaks and seven-day activity
- [x] A compact dashboard-wide study activity strip
- [x] Described study plans with linked materials and an optional AI plan
- [x] Physics vector and dimension tools behind a shared subject pack interface
- [x] Grounded multiple-choice quizzes from one material or the whole course with saved attempts
- [x] Tutor citations rendered as verified or unverified source chips
- [x] Deterministic function plots rendered from saved, validated specs
- [x] Numeric equation checks with visible verified or failed results
- [x] Deterministic unit conversion and significant-figure helpers
- [x] App-checked step-by-step math explanations

Next, in [docs/study-roadmap.md](docs/study-roadmap.md):

- [ ] Physics, chemistry, biology, and language packs

### Phase 5 — Hardening and self-hosting

- [x] Unit tests for crypto, invites, tokens, and security helpers
- [x] GitHub Actions CI for lint, typecheck, tests, and build
- [ ] Rate limiting for auth, invites, uploads, and chat
- [ ] Encryption-key rotation script
- [ ] Backup and restore guide
- [ ] Playwright end-to-end tests
- [ ] Usage analytics and per-user quotas

### Phase 6 — Later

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
