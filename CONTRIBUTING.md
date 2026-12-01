# Contributing to JustChat

Thanks for helping build JustChat. This project is pre-alpha, so APIs, schema, and UI will change.

Before opening a PR, read [AGENTS.md](./AGENTS.md). It is the source of truth for architecture, coding standards, the PR workflow, and how to work with CodeRabbit.

## Quick workflow

1. Open or find an issue describing the change.
2. Create a branch from `main`:

   ```bash
   git switch main
   git pull --ff-only
   git switch -c feat/short-description
   ```

3. Make a focused change, add tests and docs.
4. Run the available checks (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`).
5. Commit using [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(admin): add provider form`.
6. Open a PR using the template. Draft PRs are welcome while work is in progress.
7. Address CI, CodeRabbit, and human review feedback.
8. A maintainer squash-merges the PR and deletes the branch.

## Rules

- Never commit secrets, `.env` files, real API keys, or production data.
- Do not push directly to `main`.
- Keep pull requests small and focused. Split unrelated refactors.
- Add a regression test when fixing a bug.
- Update `.env.example` and docs when configuration changes.
- Do not disable lint, type checks, tests, or security tooling to make CI pass.

## Security issues

Do not open a public issue. Follow [SECURITY.md](./SECURITY.md).
