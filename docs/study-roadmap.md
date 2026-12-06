# Study workspace roadmap

This document turns [ADR 0002](adr/0002-study-workspace.md) into shippable phases. It is a plan, not a claim: unchecked items are not implemented. Update it when a phase lands.

## Principles

- **One loop first:** course -> material -> study set -> review -> progress. Do not start a later phase before the core loop works end to end.
- **Math first:** mathematics is the first subject because formulas are renderable, graphs are valuable, and correctness is checkable.
- **Grounded:** answers and generated cards must come from the learner's material and cite it.
- **Deterministic where possible:** plots, unit conversions, equation checks, and card schemas are verified by code, not trusted from model text.
- **Small PRs:** every slice below should be reviewable on its own and keep the chat foundation working.

## Phase 0 — Decisions

- [x] Record the study direction in ADR 0002.
- [x] Choose a math-first vertical slice.
- [x] Require PDF/text grounding in the first study release.
- [x] Keep user ownership for the study MVP; defer organizations/workspaces.
- [x] Confirm the KaTeX dependencies before Phase 1.
- [x] Confirm the PDF-extraction dependency before Phase 2.
- [x] Add the `usage_events` ledger in the same PR as the first generation endpoint.

## Phase 1 — Study shell and math rendering

**Status:** Shipped.

**Goal:** a course-shaped app with readable math, without changing chat behavior.

### Deliverables

- [x] KaTeX rendering for inline and block math in the markdown renderer.
- [x] A sanitizer schema that allows KaTeX output but still blocks raw HTML.
- [x] `courses` table with owner, name, description, and timestamps.
- [x] Nullable `conversations.course_id` and a `conversations.mode` enum (`tutor`, `explain`, `quiz`, `summarize`).
- [x] Dashboard at `/` with recent courses and recent chats.
- [x] New-chat entry at `/new`, so the dashboard can own `/` without a route conflict.
- [x] Course page with rename, delete, and course-scoped conversation creation.
- [x] Sidebar grouped as courses first, recent chats second.
- [x] Mode-specific system prompts that still obey the "no invented abilities" rule.

### Acceptance criteria

- [x] Existing conversations, messages, and attachments still load after the migration.
- [x] Guests redirect to `/sign-in`; members see the dashboard.
- [x] Inline and block math render correctly in light and dark themes.
- [x] Course ownership is checked on every read and write.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass.

### PR slices

1. [x] `feat(math): render KaTeX in markdown`
2. [x] `feat(study): add courses and course-scoped conversations`
3. [x] `feat(study): add the study dashboard and course pages`
4. [x] `feat(study): add conversation study modes`

## Phase 1.5 — Folders and organization

**Status:** Shipped.

**Goal:** group related courses and chats in separate, one-level folders.

### Deliverables

- [x] `folders` table with `scope` (`course` or `chat`) and nullable `folder_id` on courses and conversations.
- [x] Course folders displayed under Courses; chat folders displayed under Chats.
- [x] Folder pages list courses for course folders and chats for chat folders.
- [x] Create, rename, and delete folders. Deleting a folder leaves its items unfiled.
- [x] Move courses only to course folders; move chats only to chat folders.
- [x] Course chats can also be moved into chat folders; course membership is independent.
- [x] Deleting a course keeps its chats and their chat-folder membership.

### Acceptance criteria

- [x] Folder IDs and scopes are validated against the authenticated user before assignment.
- [x] A course cannot be assigned to a chat folder, and a chat cannot be assigned to a course folder.
- [x] A second user receives 404 for another user's folder page and folder API.
- [x] Moving a chat into a chat folder is independent of its course membership.
- [x] Deleting a folder keeps its courses and chats.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass.

### PR slices

1. [x] `feat(folders): add folders and move actions`
2. [x] `feat(folders): add the folder page and sidebar grouping`

## Phase 2 — Grounded core loop

**Goal:** upload material, generate a study set, and review it.

**Status:** Complete. Material upload, page-aware extraction, course-scoped material tools, material-scoped flashcard and quiz generation, per-set flashcard review, and verified tutor citations shipped.

### Deliverables

