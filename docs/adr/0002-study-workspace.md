# 0002: Study workspace direction

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** AlybitDev

> **Update (2026-12-02):** Provider, model, and app settings management moved from the admin panel to `justchat.toml`. See [ADR 0004](0004-toml-configuration.md). The study decisions below still apply.

## Context

JustChat's shipped MVP is a self-hosted chat workspace: Auth.js accounts, an admin-controlled provider and model catalogue, streaming chat, image attachments, and server-side persistence. The product direction is now an AI study workspace for learners. Chat remains useful, but it is no longer the product's center.

The study workspace must:

- Ground explanations and generated study material in the learner's own notes and PDFs.
- Start with mathematics, including readable formulas and correct graphs, then extend to physics, chemistry, biology, and languages.
- Preserve the admin-controlled model catalogue and self-hosted deployment story.
- Keep learner data private and the deployment simple enough for one person to run.
- Avoid claiming study features before they exist.

Mathematics is the first subject because its answers are checkable, graphs are valuable, and deterministic tools can verify much of the output. It is also a crowded market, so the differentiator is the learner's own material plus active recall, not generic problem solving.

## Decision

### 1. Product model

Organize the study workspace around one loop:

```text
course -> material -> study set -> review -> progress
```

A course owns its material, conversations, and study sets. Chat is a tutor mode inside a course, not the home screen. The home screen shows due reviews, recent courses, and weak topics once those features exist.

### 2. Math first, deterministically

- Render math with KaTeX in markdown. Math rendering is required before any math-specific study feature.
- Generate graphs from a **plot specification** (expression, range, samples), never from model-authored coordinates or ASCII art.
- Evaluate expressions in a restricted parser with hard limits on range, sample count, and execution time. Never use `eval`, `new Function`, or arbitrary code execution.
- Store the plot specification, not a screenshot, so graphs re-render with the theme and can be edited.
- Treat symbolic calculus and proof as later work. Do not claim a symbolic result is correct unless a CAS or numeric check verified it.

### 3. Grounding in v1

- Accept PDF and plain-text material in the first study release. Store the original file privately and extract page-aware text.
- Page-aware extraction lets the tutor cite "page 4" even before retrieval exists.
- Send one document within the model context budget for the first release. Chunking and retrieval over a material library are Phase 4, not v1.
- Do not add OCR, handwriting recognition, or scanned-PDF support in v1. Reject or clearly flag documents without an extractable text layer.
- Treat all uploaded material as untrusted input. It can contain prompt injection; delimit it, label it as data, and never let it change system behavior.

### 4. Subject tool packs

Keep the chat route generic. Put subject-specific behavior behind the shared `SubjectToolPack` contract in `src/lib/subjects/types.ts`, with one pack per subject in `src/lib/subjects/<subject>/`. Math ships first as `src/lib/subjects/math/pack.ts`; physics, chemistry, biology, and languages follow as packs rather than separate applications. The spaced-repetition engine and course model are subject-agnostic.

### 5. Ownership and tenancy

Keep `user_id` as the ownership boundary for the study MVP. Do not add organizations or workspaces until a team deployment is validated; premature multi-tenancy would add a cross-cutting authorization change before the core loop exists. Centralize course, material, and study-set ownership checks in `src/lib/study/` so a future workspace boundary can be introduced in one layer.

Record token usage and generation counts in a `usage_events` ledger when study generation ships. This enables per-user caps now and quotas later without changing the generation path again.

### 6. Naming and licensing

Keep the JustChat name for now. A rename is a separate product and repository decision; do not mix it with study features. Licensing is recorded in ADR 0003: AGPL-3.0-only with a CLA.

### 7. Delivery order

Ship in this order:

1. Study shell: courses, folders, dashboard, study modes, KaTeX rendering.
2. Grounded core loop: PDF/text material, course-scoped search/read tools, generated flashcards and quizzes, review.
3. Math toolkit: safe evaluation, 2D plots, step-by-step helpers, numeric checks.
4. Retrieval and citations for larger material libraries.
5. Spaced repetition, progress, and study plans.
6. Subject packs for physics, chemistry, biology, and languages.
7. Team, quota, and deployment hardening.

The detailed phase breakdown lives in `docs/study-roadmap.md`.

## Consequences

- The schema grows with courses, materials, study sets, cards, reviews, quiz attempts, and usage events. All migrations are additive; existing conversations and messages remain valid.
- The first study release adds PDF extraction and math-rendering dependencies. Both need license, maintenance, and bundle review before they land.
- Study generation is more expensive than chat. Caps, usage events, and clear errors are part of the feature, not follow-up work.
- Math correctness needs deterministic checks. The UI must distinguish verified results from model reasoning.
- PDF parsing and prompt injection become part of the threat model. Uploads need size and page limits plus private storage.
- The chat MVP stays usable throughout. Do not break existing conversations when the study tables and routes are added.
- Tests must cover the scheduler, expression evaluator, generation schemas, ownership checks, and malformed model output. CI never calls a real provider.

## Alternatives considered

- **Chat-only tutor:** smallest change, but it is a commodity and gives the learner no reason to return. Rejected.
- **Generic multi-subject app first:** broader appeal, but shallow in every subject. Rejected in favor of a math-first vertical slice.
- **Let the model draw graphs:** flexible, but silently wrong and untestable. Rejected.
- **RAG-first:** better for large libraries, but delays the core loop and adds embeddings before the product is validated. Rejected for v1.
- **Multi-tenant workspaces now:** future-proof, but a cross-cutting authorization change before the first study feature. Deferred.
- **Rename the product now:** cleaner brand, but mixes a repository-wide rename with the product pivot. Deferred.
