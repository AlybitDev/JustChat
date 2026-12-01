# 0001: Initial stack

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** AlybitDev

## Context

JustChat is a new open-source, self-hostable ChatGPT alternative. The first version needs authentication with an admin role, an admin-managed provider/model catalogue, streaming chat, conversation history, and a deployment story simple enough for self-hosters. The project will be built largely with AI coding agents, so the stack should have strong conventions, good documentation, and a large ecosystem.

## Decision

Use a single Next.js application with:

- Next.js App Router, React, and strict TypeScript
- Tailwind CSS and shadcn/ui for the interface
- PostgreSQL with Drizzle ORM and drizzle-kit migrations
- Auth.js for authentication, with roles stored in PostgreSQL
- Vercel AI SDK (`ai` plus provider packages) for streaming and provider abstraction
- pnpm for package management
- Vitest, React Testing Library, and Playwright for tests
- Docker Compose for local PostgreSQL and self-hosted deployment

## Consequences

- One deployable unit and one language across the stack keeps onboarding and agent context simple.
- Server Components and route handlers keep provider keys and authorization on the server.
- PostgreSQL is a dependable default for self-hosting and supports the relational model needed for users, providers, models, conversations, and messages.
- Drizzle keeps schema and migrations in TypeScript while still producing reviewable SQL.
- The AI SDK gives a consistent streaming interface, but provider-specific behaviour still needs explicit model capability flags.
- Next.js and Auth.js add framework-specific patterns that must be documented in `AGENTS.md` so agents do not invent alternatives.

## Alternatives considered

- **SvelteKit:** smaller runtime and a clean developer experience, but a smaller ecosystem for auth, UI components, and AI streaming examples.
- **Separate React + Hono API:** a cleaner API boundary, but two deployables, duplicated types, and more operational overhead for the first version.
- **Prisma instead of Drizzle:** mature tooling, but Drizzle's SQL-first migrations and lighter runtime fit the self-hosted goal better.
