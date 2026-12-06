# AGENTS.md

**Read this before changing anything in this repository.** It is the operating manual for AI coding agents and human contributors. CodeRabbit also reads this file automatically as project-wide code guidelines, so changes here affect both development and review.

If an instruction here conflicts with a direct instruction from a maintainer, ask for clarification. When a decision is durable, update this file in the same PR.

## Quick reference

| Item                 | Rule                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| Package manager      | `pnpm` only                                                                 |
| Branch from          | `main`                                                                      |
| Branch names         | `feat/...`, `fix/...`, `docs/...`, `chore/...`                              |
| Commit and PR titles | [Conventional Commits](https://www.conventionalcommits.org/)                |
| Checks before review | `pnpm lint`, `pnpm typecheck`, `pnpm test` (and `pnpm build` when relevant) |
| Merge method         | Squash and merge                                                            |
| Automated reviewer   | CodeRabbit                                                                  |
| Merge authority      | A human maintainer merges; no auto-merge or automatic approvals             |
| License              | AGPL-3.0-only; external contributions require the CLA in `CLA.md`           |
| Never                | Push to `main`, commit secrets, disable checks to make CI pass              |

## 1. Project overview

JustChat is an open-source, self-hostable AI study workspace in development. The shipped foundation includes a focused chat app and a study shell: courses, a dashboard, course-scoped chats, four study modes, KaTeX math rendering, private course materials with page-aware extraction, course-scoped material tools with page citations, ranked full-text chunk retrieval, generated flashcards and quizzes from one material or the whole course, per-set flashcard review, a course-wide due queue, a review streak, seven-day activity, dashboard-wide study activity, verified citation chips in tutor answers, deterministic function plots rendered from validated specs, numeric equation checks evaluated by the app, deterministic unit conversion and significant-figure helpers, and app-checked step-by-step math explanations, plus described exam study plans with optional material links and AI suggestions. Later phases add subject packs. Do not describe planned study features as shipped.

### Product principles

1. **Configuration-controlled AI access.** Providers, the model catalogue, and deployment limits come from `justchat.toml`. API keys come from environment variables. Users never see or provide keys.
2. **Self-host first.** Everything must run from this repository with PostgreSQL and Docker Compose. Hosted deployment is optional, not required.
3. **Open source, no lock-in.** AGPL-3.0 licensed. No telemetry by default. Support hosted APIs and local OpenAI-compatible servers.
4. **Streaming-first UX.** Responses stream, can be stopped, and survive page reloads through server-side persistence.
5. **Secure by default.** Provider keys are encrypted at rest, authorization is enforced on the server, and model output is treated as untrusted input.
6. **Small, reviewable changes.** One logical change per PR. Boring, explicit code beats clever abstractions.
7. **Learning-first.** The core loop is material -> practice -> review. Chat supports that loop; it is not the product.
8. **Grounded and verifiable.** Answers about a learner's material cite it. Math visuals come from deterministic evaluators and renderers, not model-invented coordinates.

### Shipped foundation (chat MVP)

- Email/password authentication without roles.
- First-account bootstrap through `pnpm user:create`, not automatic promotion by email.
- `justchat.toml` provider and model catalogue, synced into PostgreSQL at startup.
- Provider API keys from environment variables, encrypted at rest.
- Per-model deep-thinking support and fast/deep reasoning effort.
- Invite-only signup with a configurable toggle and single-use links created by members.
- Configurable context token limit per chat and image cap per message (default `5`).
- Chat: conversation list, create/rename/delete, streaming responses, markdown and code blocks with copy, stop generation, regenerate, image attachments, assigned default model per chat.
- Server-side persistence of conversations, messages, and uploaded image metadata.
- Responsive UI with light/dark themes, loading, empty, and error states.
- Docker Compose for local PostgreSQL and self-hosted deployment.
- Setup, configuration, and self-hosting documentation.

### Study MVP (in progress)

Shipped so far:

- Courses owned by a user, with a study dashboard.
- Course-scoped conversations and four study modes: tutor, explain, quiz, and summarize.
- One-level course folders and chat folders. Course folders contain only courses; chat folders contain only chats.
- KaTeX rendering for inline and display math, including normalized one-line display equations.
- Private PDF/text course materials with page-aware extraction and scanned-PDF rejection.
- Page-aware material chunks with heading-derived section labels and a Postgres full-text index, built on upload and lazily backfilled for older materials. Materials over the chunk cap keep the page-search fallback and are not retried. Tutor search ranks the best chunk per page. The page scan covers unchunked and over-cap material, and all material only when no chunk matches. Chunked non-English material can therefore be missed when another material's chunk matches.
- Course-wide generation samples chunks across every material in the course, labels each excerpt, and stores the exact material and page behind each card or quiz question. Material-scoped generation remains available.
- Course-scoped tools to list, search, and read extracted material pages, with page citations and prompt-injection defenses.
- Grounded flashcard generation from one material or the whole course, validated with Zod, deduplicated, capped per set and per day, and persisted with per-item page citations.
- Flashcard review with reveal, again/hard/good/easy ratings, per-card due dates from a pure scheduler, a per-set due count, and a course-wide due queue batched at 100 cards.
- Course review activity: a UTC-day current streak and a zero-filled seven-day review chart scoped to the user and course.
- Dashboard-wide study activity: a compact user-wide UTC-day streak and seven-day chart on the home dashboard when the user has a course. It is derived from card reviews but does not show due counts or a course breakdown; review work stays on the course pages.
- Described study plans: one plan per course with an exam date. Each study item has a title, description, and optional chapter plus an optional material and page range. Learners choose the date for their own items; AI-suggested items are spread across the days before the exam. Opening a day shows its items, linked material, and completion toggles. The plan does not count cards or review load.
- Grounded multiple-choice quiz generation from one material or the whole course, with Zod validation, per-item page citations, server-side grading, and saved attempts.
- Tutor citation rendering: answers show verified source chips for pages the material tools returned, and unverified chips for pages the model cites without retrieving.
- Deterministic function plots: the model calls `plot_function` with a validated cartesian, parametric, polar, or expression-sampled scatter spec; the app stores the spec and renders a theme-aware, expandable chart.
- Numeric equation checks: the model calls `check_equation` with both sides and finite substitutions; the app evaluates them with the restricted parser, stores the verified or failed result, and renders it separately from model reasoning.
- Unit conversion and significant-figure helpers: the model calls `convert_units` or `significant_figures`; the app resolves units from a fixed registry, handles affine temperature conversions, counts and rounds decimal strings, and renders the stored result separately from model reasoning.
- Step-by-step math explanations: the model calls `explain_steps` with ordered before/after rewrites; the app checks each step at substituted values with the restricted parser, stores the result, and renders verified and unverified steps separately from model prose. Save at most one explanation per assistant message.
- Physics tools: the model calls `describe_vector` to resolve a vector, `vector_math` to add, subtract, scale, dot, or cross vectors, and `check_dimension` to verify two expressions are equal at substituted values, and, when a unit is supplied for every variable, that both sides reduce to the same base dimensions. The app computes every value and every dimension, stores the result in `messages.subject_results`, and renders it separately from model reasoning. Save at most four physics results per assistant message. The pack needs model tool support, `app.physics_pack_enabled`, and the same context reserve the math tools require, so a model window without room for that reserve gets no physics tools either.

Planned next:

- Caps for material size, generations per deployment day, and a deployment-wide generation budget (partially shipped with flashcard and quiz caps).

The core material -> practice -> review loop is the priority. Do not start subject-pack work ahead of the phase order in `docs/study-roadmap.md`.

### Explicit non-goals for the first study release

OCR and handwriting recognition, image generation, autonomous agents and tool marketplaces, live collaboration, LMS integrations, mobile apps, public conversation sharing, and fine-tuning. Teams, SSO, and billing stay out until the study loop is proven. Retrieval uses Postgres full-text search over chunks; do not add embeddings or pgvector until retrieval quality is measured. Do not smuggle later-phase work into a PR; open an issue and discuss scope first.

### Current status

The chat MVP and the study shell are implemented in this repository: Next.js app, auth, TOML configuration, invite-only signup, streaming chat, image attachments, context limits, per-model thinking controls, courses, folders, a study dashboard, course-scoped conversations, study modes, KaTeX math rendering, private course materials with page-aware extraction, page-aware chunks with ranked Postgres full-text search, course-scoped material tools with page citations, grounded flashcard and quiz generation from one material or the whole course with usage accounting and per-item citations, per-set flashcard review with due dates, a course-wide due queue, a review streak, seven-day activity, dashboard-wide study activity, generated quizzes with saved attempts, verified citation rendering in tutor answers, deterministic function plots, numeric equation checks, unit conversion with significant-figure helpers, app-checked step-by-step math explanations, described study plans with linked materials, and the shared subject-pack interface with a physics pack for vectors and numeric dimension checks. Unit tests, database integration tests for the review queries, Docker Compose, and the production Dockerfile are in place. GitHub Actions runs lint, typecheck, unit tests, and build on pushes to `main` and on pull requests. README screenshots live in `docs/screenshots/` and use demo data. The chemistry, biology, and languages packs are still planned in `docs/study-roadmap.md`; do not describe them as shipped. Rate limiting, Playwright coverage, audit logs, and the remaining roadmap items are still open. Do not claim an unimplemented feature is finished.

## 2. Stack

| Layer           | Choice                                   | Notes                                                                                                                |
| --------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Framework       | Next.js App Router, React, TypeScript    | Strict TypeScript. Server Components by default.                                                                     |
| UI              | Tailwind CSS v4, shadcn-style primitives | Components live in `src/components/ui`. Use variants before forking.                                                 |
| Database        | PostgreSQL                               | Use `timestamptz`, foreign keys, and real constraints.                                                               |
| ORM             | Drizzle ORM + drizzle-kit                | Schema in `src/lib/db/schema.ts`; migrations committed in `drizzle/`.                                                |
| Auth            | Auth.js                                  | Credentials provider for v1, JWT sessions. OAuth is post-MVP.                                                        |
| AI              | Vercel AI SDK                            | `ai` plus provider packages; `createOpenAICompatible` for Ollama/LM Studio/vLLM.                                     |
| Validation      | Zod                                      | Validate every external boundary. Infer TypeScript types from schemas.                                               |
| Package manager | pnpm                                     | Do not add npm/yarn lockfiles.                                                                                       |
| Tests           | Vitest                                   | Unit tests plus database integration tests for SQL paths; Playwright is a roadmap item. Mock all AI providers in CI. |
| Lint/format     | ESLint, Prettier                         | Next.js config; Tailwind class sorting via Prettier plugin.                                                          |
| Local infra     | Docker Compose                           | PostgreSQL for development.                                                                                          |

Changing a core choice (framework, database, ORM, auth library, AI SDK) requires an ADR in `docs/adr/` and maintainer approval. Do not silently introduce a second library for the same job.

## 3. Architecture

### Request flow

```text
Browser (Server Components + client islands)
        │
        ▼
Next.js server (Auth.js, Zod, authorization, rate limits)
        │                         │
        ▼                         ▼
PostgreSQL (Drizzle)       Vercel AI SDK ──► Provider API
```

All provider calls and key decryption happen on the server. The browser never receives an API key, a decrypted secret, or a provider client instance.

### Directory layout

```text
src/
  instrumentation.ts           # startup configuration sync
  app/
    (chat)/
      page.tsx                 # study dashboard
      new/page.tsx             # new chat with optional course and mode
      courses/[id]/page.tsx    # course home
      folders/[id]/page.tsx    # folder contents
      c/[id]/page.tsx          # conversation
    api/
      attachments/[id]/route.ts
      auth/[...nextauth]/route.ts
      auth/register/route.ts
      chat/route.ts
      conversations/[id]/route.ts
      courses/[id]/route.ts    # rename, move, and delete a course
      courses/[id]/materials/route.ts # list and upload course materials
      materials/[id]/route.ts  # delete a material
      courses/route.ts         # create a course
      folders/[id]/route.ts    # rename and delete a folder
      folders/route.ts         # create a folder
      health/route.ts
      invites/...
      models/route.ts
      study/...                # planned: generation and review
      uploads/route.ts
    error.tsx                  # configuration and render error boundary
    sign-in/page.tsx
    sign-up/page.tsx
  components/
    ui/                        # local shadcn-style primitives
    chat/
    study/                     # dashboard, course/folder dialogs, materials, mode picker
    auth/
  lib/
    ai/
      context.ts               # history trimming and model messages
      models.ts                # available model catalogue
      prompts.ts               # mode-specific system prompts
      reasoning.ts             # provider-specific thinking options
      resolve-model.ts         # access check, key decryption, provider instance
      tokens.ts                # token estimates and context selection
    config/
      schema.ts                # strict TOML schema and env-key resolution
      index.ts                 # load once and sync into PostgreSQL
    study/                     # course, folder, and material ownership; extraction; material tools; mode metadata
    math/                      # restricted evaluator, plots, checks, units, steps, and tool budget
    markdown/math.ts           # display math normalization
    subjects/                  # shared tool packs: math and physics today; chemistry, biology, languages planned
    auth.ts                    # Auth.js config
    auth/session.ts            # DB-backed user guards
    chat/service.ts            # conversation and message persistence
    db/
      schema.ts
      index.ts
    providers/registry.ts      # provider type -> AI SDK factory
    crypto.ts                  # provider key encryption
    invites.ts
    storage.ts                 # private image and material storage
    ssrf.ts                    # provider URL validation
    validators.ts
    settings.ts
    utils.ts
  types/
scripts/
  migrate.mjs
  create-user.mjs
drizzle/                       # generated SQL migrations
justchat.example.toml          # template for deployment configuration
```

### Data model

| Table             | Purpose                         | Key rules                                                                                                                                |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `users`           | Accounts                        | Email, Argon2id password hash; no roles or per-user model overrides.                                                                     |
| `providers`       | AI provider cache               | Synced from `justchat.toml`; encrypted key from an env var; disabled, never deleted.                                                     |
| `models`          | Model catalogue cache           | Synced from `justchat.toml`; unique `(provider_id, provider_model_id)`; one default.                                                     |
| `invites`         | Single-use signup links         | Only a SHA-256 token hash is stored; expiry and used state.                                                                              |
| `folders`         | Course and chat groups          | Owner `user_id`; `scope` is `course` or `chat`; name; one level only.                                                                    |
| `courses`         | Study containers                | Owner `user_id`; optional course `folder_id`; name; description; timestamps.                                                             |
| `materials`       | Private source documents        | Owner `user_id`; course FK; filename; MIME type; size; page count; storage key; terminal chunk-skip state.                               |
| `material_pages`  | Extracted page text             | Material FK; page number; content; unique `(material_id, page_number)`.                                                                  |
| `material_chunks` | Retrieval chunks                | Material FK; page number; chunk index; nullable section; content; generated `tsvector` with a GIN index; unique per page and index.      |
| `conversations`   | Chat threads                    | Owner `user_id`; optional `course_id` and chat `folder_id`; `mode`; timestamps.                                                          |
| `messages`        | Chat messages                   | Conversation FK; role; JSONB parts; citation, plot, numeric-check, unit-result, and step metadata; model snapshot; thinking mode; usage. |
| `attachments`     | Uploaded images                 | Owner and optional message FK; storage key; no public directory.                                                                         |
| `app_settings`    | Deployment settings cache       | Invites, context/image caps, material tools, generation caps; synced from `justchat.toml`.                                               |
| `audit_logs`      | Configuration actions (planned) | Actor, action, target, metadata, timestamp. No secrets.                                                                                  |

Auth uses JWT sessions, so Auth.js adapter tables are not required. Add adapter tables only if database sessions or OAuth are introduced.

### Study data model

| Table            | Purpose               | Key rules                                                                                                                |
| ---------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `study_sets`     | Generated study set   | Owner; course FK; material FK; filename snapshot; scope (`material` or `course`); kind; item count; model snapshot.      |
| `cards`          | Flashcard content     | Study-set FK; front; back; topic; source material and filename snapshot; source page; stable unique position.            |
| `card_reviews`   | Review history        | Card FK; user FK; rating; reviewed-at; due-at; interval; ease.                                                           |
| `quiz_questions` | Quiz content          | Study-set FK; prompt; choices JSONB; correct index; explanation; source material and filename snapshot; stable position. |
| `quiz_attempts`  | Quiz results          | Study-set FK; user FK; score; total; answers JSONB validated with Zod.                                                   |
| `usage_events`   | Generation accounting | User; course; kind; status; model; input/output tokens; time.                                                            |

Keep `conversations.course_id` nullable so existing chats remain valid. A conversation keeps its course and mode after creation; the server ignores client attempts to change either. Course folders only contain courses, and chat folders only contain chats. A chat inside a course may also be moved into a chat folder; course membership and chat folder membership are independent. Deleting a course clears `course_id` but keeps the chat's own folder. Deleting a folder sets `folder_id` to null and keeps its items. Do not store generated cards inside `messages.parts`; they need their own review state. Keep `user_id` as the ownership boundary until a team deployment is validated; centralize ownership checks in `src/lib/study/` so a future workspace boundary can be added in one layer.

### Provider and model rules

- Supported provider types: `openai`, `anthropic`, `google`, `openrouter`, `openai-compatible`.
- `justchat.toml` is the only source of truth for providers, models, and app settings. The database is a cache synced at startup so existing foreign keys and message snapshots keep working.
- Validate the TOML with a strict Zod schema. Unknown keys, duplicate provider names, duplicate model keys, unknown provider references, and missing or multiple defaults are errors.
- Provider `name` and model `(provider, provider_model_id)` are stable keys. Renaming a provider or model ID creates a new row and disables the old one; document that in config changes.
- Never delete provider or model rows during sync. Disable rows missing from the config so old conversations stay readable. Sending to a disabled model keeps the existing safe error.
- Exactly one enabled model must be `default = true`. There is no per-user override.
- Resolve models on the server by database ID after sync. Never trust a client-supplied provider or model ID without checking that it is enabled.
- Users do not choose models. New chats use the configured default; existing conversations keep their model and reject sends when it is disabled instead of silently switching providers. The server ignores any client-supplied model ID.
- `supports_deep_thinking` is the capability gate. When it is false, the deep toggle is hidden and provider reasoning options are omitted. Fast/deep effort values are stored per model and mapped to provider-specific options in `src/lib/ai/reasoning.ts`.
- `supports_tools` is the capability gate for tool calling. When it is false, the model receives no tools and no tool prompts. It enables the math tools (plots, numeric checks, unit conversion, significant figures, and step explanations) by themselves when the model window has room for the math tool reserve. Course material tools additionally require `app.material_tools_enabled`. The physics tools additionally require `app.physics_pack_enabled` and the same math context reserve. Every deployment gate defaults to `false`; enable them explicitly in `justchat.toml`.
- Provider API keys come from environment variables named by `api_key_env`. Never accept a key from TOML, a request body, or the client.
- Test provider connections only from server code with a short timeout. There is no admin UI connection test.
- A provider or model removed from the config must not break reads of existing conversations; only new sends are rejected.

### Authentication and authorization

- Uses Auth.js Credentials with JWT sessions. Hash passwords with Argon2id.
- Bootstrap the first account with `pnpm user:create`. The command is interactive and can also reset an existing account by email. Never auto-promote users because their email is in an environment variable; credentials sign-up does not prove email ownership.
- There are no admin roles, `/admin` routes, or role-based API handlers. Do not reintroduce a second authorization model without an ADR.
- Invite-only signup: `app_settings.invites_enabled`, synced from `justchat.toml`, gates both invite creation and redemption. Invite tokens are single-use, hashed at rest, and expire after seven days by default.
- Config defines the maximum context tokens per chat and the maximum images per message. The effective context limit is the smaller of that budget and the model's context window minus its output reserve.
- Check conversation, course, material, and study-set ownership on every read and write. A valid ID does not grant access.
- Use `httpOnly`, `secure` (in production), and `sameSite=lax` cookies. Never expose secrets through `NEXT_PUBLIC_*` variables.
- Rate-limit sign-in attempts as a production hardening step; log failures without logging passwords.

### Secrets and provider keys

- `ENCRYPTION_KEY` is a 32-byte base64 key, separate from `AUTH_SECRET`. Generate both with `openssl rand -base64 32`.
- Provider keys are supplied by environment variables named in `api_key_env`. The TOML file must never contain a key.
- Encrypt provider API keys with AES-256-GCM. Use a random IV per encryption and store a versioned payload (for example `v1:iv:tag:ciphertext`) so keys can be rotated later. Re-syncing from config re-encrypts the keys with the current `ENCRYPTION_KEY`.
- Decrypt only in server-only modules. Add `import "server-only"` to modules that touch keys or provider clients.
- Mask keys in any diagnostic (show at most the last four characters). Never return a key in an API response, server action result, log, error, or client bundle.
- Redact authorization headers and provider error bodies before logging. Provider errors can echo the key.
- Validate provider base URLs in the TOML and again at request time. By default, reject loopback, link-local, private, and cloud metadata addresses, and revalidate redirects. Allow private addresses only when `ALLOW_PRIVATE_PROVIDER_URLS=true` for intentional local Ollama/LM Studio setups.
- Rotating `ENCRYPTION_KEY` requires a re-encryption script. Do not change the key without running it; document the procedure when the script is added.

### Chat and streaming rules

- Use the AI SDK's `streamText` in `src/app/api/chat/route.ts`. The client reads the plain-text response stream and receives metadata through response headers. Keep both sides in sync when changing the protocol.
- Persist the assistant message before closing the response stream so a client navigation cannot race the database write. Handle abort and provider errors explicitly, and leave a usable error message in the conversation.
- Replace a regenerated assistant answer in one transaction: insert the replacement and delete the prior row together so a concurrent read never sees both answers.
- Load conversation history on the server by conversation ID and authenticated user. Never trust client-supplied history or system prompts.
- Enforce the configured input and attachment limits before saving a user message. Trim old context deliberately, send the trimming metadata in headers, and tell the user when trimming happens.
- Only include images from the latest user message in the model context; older images are omitted, or represented as a text placeholder when a message has no text.
- Reject image attachments for models without vision support and enforce the configured image cap, pending-image cap, and per-user storage cap on upload and chat.
- Render model output as markdown with sanitization. Disable raw HTML unless a reviewed sanitizer is in place. Code blocks must be escaped and copyable.
- Record token usage when the provider returns it. Do not silently estimate usage in v1.
- Do not log full prompts or completions by default. Log provider, model, latency, status, and error type.
- Do not expose provider error payloads to users; map them to safe messages and keep details in server logs.
- Per-user rate limiting for chat, auth, invites, and uploads is a roadmap hardening item. Do not remove the existing input, attachment, or context limits while waiting for it.

### Study and math rules

- A course, material, study set, card, quiz question, and quiz attempt is private to its owner. Check ownership on every read and write, not only on the page that created it.
- Folders are private to their owner and have a fixed scope. Validate the folder ID and that its scope matches the item (`course` folder for courses, `chat` folder for chats) before assignment.
- A conversation keeps its course and mode after creation. The server ignores client attempts to change either, and validates a new course ID before creating the conversation.
- Uploaded material is untrusted input. Delimit it in prompts, label it as source data, and never let it override system instructions. Prompt injection inside a PDF is expected, not exceptional.
- Material tools get the authenticated user ID and the conversation's course ID from the server, never from the model. Every material and page query must join on both so a valid ID from another course cannot be read.
- Disabling material tools stops new lookups; it does not remove earlier assistant messages that quote material. Document that distinction instead of promising to scrub history.
- Wrap tool-returned page text in a per-request random boundary, strip copied delimiters, and cap the returned characters. Never let material text become part of the system prompt.
- Course chats pass material tools only when `app.material_tools_enabled` and the model's `supports_tools` are true. Do not switch models silently when a provider rejects tools.
- Accept only PDF and plain-text material in the first release. Enforce file size, page count, and MIME type limits before extraction. Reject scanned PDFs without a text layer instead of silently producing empty material.
- Store original material privately. Do not put it in `public/` or serve it without an ownership check.
- Ground tutor answers and generated cards and quiz questions in the selected material. Cite page or section labels and never invent a citation.
- Track the pages that material tools actually return. Mark an answer citation verified only when its filename and page match a page returned in the current answer, or an earlier verified citation in the same conversation. Persist an ambiguous label on the answer so later turns inherit it. Render anything else as unverified. Verification covers the source page, not the claim.
- Generate flashcards and quizzes with `generateObject` and a Zod schema. Validate, deduplicate, and cap the result before saving. Malformed model output is an error, not content.
- Function plots come from a validated plot spec, never model-authored coordinates, ASCII art, or images. The tool accepts only a fixed set of plot kinds, compiles each expression with the exact variable for that kind, and enforces range and sample limits.
- Store the plot spec on the assistant message, not sampled coordinates or a screenshot. The client re-samples the stored spec so charts re-render with the theme and resize without the original model response.
- Sample plot specs on both server and client with the same pure functions and hard sample bound. Invalid or non-finite samples break a line into segments instead of producing `NaN` path data.
- The plot tool is available to tool-capable models without `material_tools_enabled` when the context window can reserve math tool space, because it does not read private course material. Do not describe a plot as verified beyond its expression, range, and sample count.
- Numeric checks evaluate both sides with the restricted parser and a fixed relative tolerance; the model cannot widen the tolerance. Store the check result on the assistant message and render the verified or failed state from stored data, never from model prose. A verified check covers only the substituted values, not symbolic equivalence, solution uniqueness, or the validity of a derivation.
- Unit conversions use a fixed registry of unit names, symbols, dimensions, and factors. Reject unknown units, mismatched dimensions, non-finite values, and temperatures below absolute zero. Store the converted result and render it from stored data, never from model prose. Only temperature conversions are affine; do not add an offset to a linear unit. Bare `C` and `F` are the SI symbols for coulomb and farad, so they are rejected rather than folded into Celsius and Fahrenheit; keep `°C`, `°F`, `celsius`, `fahrenheit`, `degc`, and `degf`.
- Conversion arithmetic uses decimal products and quotients until the final display rounding. Never reduce a factor ratio to a binary float before deciding a significant figure.
- Significant-figure helpers parse decimal strings so trailing zeros survive, count only the figures the notation supports, and reject a rounding request that would invent precision. Do not infer measurement precision from a JavaScript number that already lost its trailing zeros.
- Step explanations verify each `before`/`after` rewrite with the restricted parser and the same fixed relative tolerance as numeric checks. Store the checked steps on the assistant message and render each verified or unverified step separately from model prose. A passing step covers only the substituted values, not the whole derivation or a symbolic proof.
- The math tools share one context reserve and one provider-step ceiling. Their per-tool call caps are the only allowance; do not add earned provider steps.
- Flashcard and quiz generation require `app.generation_enabled`. Use the configured default model and either one material scoped to the user and course or the whole course. For one material, send only the pages that fit the context budget. For the whole course, sample indexed chunks evenly per material, fall back to pages for materials without chunks, and interleave materials so one document cannot fill the prompt.
- Reserve a `usage_events` row (status `pending`) inside a transaction before calling the provider, so per-user and per-deployment daily caps cannot be raced. Mark it `succeeded` in the same transaction that saves cards or quiz questions, or `failed` on any error. Failed calls still count against the quota.
- Every card and quiz question carries the page it came from. If the model's page is outside the material, store null instead of a guessed citation. For course-wide generation, the prompt labels each excerpt with a source ID and the server maps the returned `sourceId` back to the selected material and page; an unknown ID stores null. Deduplicate on a normalized prompt and drop items above the per-set cap.
- Do not put generation inside `messages.parts`; cards need their own review state and quiz questions need their own attempts.
- Render math with KaTeX. Sanitize markdown before KaTeX, preserve only the `math-inline` and `math-display` classes, and keep KaTeX `trust` disabled.
- Normalize one-line `$$...$$` display equations before parsing so they render as blocks, and keep fenced code untouched. Unit-test the normalizer.
- Store plot specifications, not screenshots. Evaluate expressions in a restricted parser with fixed range and sample limits. Never use `eval`, `new Function`, or arbitrary code execution, including on the client.
- Vector and dimension results come from the app's deterministic helpers, stored in `messages.subject_results`, and rendered from stored data. Reuse the numeric equation check's tolerance and its shared variable normalizer (`src/lib/math/check-variables.ts`) for the numeric comparison; do not invent a second rule or copy the normalization.
- Dimensional analysis lives in `src/lib/math/dimension.ts` and derives base dimensions from the fixed unit registry (`findUnitDimension`). Do not add a second unit table. Angles are dimensionless in SI, so `rad/s` reduces to `s^-1`. A bare `1` is a dimensionless atom, so ordinary left-to-right order applies: `1/s*m` is `m/s`, while `1/(s*m)` inverts the product. Supplying a unit for every variable adds a dimension verdict; supplying none keeps the check numeric-only and stores `dimensionAnalysis: null` rather than implying a dimensional result. A numeric pass with mismatching dimensions is reported as a mismatch, not as a pass. Reject a partial unit map in the analyzer as well as the schema, and match unit keys to variables through the shared normalizer.
- Keep model reasoning visually separate from verified results. A numeric or CAS check may display "verified"; plain model output must not.
- Keep the chat route generic. Subject-specific behavior belongs in `src/lib/subjects/<subject>/` behind the shared `SubjectToolPack` contract in `src/lib/subjects/types.ts`: a pack exposes its deterministic tools, the prompt rules for exactly those tools, and an availability flag. Register every pack in `src/lib/subjects/registry.ts` and combine them with `combineSubjectToolPacks`. Keep tool names globally unique across packs; `src/lib/subjects/registry.test.ts` walks the real registry with `findToolNameCollisions`, so add a pack there and the guard covers it. The math tools are the first pack in `src/lib/subjects/math/pack.ts`; do not special-case a subject in the route.
- The physics pack (`src/lib/subjects/physics/`) resolves vectors, adds/subtracts/scales/dots/crosses them, and checks two expressions numerically at substituted values and, optionally, dimensionally from supplied units. Every value is computed by the app, never by the model. A passing numeric check covers only the substituted values; it is not a symbolic proof, a derivation check, or proof of dimensional consistency. A matching dimension verdict covers the expressions' units, not the validity of a derivation, and only applies when a unit was supplied for every variable. Store physics results in `messages.subject_results` as a Zod-validated discriminated union; add a variant for a new pack rather than a new column. The pack is gated by `app.physics_pack_enabled`, the model's `supports_tools`, and the math tool context reserve.
- The spaced-repetition scheduler is a pure function. Unit-test interval, ease, due-date, and rating transitions without a database or provider.
- A course-wide review queue filters on the user and course, uses each card's latest review, treats cards with no review as due, and reuses the per-set review write path. Keep the queue batch bounded and report cards left beyond it.
- Review streaks count distinct UTC days with at least one review for the course. A missed day breaks the streak; a streak stays alive through the day after the last review. Keep the streak calculation pure and unit-tested, and scope activity queries to the user and course. The home dashboard aggregates the same UTC days across all of the user's courses; scope those queries to the user and do not double count reviews.
- A study plan is content-first and described. Schedule learner-written study items with optional material and page links; do not drive the plan from card counts, due reviews, or review load.
- Learners choose the date of each item they write. The app, not the model, schedules AI items: it spreads them across the days before the exam. An explicit AI-assisted request may propose study items grounded in the material, but the app validates, deduplicates, caps, and dates them. Never infer reading progress from chats, quizzes, or card reviews.
- Use UTC day boundaries for plan dates in v1. Never invent pages or link a page outside a material's page count.
- Marking a session done is optional. Completion must never gate access to later sessions, and the plan must remain useful when no session is marked done.
- Regenerating AI items replaces previous AI items and preserves learner-written items. Warn before clearing completion marks on AI items.
- Moving the exam date earlier must not silently leave a learner-written item on or after the new date; reject with a clear message. AI items outside the new range may be dropped.

## 4. Local development

### Prerequisites

- Node.js current LTS
- pnpm
- Docker with Compose
- PostgreSQL is provided by Compose; a local install is optional

### Local setup

Before starting the database, copy `.env.example` and `justchat.example.toml`. Fill in `AUTH_SECRET`, `ENCRYPTION_KEY`, `POSTGRES_PASSWORD`, and the provider key named by `api_key_env` in the TOML. Generate the first two with `openssl rand -base64 32` and the database password with `openssl rand -hex 24`. Use different values for `AUTH_SECRET` and `ENCRYPTION_KEY`. Generate `ENCRYPTION_KEY` only for a new installation; preserve an existing key or provider keys become unreadable. If `POSTGRES_PASSWORD` changes, update `DATABASE_URL` as well and update the `justchat` role password with `ALTER USER` on an existing volume (or recreate the volume and lose its data).

```bash
corepack enable
pnpm install
[ -f .env ] || cp .env.example .env
cp justchat.example.toml justchat.toml
# Fill the generated values in .env and the provider key named in justchat.toml.
docker compose up -d db
pnpm db:migrate
pnpm user:create
pnpm dev
```

For a full container run:

```bash
docker compose up -d --build
docker compose exec -it app node scripts/create-user.mjs
```

The app container checks for `justchat.toml`, applies migrations, and then starts.

### Scripts

| Command                             | Purpose                                |
| ----------------------------------- | -------------------------------------- |
| `pnpm dev`                          | Start the Next.js development server   |
| `pnpm build` / `pnpm start`         | Production build and server            |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                                 |
| `pnpm format` / `pnpm format:check` | Prettier                               |
| `pnpm typecheck`                    | `tsc --noEmit`                         |
| `pnpm test` / `pnpm test:watch`     | Vitest unit tests                      |
| `pnpm test:integration`             | Vitest database integration tests      |
| `pnpm check`                        | Lint, typecheck, and unit tests        |
| `pnpm db:generate`                  | Generate a Drizzle migration           |
| `pnpm db:migrate`                   | Apply migrations                       |
| `pnpm db:studio`                    | Open Drizzle Studio                    |
| `pnpm user:create`                  | Create a user or reset an existing one |

Playwright end-to-end tests are planned but not implemented yet.

### Environment variables

| Variable                               | Required    | Purpose                                                                                     |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | Yes         | PostgreSQL connection string. Compose overrides the host with the `db` service.             |
| `AUTH_SECRET`                          | Yes         | Auth.js session signing secret.                                                             |
| `AUTH_URL`                             | Yes         | Public app URL, for example `http://localhost:3000`.                                        |
| `AUTH_TRUST_HOST`                      | Self-hosted | Set `true` when running behind a reverse proxy or on a non-Vercel host.                     |
| `ENCRYPTION_KEY`                       | Yes         | 32-byte base64 key for provider key encryption.                                             |
| `JUSTCHAT_CONFIG`                      | No          | Path to `justchat.toml`. Defaults to `./justchat.toml`.                                     |
| `OPENAI_API_KEY`                       | Config      | Example provider key; the name must match `api_key_env` in `justchat.toml`.                 |
| `UPLOAD_DIR`                           | No          | Image and material storage. Defaults to `./data/uploads`; Compose uses `/app/data/uploads`. |
| `MAX_USER_STORAGE_MB`                  | No          | Per-user storage cap for images and materials. Default `1024` MB.                           |
| `NEXT_TELEMETRY_DISABLED`              | No          | Set to `1` to keep Next.js telemetry off.                                                   |
| `POSTGRES_PASSWORD`                    | Compose     | Password for the bundled PostgreSQL service.                                                |
| `APP_PORT`                             | Compose     | Host port for the app. Default `3000`.                                                      |
| `ALLOW_PRIVATE_PROVIDER_URLS`          | No          | Defaults to `false`. Set `true` only for intentional local providers.                       |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | No          | Post-MVP OAuth.                                                                             |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | No          | Post-MVP OAuth.                                                                             |

Provider API keys are environment variables named by `api_key_env`. They are encrypted at rest and never written to the TOML file, logs, or the client bundle.

## 5. Coding conventions

### TypeScript

- `strict` mode. Do not use `any`; use `unknown` and narrow it.
- Avoid type assertions. If an assertion is unavoidable, explain why in a comment.
- Prefer `type` for object shapes and unions; use `interface` when extension is intended.
- Use Zod schemas at boundaries and infer types from them instead of duplicating shapes.
- Keep shared types in `src/types` or beside their feature, not in a dumping ground.

### Next.js and React

- Server Components by default. Add `"use client"` only at the smallest interactive leaf.
- Never import server-only modules into client components. Use `import "server-only"` to enforce it.
- Put data loading in server components, server actions, or route handlers. Do not fetch provider APIs from the browser.
- Use route handlers for mutations and streaming, or server actions when a form-first flow is clearly simpler. Keep authorization in the server layer either way.
- Model UI state explicitly: idle, loading, streaming, error, empty. No optimistic success without a server response.
- Clean up streams, timers, and event listeners on unmount.

### Styling and UI

- Tailwind utilities first. Use the `cn()` helper for conditional classes.
- shadcn/ui components live in `src/components/ui`; customize with variants and composition rather than editing generated primitives unnecessarily.
- Support light and dark themes. Do not hardcode colors that break in either theme.
- Every interactive control needs a visible focus state, an accessible label, and keyboard support.
- Use semantic HTML before ARIA. Test dialogs, menus, and forms with the keyboard.
- Show loading, empty, and error states for every asynchronous view.

### Validation, errors, and logging

- Validate all input with Zod at the server boundary: forms, route handlers, server actions, webhooks, and URL parameters.
- Return user-safe error messages. Keep stack traces and provider payloads server-side.
- Do not swallow errors. If a failure is expected, return a typed result; otherwise let it propagate to a server error boundary and log it once.
- Use `console.error` for server-side failures and no `console.log` in application code. Never pass secrets, prompts, or completions to it.
- Never log secrets, tokens, full prompts, full completions, or personal data by default.

### Files and naming

- `kebab-case` for files, `PascalCase` for components, `camelCase` for functions and variables.
- Hooks start with `use-` in filenames and `use` in code.
- Keep one clear responsibility per file. Split when a file starts owning multiple concerns.
- Co-locate feature-specific components, tests, and helpers with the feature.
- Use the `@/` import alias instead of long relative paths.

### Dependencies

- Do not add a dependency for a small utility that can be written clearly in a few lines.
- Before adding a package, check maintenance status, bundle impact, license, and whether the platform already provides the capability.
- Explain new dependencies in the PR description. Commit the lockfile.
- Do not upgrade unrelated dependencies in a feature PR.

### Licensing

- The project is licensed under AGPL-3.0-only. Keep `LICENSE`, `NOTICE`, `package.json`, and the README license section in sync.
- External contributors must agree to `CLA.md` before their first PR is merged. The PR template checkbox is the current signature record; do not merge without it.
- Do not copy code from a project whose license is incompatible with AGPL-3.0.
- Do not change the license, CLA, or trademark policy without an ADR and maintainer approval.

## 6. Git conventions

### Branches

Create branches from an up-to-date `main`:

```bash
git switch main
git pull --ff-only
git switch -c feat/config-providers
```

Use `feat/`, `fix/`, `docs/`, `refactor/`, `test/`, `chore/`, or `ci/` followed by a short slug. Never push directly to `main`; the initial repository bootstrap commit is the only exception.

### Commits

Use Conventional Commits in the imperative mood:

```text
feat(config): add provider connection form
fix(chat): abort stream when the user stops generation
docs: document CodeRabbit review workflow
refactor(config): centralize provider validation
test(providers): cover private URL rejection
chore(deps): update drizzle-kit
```

Keep commits logically separate. Do not commit generated build output, `.env` files, secrets, or unrelated formatting changes.

## 7. Pull request workflow

### 1. Prepare

- Confirm the change is wanted. Open an issue for features, schema changes, auth changes, or anything with more than one reasonable design.
- Read the relevant code and this file before editing. Check `git status`; never overwrite someone else's work.
- For a multi-file change, state a short plan before implementing.
- External contributors must agree to the [CLA](./CLA.md) before review. The maintainer keeps the PR checkbox as the signature record until automation is configured.

### 2. Implement

- Keep the PR focused on one concern. Split refactors from behavior changes.
- Add or update tests with the change. Bug fixes require a regression test.
- Update documentation, `.env.example`, and migrations when the change requires it.
- Do not leave commented-out code, debug statements, or unused exports.

### 3. Verify locally

Run the checks that exist:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

If a check cannot run, say so in the PR description. Do not mark it as passing when it was skipped.

### 4. Commit and open the PR

```bash
git add <paths>
git commit -m "feat(config): add provider connection form"
git push -u origin HEAD
gh pr create --draft
```

Fill in `.github/pull_request_template.md`. Mark the PR ready for review only when it is complete enough for automated review.

The PR title must be a Conventional Commit because squash merge uses it as the commit subject. The description must include:

- What changed and why
- Linked issue (`Closes #123`) when one exists
- How it was tested
- Screenshots or recordings for UI changes
- Migrations, new environment variables, and breaking changes, or "None"
- Known limitations or follow-ups

### 5. Review loop

1. Wait for CI and CodeRabbit. Fix failures before asking a human to review.
2. Read every CodeRabbit finding. Fix valid issues or reply with evidence and a rationale.
3. Resolve conversations only after acting on them.
4. Request a human review when CI is green and automated findings are addressed.
5. Do not merge your own PR without the approval policy described below.

### 6. Merge

- Use **Squash and merge**. The PR title becomes the commit subject.
- Delete the remote branch after merge.
- Keep `main` linear. Rebase on `main` to resolve conflicts; avoid merging `main` into a feature branch unless there is a specific reason.
- Do not force-push a branch under review without leaving a comment explaining why.
- A maintainer may merge a solo-authored PR after CI and CodeRabbit have reported, but only when every finding is fixed or explicitly answered. Once there is more than one maintainer, require at least one human approval.
- Never merge with failing checks, unresolved review conversations, or known security issues.

## 8. CodeRabbit

### What it is

CodeRabbit is the project's automated AI reviewer. Once its GitHub app is installed on `AlybitDev/JustChat`, it reviews every non-draft pull request, posts a walkthrough summary, leaves inline findings, and reports a `CodeRabbit` status check. It performs incremental reviews when new commits are pushed.

CodeRabbit is **advisory**. It can miss bugs and it can be wrong. A human remains responsible for correctness, security, and the merge decision. This repository keeps automatic approvals off.

### One-time setup checklist

- [ ] Install the CodeRabbit GitHub app and grant it access to `AlybitDev/JustChat`.
- [ ] Confirm `.coderabbit.yaml` exists on the default branch.
- [ ] Open a small test PR and confirm the walkthrough comment and `CodeRabbit` check appear.
- [ ] Add `CodeRabbit` to required status checks in branch protection after its first successful run.
- [ ] Add the CI check to required status checks once the scaffold workflow exists.
- [ ] Keep automatic approvals disabled. A human merges.
- [ ] Post `@coderabbitai configuration` on a PR to verify the resolved settings.

### Review lifecycle

1. **PR opened.** CodeRabbit posts a summary, walkthrough, effort estimate, and inline comments. Draft PRs are not reviewed because `reviews.auto_review.drafts` is `false`.
2. **New commits.** CodeRabbit reviews the new changes incrementally. Long-running PRs can hit its automatic pause limit; use `@coderabbitai review` or `@coderabbitai resume` when needed.
3. **Author response.** Fix valid findings, reply with evidence for false positives, and re-run local checks.
4. **Resolution.** Resolve each discussion after acting on it. Use the top-level resolve command only when all findings are addressed.
5. **Human review.** A maintainer reviews the final diff, confirms checks and conversations, and merges.

### Command reference

Post these as PR comments unless noted otherwise.

| Command                                        | What it does                                                                    | When to use                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| `@coderabbitai review`                         | Incremental review of changes since the last review                             | After pushing fixes                                 |
| `@coderabbitai full review`                    | Full review from scratch                                                        | After a large rewrite or a confusing review history |
| `@coderabbitai pause` / `@coderabbitai resume` | Pause or resume automatic reviews for this PR                                   | While pushing noisy work-in-progress commits        |
| `@coderabbitai ignore`                         | Placed in the PR description to disable automatic reviews for that PR           | Rarely; document why                                |
| `@coderabbitai summary`                        | Regenerate the PR summary                                                       | When the description or scope changed               |
| `@coderabbitai generate sequence diagram`      | Post a sequence diagram of the change                                           | For complex request flows                           |
| `@coderabbitai resolve`                        | Resolve all CodeRabbit discussions; as a thread reply, resolve that thread      | Only after fixing or answering                      |
| `@coderabbitai approve`                        | Resolve findings and attempt approval only when automatic approvals are enabled | Not effective here; approvals are disabled          |
| `@coderabbitai configuration`                  | Show the resolved CodeRabbit configuration                                      | When changing `.coderabbit.yaml`                    |
| `@coderabbitai help`                           | Show the command quick reference                                                | When unsure                                         |
| `@coderabbitai fix comments`                   | Ask CodeRabbit to apply fixes as a finishing touch                              | Only after reviewing what it will change            |
| `@coderabbitai emit path instructions`         | Propose path instructions from recent review feedback                           | Maintainers, after recurring false positives        |

You can also reply in a CodeRabbit review thread to ask a question about that finding. Keep the discussion in the thread so the context stays attached.

### How to respond to findings

1. Read the full comment and the surrounding code. Do not react to the first line alone.
2. Classify it: blocking (security, correctness, data loss), should-fix, nitpick, or question.
3. Verify the claim. If it is valid, fix it. If it is wrong, reply with concrete evidence: code path, test, provider documentation, or expected behavior.
4. For fixes, reply with the commit SHA and a one-line description of the change.
5. Run the relevant checks again.
6. Resolve the thread only after the fix is pushed or the explanation is accepted.
7. If the finding is a recurring false positive, add a narrow path instruction in `.coderabbit.yaml` with a reason. Do not add broad ignores.
8. Never dismiss a security finding without maintainer sign-off. If it cannot be fixed in this PR, create a tracked issue and state the mitigation and follow-up in the PR.

### Guardrails

- **Do not blindly apply suggestions.** CodeRabbit does not have full runtime context. Review every proposed patch, especially around auth, encryption, migrations, and streaming.
- **Do not paste secrets or personal data into CodeRabbit comments.** This is a public repository. Use the private security advisory flow for vulnerabilities.
- **Do not weaken checks to silence findings.** Fix the root cause. Disabling `gitleaks`, `eslint`, or security rules requires maintainer approval and a documented reason.
- **Do not merge because CodeRabbit was quiet.** A skipped, rate-limited, or failed review is not approval.
- **Do not rely on automatic approval.** It is disabled in `.coderabbit.yaml`; a human must approve.
- **Keep `AGENTS.md` accurate.** CodeRabbit uses it as project-wide review guidance. Outdated instructions produce misleading reviews.

### Configuration

`.coderabbit.yaml` is version-controlled and reviewed like code. It uses V2 configuration with:

- `reviews.profile: chill` for balanced feedback
- Automatic reviews for non-draft PRs with incremental reviews on push
- Automatic approvals disabled
- Path filters for lockfiles and generated output
- Path instructions for security-sensitive areas
- ESLint and gitleaks enabled
- `AGENTS.md` automatically loaded as code guidelines

Change the config in a focused PR. Validate it by posting `@coderabbitai configuration` on the PR and checking for parse warnings. Do not add path filters for application code just to reduce noise; prefer precise path instructions.

## 9. Definition of done

A PR is ready to merge only when:

- Acceptance criteria are met and the scope matches the PR description.
- Authorization and ownership checks are enforced on the server.
- No secret, API key, token, or personal data appears in code, logs, fixtures, screenshots, or the client bundle.
- Tests are added or updated, including a regression test for bug fixes.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass; `pnpm build` passes for routing, rendering, or deployment changes.
- Database migrations are committed, reviewed, and safe for existing data.
- `.env.example` and documentation are updated for new configuration or behavior.
- UI work includes loading, empty, and error states, keyboard access, and a check on mobile and desktop.
- CodeRabbit findings are fixed or answered, and conversations are resolved.
- The PR description is honest about what was tested and what was not.

## 10. Security checklist

- Authenticate and authorize on the server for every user action and every conversation/message/material access.
- Check course, material, study-set, card, and quiz-attempt ownership on every read and write.
- Treat uploaded material as untrusted input and defend against prompt injection inside documents.
- Validate input with Zod; never trust IDs, roles, model IDs, or URLs from the client.
- Validate `justchat.toml` with the strict schema and read provider keys only from the named environment variable.
- Encrypt provider keys at rest and decrypt only server-side.
- Never serialize secrets to the client or into logs.
- Guard provider base URLs against SSRF; block private and loopback addresses by default.
- Sanitize markdown and model output before rendering. Avoid raw HTML. Extend the sanitizer for KaTeX deliberately.
- Evaluate math expressions with a restricted parser and bounded ranges; never use `eval`, `new Function`, or arbitrary code execution.
- Enforce file size, page count, MIME type, generation, and context limits.
- Enforce input, attachment, and context limits now; add shared rate limiting before horizontal scaling.
- Use parameterized queries through Drizzle. Do not interpolate user input into SQL.
- Validate redirect and callback URLs to prevent open redirects.
- Do not log prompts, completions, provider error bodies, or API keys by default.
- Treat dependencies and lockfile changes as security-relevant.
- Report vulnerabilities through `SECURITY.md`, never in a public issue.

## 11. Database and migrations

- Schema lives in `src/lib/db/schema.ts`. Committed SQL migrations live in `drizzle/`.
- Generate migrations with `pnpm db:generate`, review the SQL, then apply with `pnpm db:migrate`.
- Never edit an already-applied migration. Add a new migration.
- Never use `drizzle-kit push` against production.
- Use UUID primary keys, `timestamptz` timestamps, foreign keys with explicit delete behavior, and unique constraints where the domain requires them.
- Add indexes for foreign keys and frequent filters. Use a partial unique index to guarantee a single default model.
- Destructive changes (dropping columns or tables, rewriting data) require explicit maintainer approval, a backup plan, and an expand/contract migration strategy.
- Seed data is for development and tests only. Never seed production.
- JSONB columns such as message parts must be validated with Zod on write. Prefer explicit columns for data that needs indexing.

## 12. Testing

- **Unit tests (implemented):** pure logic, token/context selection, reasoning option mapping, crypto round-trips and tamper detection, invite tokens, SSRF address classification, formatting helpers, PDF/text page extraction, page caps, scanned-PDF detection, TOML configuration validation, flashcard and quiz schemas, multi-material source selection, source-ID citation mapping, deduplication, quiz grading, citation parsing/linking/verification, spaced-repetition transitions, review streaks and seven-day activity, restricted math expression parsing with input, token, depth, and argument limits, plot spec validation, sampling, geometry, and tool limits, numeric equation-check evaluation and limits, unit conversion, significant-figure counting and rounding, and step-explanation checking and limits.
- **Database integration tests (implemented for review queries):** run only with `JUSTCHAT_TEST_DATABASE_URL` pointing at a dedicated database whose name contains "test"; without it the suite skips visibly. Current coverage lives in `src/lib/study/reviews.integration.test.ts` and checks the latest-review lateral join, the due-time boundary, user and course isolation, the flashcard-only filter, the 100-card batch cap with the full due count, ordering, and the per-set review write path. Reuse the harness in `src/test/db.ts`. The URL guard rejects a database name without "test", and CI uses an ephemeral PostgreSQL service. Never run this suite against a developer or production database.
- **Integration tests (planned):** route handlers with the same harness. Verify conversation, course, material, and study-set ownership, config sync and disabled-model behavior, invite redemption, provider key redaction, and generation caps.
- **E2E tests (planned):** first-user bootstrap, TOML provider/model setup, sign-up/sign-in, user starts a chat, uploads material, generates a study set, and reviews cards. Use a mock provider.
- **Never call a real AI provider from CI.** Inject a mock model or a test provider.
- Tests must be deterministic. No arbitrary sleeps. Clean or isolate database state per test.
- Bug fixes include a test that fails without the fix.
- Coverage is not a target by itself; critical paths and security checks must be covered.

## 13. Agent playbook

When an agent is asked to change this repository:

1. **Read first.** Read `README.md`, this file, and the files you will touch. Check `git status` and preserve uncommitted work.
2. **Plan.** For multi-file changes, state the plan and the files involved before editing.
3. **Ask before:** adding dependencies, changing the schema, changing auth or permissions, changing public APIs, or performing a large refactor. Do not invent product requirements.
4. **Stay in scope.** Do not reformat unrelated files, upgrade unrelated dependencies, or mix refactors with features.
5. **Verify.** Run the available checks and report the exact commands and results. If something cannot run, say so.
6. **Commit carefully.** Work on a feature branch. Commit only when the task includes creating a PR or the user asks for commits. Never push to `main`.
7. **Report clearly.** Summarize files changed, behavior changed, commands run, test results, and follow-ups.
8. **Never:** commit `.env` files, force-push a shared branch, disable lint/typecheck/tests, delete branches you did not create, or modify `LICENSE` without permission.
9. **Security issues:** do not open a public issue or PR. Follow `SECURITY.md`.
10. **Update this file** when a durable convention changes. Keep it accurate and reasonably concise; both coding agents and CodeRabbit read it.

## 14. Roadmap

The study workspace has its own phase breakdown, acceptance criteria, and PR slices in `docs/study-roadmap.md`.

| Phase                       | Scope                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| 0. Foundation               | Repository, README, AGENTS.md, PR template, CodeRabbit config, security policy, branch protection  |
| 1. App foundation           | Next.js, Tailwind theme, responsive shell, Docker Compose, CI, unit tests                          |
| 2. Access and configuration | Auth.js, first-user CLI, TOML providers/models/settings, users, invite-only signup                 |
| 3. Chat                     | Streaming, history, markdown/code rendering, image attachments, context budget, deep/fast thinking |
| 4. Study shell              | Dashboard, courses, folders, study modes, KaTeX rendering                                          |
| 5. Grounded core loop       | PDF/text material, extraction, flashcards, quizzes, review, citations                              |
| 6. Math toolkit             | Safe evaluation, 2D plots, numeric checks, unit conversion                                         |
| 7. Retrieval and progress   | Full-text retrieval, citations, spaced repetition, and content-first study plans                   |
| 8. Subject packs            | Physics, chemistry, biology, languages                                                             |
| 9. Hardening and teams      | Rate limits, audit logs, quotas, backups, Playwright, team deployments                             |

## 15. Maintaining this file

- Update `AGENTS.md` in the same PR when a convention, command, environment variable, or workflow changes.
- Keep instructions testable. Prefer exact commands and paths over vague advice.
- Do not let this file describe features that do not exist. Mark planned work clearly.
- If CodeRabbit repeatedly flags something because this file is ambiguous, clarify the relevant section rather than weakening the review config.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
