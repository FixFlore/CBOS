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
- Review decisions (usage status, duplicates) are made by the owner in the app under _Rishikimi_.

## Sofa catalog

The sofa section comes from the database (ADR-028). The owner's data sheet was converted to
`scripts/seed/sofas-2026-09-30.json` and is imported once:

```bash
npm run db:migrate
npm run catalog:import -- --as owner@example.com scripts/seed/sofas-2026-09-30.json
```

Models that already exist are skipped. After that, prices are changed in the app
(product page → "Ndrysho çmimet"); leather is always 2 × the fabric price.

An updated, **owner-approved** sofa list is applied with the sync (new models, changed codes and
sizes, new prices as dated rows; sofas missing from the list are archived, corners untouched):

```bash
npm run catalog:sync -- --as owner@example.com scripts/seed/sofas-sync-2026-09-30.json
```

Doors, handles and hinges come from the owner's door sheet (converted to JSON); existing doors and
options are skipped, never overwritten:

```bash
npm run catalog:import-doors -- --as owner@example.com scripts/seed/doors-2026-10-01.json
```

## Company (brand, legal details, banks)

Every install shows its own company (ADR-035): Settings → Company, or from a file:

```bash
npm run company:set -- --as owner@example.com scripts/seed/ciao-berto/company.json
```

A fresh install without company settings shows "BOLD OS".

## BOLD OS sample

A fictional furniture company with generated data and placeholder photos, for showing the product
(no Ciao Berto data). Its own data (`data-sample/`) and build directory; runs beside the normal app:

```bash
npm run sample:setup   # once; logins in data-sample/SAMPLE-LOGINS.txt
npm run sample:dev     # http://127.0.0.1:3200
```

Rebuild: delete `data-sample/` and `data-sample-photos/`, then `npm run sample:setup` again.

## Quality gates

```bash
npm run typecheck
npm run lint
npm run test         # unit + integration (real SQLite in temp dirs)
npm run build
npm run test:e2e     # builds, then Playwright (isolated data/e2e, synthetic images)
```

## Backups

```bash
npm run backup -- --label daily                                   # encrypted DB + managed originals
npm run backup:restore -- --file data/backups/<file>.db.enc --target D:\restore\bertoos.db
```

Restore never overwrites an existing file. Keep `BACKUP_ENCRYPTION_KEY` offline — without it
backups cannot be restored. Referenced (in-place) originals are **not** backed up by BertoOS
(decision M10). Daily scheduling: `BertoOS-Backup` task (see Server).

## Server (Windows)

A server is a **separate folder** (e.g. `C:\BertoOS`), never the development checkout. Currently a
staff PC acts as the server; the company server repeats the same steps plus a backup restore.

```bash
git clone https://github.com/FixFlore/CBOS.git C:\BertoOS
cd C:\BertoOS
npm ci --ignore-scripts        # native modules ship prebuilt; skips a needless C++ compile
# .env.local: NODE_ENV=production, DATA_DIR=./data, new APP_SECRET + BACKUP_ENCRYPTION_KEY, TRUST_PROXY=true
npm run db:migrate
npm run build
npm run user:create-owner -- --name "Full Name" --email owner@example.com
```

Put `caddy.exe` (Windows amd64, from caddyserver.com) in `tools\`, then as administrator:

```bash
powershell -ExecutionPolicy Bypass -File deploy\windows\install-server.ps1 -Hosts "localhost, <LAN IP>"
```

- PowerShell blocking `npm` ("running scripts is disabled")? Use `npm.cmd` instead.
- Staff devices open `https://<LAN IP>` after installing `dataertoos-root-ca.crt` as a trusted root.
- The LAN IP must not change: reserve it in the router (DHCP reservation).
- The network must be set to **Private** in Windows, otherwise the firewall rule does not apply.
- Update: `git pull` → `npm ci --ignore-scripts` → `npm run build` → `npm run db:migrate`
  (backs up first) → restart the `BertoOS-App` task → check `/api/health`.
- After the update that adds migration 0021 (ADR-035), once: `npm run company:set -- --as <owner
e-mail> scripts/seed/ciao-berto/company.json` — until then the app shows "BOLD OS".
- Logs: `data\logs\`. Backups: `dataackups\` (daily 21:00). No 30-day pruning yet.

## Security notes

- Never exposed to the internet. Production uses local HTTPS via Caddy (`deploy/Caddyfile`);
  Next.js listens on 127.0.0.1 only.
- Secrets only in `.env.local` (git-ignored). Passwords are argon2id hashes; sessions are stored as
  token hashes.
- All data access goes through authorized use cases (`src/server/usecases`); ESLint enforces it.
