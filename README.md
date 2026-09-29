# BertoOS

Internal, local-first operating system for **Ciao Berto**. Status: **Phase 1 (Foundation) + image
library foundation**. Product catalog, pricing, offers and inventory are **not built yet** — they
wait for the business answers in `docs/business-data-interview.md` (blockers A1–A3).

Project rules: `CLAUDE.md` · decisions: `docs/decisions.md` · architecture: `docs/architecture.md`.

## Requirements

- Node.js ≥ 22 (developed on 24), npm
- Windows or Linux; no cloud services, no external database

## First-time setup (local development)

```bash
npm install
cp .env.example .env.local        # then fill APP_SECRET and BACKUP_ENCRYPTION_KEY (commands inside)
npm run db:migrate                # creates data/bertoos.db, verifies invariants
npm run user:create-owner -- --name "Full Name" --email owner@example.com   # prompts for password
npm run dev                       # http://127.0.0.1:3000 (bound to localhost only)
```

## Users

The first owner is created with `npm run user:create-owner`. After that the owner adds sales staff
(and further owners) in the app under **Përdoruesit / Users**. Everyone changes their own password
under **Llogaria ime / My account**.

## Image library

Index an existing folder **in place** (originals are opened read-only and never modified):

```bash
npm run media:ingest -- --as owner@example.com "D:\Ciao Berto\Produkts"
```

- `--mode copy` additionally stores a write-once, read-only managed copy of each original.
- Re-running is safe and fast; changed or missing source files are detected and flagged.
- Review decisions (usage status, duplicates) are made by the owner in the app under *Rishikimi*.

## Quality gates

```bash
npm run typecheck
npm run lint
npm run test         # unit + integration (real SQLite in temp dirs)
npm run build
npm run test:e2e     # production build + Playwright (isolated data/e2e, synthetic images)
```

## Backups

```bash
npm run backup -- --label daily                                   # encrypted DB + managed originals
npm run backup:restore -- --file data/backups/<file>.db.enc --target D:\restore\bertoos.db
```

Restore never overwrites an existing file. Keep `BACKUP_ENCRYPTION_KEY` offline — without it
backups cannot be restored. Referenced (in-place) originals are **not** backed up by BertoOS
(decision M10). Scheduling (hourly/daily) is done with Windows Task Scheduler — not yet set up.

## Security notes

- Never exposed to the internet. Production uses local HTTPS via Caddy (`deploy/Caddyfile.example`);
  Next.js listens on 127.0.0.1 only.
- Secrets only in `.env.local` (git-ignored). Passwords are argon2id hashes; sessions are stored as
  token hashes.
- All data access goes through authorized use cases (`src/server/usecases`); ESLint enforces it.