- [x] `materials` table, private PDF/text storage, and page-aware extraction.
- [x] Course-scoped tool calls to list materials, search excerpts, and read a page.
- [x] Upload limits for file type, size, and page count; reject scanned PDFs with no text layer.
- [x] `study_sets`, `cards`, `card_reviews`, and `usage_events` tables.
- [x] `quiz_questions` and `quiz_attempts` tables.
- [x] Generation route using `generateObject` with Zod schemas for flashcards.
- [x] Quiz generation with a Zod schema, server-side grading, and saved attempts.
- [x] Card deduplication and per-set, per-user, per-day, and per-deployment caps.
- [x] Review UI with reveal, again/hard/good/easy ratings, and a due count.
- [x] Citation rendering on generated cards.
- [x] Citation rendering and source verification for tutor answers.

### Acceptance criteria

- [x] A learner can upload a PDF under the cap, generate a 20-card set, and read it back.
- [x] The tutor can list the course's materials, search excerpts, and read a page, with citations.
- [x] Oversized files, unsupported types, and scanned PDFs fail with safe messages.
- [x] Malformed model output is rejected and never saved.
- [x] Material, study-set, and card ownership is enforced server-side.
- [x] A learner can review a set, rate each card, and see the due count change.
- [x] Generation caps (per set, per user, per day, and per deployment) are enforced before the provider call.
- [x] Tests cover extraction, schemas, deduplication, context selection, cap limits, scheduler transitions, and quiz grading.
- [x] A rating can only be saved for a card in the authenticated user's own set and course.
- [x] A quiz attempt is graded and scoped to the authenticated user's own quiz and course.
- [x] Tutor citations are rendered as source chips and marked verified only when the cited page was retrieved in the current answer or an earlier verified citation.

### PR slices

1. [x] `feat(materials): add private PDF/text upload and extraction`
2. [x] `feat(study): add course material search and page tools`
3. [x] `feat(study): add flashcard generation, persistence, and usage accounting`
4. [x] `feat(study): add the flashcard review UI`
5. [x] `feat(study): add quiz generation and attempts`
6. [x] `feat(study): cite material pages in tutor answers`

## Phase 3 — Math toolkit

**Goal:** make JustChat genuinely useful for math practice, not just math text.

**Status:** Shipped. The safe expression evaluator, deterministic function plots, numeric equation checks, unit conversion with significant-figure helpers, and step-by-step explanations are in place.

### Deliverables

- [x] A restricted expression parser with input, range, and sample limits.
- [x] A `plot_function` tool that returns a plot specification, not an image.
- [x] A plot renderer for `y = f(x)`, parametric, polar, and scatter plots.
- [x] Plot cards in chat that re-render with the theme and can be expanded.
- [x] Numeric checks for equations and solutions, with a visible verified/unverified state.
- [x] Unit conversion and significant-figure helpers.
- [x] Step-by-step explanations that separate model reasoning from verified steps.

### Acceptance criteria

- [x] The model cannot execute arbitrary code or choose unbounded sample counts.
- [x] Invalid expressions return a safe error instead of crashing the stream.
- [x] A plot spec can be stored, reloaded, and re-rendered without the original model response.
- [x] Verified results are visually distinct from unverified reasoning.
- [x] Unit conversions reject unknown units, mismatched dimensions, non-finite values, and temperatures below absolute zero.
- [x] Significant-figure helpers preserve trailing zeros from strings and reject rounding that would invent precision.
- [x] Step explanations check each rewrite with the restricted evaluator, store the per-step result, and keep failed steps visible as unverified.
- [x] Unit tests cover parsing, limits, sampling, conversion, rounding, step checking, and error cases.

### PR slices

1. [x] `feat(math): add the safe expression evaluator`
2. [x] `feat(math): add function plots and plot specs`
3. [x] `feat(math): add numeric equation checks`
4. [x] `feat(math): add unit conversion and significant figures`
5. [x] `feat(math): add step-by-step explanations`

## Phase 4 — Retrieval and citations

**Goal:** study from a library, not one document at a time.

**Status:** Complete. Page-aware chunks, ranked Postgres full-text retrieval, course-wide generation with per-item citations, and the single-material fallback shipped.

- [x] Chunk extracted material with page and section metadata.
- [x] Add Postgres full-text search over chunks; do not add embeddings or pgvector until retrieval quality is measured.
- [x] Retrieve the most relevant chunks for a question and cite them.
- [x] Show citations in tutor answers and generated cards.
- [x] Keep the single-document in-context path as a fallback for small materials.
- [x] Generate flashcards and quizzes from multiple materials with per-item citations.

