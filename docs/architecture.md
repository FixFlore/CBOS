# Architecture

Status: **planned** — no application code exists yet.

## Runtime topology

```
Staff devices (browser) ── HTTPS (LAN only, local CA) ──┐
                                                        ▼
┌───────────────────────────── BertoOS server (one machine) ─────────────────────────────┐
│ Caddy :443 (TLS, internal CA; :80 → redirect)  — only LAN listener, firewall: LAN only │
│        │ proxy to 127.0.0.1:3080                                                        │
│ Next.js (App Router, Node) — bound to 127.0.0.1                                        │
│   UI (server + client components) → actions / route handlers → use cases              │
│   use cases → domain (pure) + repositories → SQLite                                    │
│ data/bertoos.db · data/media/{originals,renditions}/ · data/documents/ · data/backups/ │
└──────────────────────────────┬─────────────────────────────────────────────────────────┘
                               │ HTTPS outbound (server-side only)
                               ▼
                        Claude API (AI drafts)
```

- No public internet exposure (ADR-006, ADR-011). No router port forwarding.
- The app works fully without internet except AI buttons.

## Layers (imports only flow downward)

| Layer | Folder | May import | Must not |
|---|---|---|---|
| UI | `src/app/**`, `src/components/**` | use-case **queries** (server components only), actions, `lib/shared` | repositories, domain internals, secrets |
| Entry points | `src/server/actions/**`, `src/app/api/**` | use cases, `auth` | SQL, business rules |
| **Use cases** | `src/server/usecases/**` | domain, repositories, `auth`, `ai`, `pdf` | HTTP/React specifics |
| Domain | `src/server/domain/**` | `lib/shared` | DB, network, auth |
| Repositories | `src/server/repositories/**` | `db/schema`, Drizzle | business rules, auth |
| AI adapter | `src/server/ai/**` | SDK, own prompts/schemas | repositories (receives DTOs from use cases) |
| PDF | `src/server/pdf/**` | document schema | live catalog data (renders only `document_json`) |

- **Use cases are the only path to data** (ADR-012). Signature `(ctx, input) → DTO`; every use case:
  authorize → scope query by principal → Zod-validate → domain logic → repository (transaction)
  → audit → role-safe DTO.
- `ctx` is built once per request by `getRequestContext()` (session → principal). Server components
  call query use cases with it; client components receive only serialisable DTOs.
- Repositories importable only from use cases — ESLint `no-restricted-imports`.
- All server modules start with `import "server-only"`.

## Folder layout (implemented in Phase 1; ai/ and pdf/ arrive later)

```
src/
  proxy.ts                per-request CSP nonce, request id, locale redirect (not an auth layer)
  app/[locale]/(auth)/    login
  app/[locale]/(app)/     authenticated shell: home, media library, review
  app/api/                route handlers: health, media renditions
  components/ui/          primitives
  server/
    config.ts, context.ts, errors.ts, logger.ts, http.ts
    auth/                 password, tokens/CSRF, permissions (authorize), request-context
    actions/              server actions (thin adapters)
    usecases/             auth, users, audit, media/{ingest,library,review,links}
    domain/media/         pure fingerprint + format logic
    repositories/         users, sessions, audit, media (imported only by use cases)
    media/                read-only original access, managed store, analysis, renditions
    backup/               encrypted backup/restore
    db/                   client, schema/, migrate (backup first + invariant check), invariants
  lib/shared/             money.ts, quantity.ts, i18n.ts
  i18n/ui/{sq,en}.json, i18n/documents/{sq,en,de}.json
drizzle/                  committed migrations (0000 generated, 0001 invariants)
scripts/                  migrate, create-owner, reset-password, media-ingest, backup, restore, e2e-setup
deploy/Caddyfile          LAN HTTPS (Caddy, local CA)
deploy/windows/           server scripts: run-server/run-caddy/run-backup, install-server.ps1
data/                     runtime, git-ignored
tests/{unit,integration,e2e,helpers}
```

## HTTP security baseline

- HTTPS only (ADR-011); HSTS; cookies `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`.
- Headers on every response: `Referrer-Policy: no-referrer`, strict CSP (self only, no third-party
  scripts/fonts/images), `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`.
- Server actions: Next.js Origin/Host check with `serverActions.allowedOrigins` set to the exact
  LAN origin.
- Route handlers: authenticate + authorize via use cases; `GET`/`HEAD` never mutate; any
  state-changing handler verifies `Origin` exactly **and** a per-session CSRF token header.
- PDFs and media: served by authorized route handlers with `Cache-Control: private, no-store`
  (PDFs) — never from `public/`.
- `public/home/` holds only the Ciao Berto welcome film and its poster (already public on the
  company website); it is served without sign-in. Nothing else goes into `public/`.

## Media storage and ingestion (ADR-025)

- `data/media/originals/<aa>/<bb>/<sha256>.<ext>` — write-once, read-only files; the app's writer
  refuses to overwrite; hash verified on ingest, backup and restore.
- `data/media/renditions/…` — thumbnails/previews generated from originals, metadata-stripped,
  disposable and regenerable; the only image files served to browsers and embedded in PDFs.
- Bulk ingestion is a server-side admin job (use case `media.ingestFolder`) reading a folder on
  the server or an attached drive — no browser upload of thousands of files, no network service.
  Idempotent by hash, resumable per batch, bounded concurrency so the showroom stays responsive.
- Image search uses SQLite FTS5 plus stored visual fingerprints; no external search service.

## Deployment & operations

- One dedicated always-on machine (not a sales PC), full-disk encryption, UPS recommended,
  OS auto-updates scheduled outside opening hours.
- Next.js (`127.0.0.1:3080`; dev uses 3000) and Caddy run as SYSTEM scheduled tasks at boot,
  restarted after a crash; daily backup task at 21:00 (`deploy/windows/install-server.ps1`).
- LAN hostname via router DNS entry (e.g. `bertoos.lan`); each device trusts the Caddy root CA.
- Updates: stop → backup → deploy build → migrate (auto backup first) → start → smoke check
  `/api/health`.
- Logging: structured app logs to `data/logs/`, rotated; never log passwords, tokens, API keys,
  cost values or client contact data. `audit_log` (owner-only) is separate from app logs.
- Backups: see `database.md § Backups`.
- Time: stored UTC; displayed and "today" computed in `Europe/Belgrade` (Kosovo time zone).
