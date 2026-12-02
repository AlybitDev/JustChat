# Security Policy

JustChat stores AI provider credentials and private conversations, so security reports are taken seriously.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting:

1. Open the **Security** tab of this repository.
2. Select **Report a vulnerability**.
3. Include the affected commit or version, reproduction steps, impact, and any suggested fix.

Do not open a public issue, discussion, or pull request for an unfixed vulnerability. Do not include real API keys, conversation data, or other people's data in a report.

We will acknowledge reports as soon as possible. This is a pre-alpha project maintained on a best-effort basis, so no fixed response SLA is offered yet.

## Supported versions

The project is pre-alpha. Only the `main` branch is supported.

## In scope

- Exposure or plaintext storage of provider API keys
- Authentication or authorization bypass, including access to another user's data
- Access to another user's conversations, courses, materials, or messages
- Server-side request forgery through provider base URLs
- Cross-site scripting through model output or markdown rendering
- Secrets leaking into logs, builds, or client bundles
- Destructive database migrations reachable through user input

## Out of scope

- Vulnerabilities in third-party providers or models
- Denial of service from intentionally huge prompts when limits are not yet implemented
- Issues that require a compromised deployment configuration or environment secrets
- Reports that only affect a development-only configuration

## Safe harbor

Good-faith security research is welcome. Do not access other users' data, disrupt the service, or publish details before a fix is available.