### PR slices

1. [x] `feat(study): chunk course materials with page and section metadata`
2. [x] `feat(study): rank course material search with full-text chunks`
3. [x] `feat(study): ground course-wide flashcards and quizzes in retrieved chunks`

## Phase 5 — Scheduling and progress

**Goal:** turn review into a habit.

**Status:** Complete. The scheduler, course-wide due queue, streaks, seven-day activity, dashboard-wide study activity, and content-first study plans shipped.

- [x] A pure, unit-tested spaced-repetition scheduler (SM-2 style; shipped with the review UI).
- [x] A course-wide due queue across flashcard sets, with the existing per-card review path.
- [x] Review streaks and seven-day history from UTC review days.
- [x] A compact dashboard-wide study activity strip with streak and seven-day history.
- [x] A described study plan built from an exam date, study items with optional material links, and optional AI suggestions.

### PR slices

1. [x] `feat(study): add a course-wide due review queue`
2. [x] `feat(study): show review streaks and seven-day activity`
3. [x] `feat(study): show dashboard-wide study activity`
4. [x] `feat(study): add described study plan items with linked materials`

## Phase 6 — Subject packs

**Goal:** extend beyond math without branching the app.

**Status:** In progress. The shared pack interface and the physics pack shipped; chemistry, biology, and languages remain.

- [x] A shared `SubjectToolPack` interface, with the math tools moved behind it.
- [x] **Physics:** vector resolution and arithmetic plus numeric dimension checks, gated by `app.physics_pack_enabled`.
- [x] **Physics:** dimensional analysis over the unit registry, reported alongside the numeric check.
- [ ] **Physics:** kinematics graphs.
- [ ] **Chemistry:** equation balancing and molar mass. Molecule rendering from SMILES is deferred until a reviewed renderer and its license are chosen.
- [ ] **Biology:** labeled diagrams and image annotation.
- [ ] **Languages:** conjugation drills, listening exercises, and vocabulary review using the same scheduler.

Each pack exposes tools through the shared interface in `src/lib/subjects/`. Do not fork the chat route per subject. Store new result shapes in `messages.subject_results` as a discriminated-union variant, not a new column.

### PR slices

1. [x] `refactor(study): put deterministic subject tools behind a shared pack interface`
2. [x] `feat(study): add the physics vector and dimension tools`

## Phase 7 — Team and deployment hardening

**Goal:** make the study workspace safe for shared deployments.

- Revisit organizations/workspaces before team or school features.
- Per-user and per-deployment quotas backed by `usage_events`.
- Audit logs for material and configuration actions.
- Rate limits for uploads, generation, and review writes.
- Backup and restore guidance for materials and the database.
- Playwright coverage for sign-in, course creation, material upload, generation, and review.

## Data model plan

| Table            | Purpose                   | Key rules                                                         |
| ---------------- | ------------------------- | ----------------------------------------------------------------- |
| `courses`        | Study containers          | Owner `user_id`; name; description; timestamps                    |
| `materials`      | Uploaded source documents | Owner; course FK; private storage key; extracted text; status     |
| `study_sets`     | Generated flashcard/quiz  | Course FK; material FK; kind; model snapshot; created by          |
| `cards`          | Flashcard content         | Study-set FK; front; back; topic; stable order                    |
| `card_reviews`   | Review history            | Card FK; user FK; rating; reviewed-at; due-at; interval; ease     |
| `quiz_questions` | Quiz content              | Study-set FK; prompt; choices; correct index; stable order        |
| `quiz_attempts`  | Quiz results              | Study-set FK; user FK; score; total; answers JSONB with Zod       |
| `usage_events`   | Generation accounting     | User; kind; model; input/output tokens; estimated cost; timestamp |

All study tables are additive. Keep `conversations.course_id` nullable so existing chats remain valid. Do not store generated cards inside `messages.parts`; they need their own review state.

## Out of scope for the first study release

- OCR, handwriting recognition, and scanned PDFs.
- Embeddings, pgvector, and retrieval over large libraries.
- Symbolic calculus, proof checking, and a full CAS.
- Live collaboration, shared decks, and classroom management.
- LMS integrations, mobile apps, and public sharing.
- Image generation and autonomous agents.
