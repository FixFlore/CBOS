---
name: bertoos-architecture
description: Use when creating or moving files, adding a feature module, adding a dependency, deciding where code belongs (UI, entry point, use case, domain, repository, AI, PDF), touching server/network setup, or making any structural or technology decision in BertoOS.
---

# BertoOS Architecture

Facts live in `docs/architecture.md` (layers, topology, HTTP baseline, operations) and
`docs/decisions.md` (ADRs, dependencies). This skill says how to apply them.

## Responsibilities
- Place code in the correct layer; keep imports flowing downward.
- Guard local-first, no-public-exposure, and the dependency policy.
- Record structural decisions as ADRs.

## Rules
1. Use the layer table in `docs/architecture.md § Layers`. In short:
   UI → entry points → **use cases** → domain + repositories.
2. **Every read and write goes through a use case** `(ctx, input) → DTO` (ADR-012). Server
   components call query use cases; server actions and route handlers call command/query use cases.
   Never call a repository from anywhere else — the ESLint rule must stay green.
3. Domain code (`src/server/domain`) is pure: no DB, no network, no auth, fully unit-testable.
   Money math, pricing resolution, totals, approval evaluation, state machines and stock math live here.
4. The AI adapter and PDF renderer receive DTOs/`document_json` from use cases; they never query data.
5. Shared browser-safe code only in `src/lib/shared`. Server files start with `import "server-only"`.
6. Runtime data (`data/`) and `.env.local` are git-ignored; the repo is a local git repository.

## Constraints
- No cloud infrastructure, no public exposure, HTTPS on LAN (ADR-001, ADR-006, ADR-011).
  Never bind Next.js to a LAN interface; never propose tunnels, port forwarding, or hosted proxies.
- No MCP servers, SaaS, queues, Redis, workers, microservices or Docker orchestration.
- Runtime dependencies beyond baseline → add a row to `docs/decisions.md § Dependencies` (ADR-020).
- Scheduled jobs are avoided: derive time-based state on read (e.g. offer expiry).

## Workflows

### Adding a feature
1. Confirm it is in the current phase of `docs/roadmap.md` and its prerequisites are answered.
2. Read the skills it touches (usually database, products, security, ui, testing).
3. Order: schema + migration → repository → domain (unit tests) → use case with `authorize()` and
   scoping (integration tests) → entry point → UI → e2e.
4. Update the relevant `docs/` file in the same change.

### Structural decision
1. Add an ADR (`proposed`): context, options, decision, consequences.
2. Ask the owner when it is irreversible or affects cost, infrastructure or data leaving the machine.
3. Mark `accepted` only after agreement; supersede, never rewrite, accepted ADRs.

## Done checklist
- [ ] Data access only via use cases; import-restriction lint passes
- [ ] Domain logic pure and unit-tested
- [ ] No new external service or exposure; dependencies recorded
- [ ] Docs updated
