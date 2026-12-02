# 0003: AGPL-3.0-only license and CLA

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** AlybitDev

## Context

JustChat was MIT licensed. The project is now an open-source study workspace whose first audience is individual learners. The maintainer wants the source to remain open and self-hostable, but does not want a third party to take the code and operate a modified, proprietary hosted version without contributing the changes back. The project may later offer alternative commercial terms to organizations that cannot comply with a copyleft license.

The repository currently has a single contributor, so the license can change without gathering contributor approvals. Once outside contributions are accepted, relicensing or dual licensing requires a contributor license agreement.

## Decision

1. License the project under the **GNU Affero General Public License, version 3 only** (`AGPL-3.0-only`).
2. Keep copyright ownership with the maintainer and require a **Contributor License Agreement** for external contributions. The CLA grants the maintainer the right to relicense contributions, which preserves the option of alternative commercial terms.
3. Do not grant trademark rights with the software license. The JustChat name and logo are covered by `TRADEMARKS.md`.
4. Keep the public README factual: state the license and the network-source obligation. Do not describe future business terms there.
5. Revisit the license if the primary audience becomes schools or enterprises, where AGPL is often a procurement blocker. At that point, evaluate Apache-2.0 with an open-core boundary.

## Consequences

- The project remains OSI-approved open source.
- Anyone who modifies JustChat and offers it over a network must offer the corresponding source under the AGPL.
- A competitor can still host the unmodified code and compete. The license is not a moat; brand, hosted convenience, and proprietary add-ons are.
- Some companies and schools prohibit AGPL. A commercial license option can address that later.
- External contributions require a CLA before merge. Do not accept a PR without it.
- The CLA is a template until reviewed by counsel. Keep the signature record in the PR.
- MIT, Apache, and ISC dependencies remain compatible. Do not copy code from a project whose license is incompatible with AGPL.

## Alternatives considered

- **MIT:** maximum adoption, but allows a proprietary hosted fork. Rejected for the primary audience.
- **Apache-2.0:** adds a patent grant and is enterprise-friendly, but has the same proprietary-fork problem as MIT. Rejected for now.
- **BUSL-1.1 or Elastic 2.0:** restricts competing hosted use, but is not OSI-approved open source. Rejected because open source is a product requirement.
- **Open-core with an Apache-2.0 core:** strong for B2B, but premature before the study loop is validated. Deferred.
