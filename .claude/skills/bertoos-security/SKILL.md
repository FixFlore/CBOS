---
name: bertoos-security
description: Use when touching authentication, sessions, the request context/principal, authorize() and row scoping in use cases, role-safe DTOs, route handlers and CSRF, security headers, HTTPS/LAN setup, file uploads and downloads, secrets, logging, backups, approvals as a control, or anything that could leak cost prices or client data in BertoOS.
---

# BertoOS Security

Facts: `docs/permissions.md` (matrix), `docs/architecture.md § HTTP security baseline`,
ADR-008 (auth), ADR-011 (network), ADR-012 (use-case layer), ADR-013/015 (approval as a control).

## Responsibilities
- Authentication, sessions, request context, authorization inside use cases.
- Transport and HTTP hardening, CSRF, uploads/downloads, secrets, logs, backups.

## Rules

### Authorization (ADR-012)
1. Every use case starts with `authorize(ctx, permission, resource)` and scopes its query by the
   principal (sales → `salesperson_id = ctx.user.id` where the matrix says "own").
   Entry-point checks are extra, never the only control.
2. Load the resource, then authorize against it (ownership, status) — never trust IDs from input.
3. Role-safe DTOs: sales DTO **types** have no cost/margin/supplier/export-list fields.
4. Approval is a security control: send is refused unless approval is not required or its
   `content_hash` matches; catalog lines ignore any client-supplied price.

### Sessions & auth (ADR-008)
5. argon2id; session token random, stored hashed; cookie `__Host-…; Secure; HttpOnly; SameSite=Lax`.
6. Idle and absolute timeouts from settings; rotate on login; revoke all sessions on logout-all,
   password change, role change, deactivation.
7. Login rate limiting per account + IP with backoff; generic error messages.

### Transport & HTTP (ADR-011)
8. HTTPS only; Next.js on `127.0.0.1`; never suggest plain HTTP, tunnels or port forwarding.
9. Security headers from the architecture baseline on every response.
10. Server actions: exact `allowedOrigins`. Route handlers: authorize via use case; `GET` is
    side-effect free; state-changing handlers check `Origin` exactly **and** the per-session CSRF
    token header.
11. PDFs/media only through authorized route handlers, `Cache-Control: private, no-store` for PDFs,
    `Content-Disposition` with safe generated file names.

### Data handling
12. Validate all input with Zod inside use cases (IDs, enums, decimals, file metadata).
13. Images (ADR-025): validate by magic bytes, full decode, size and pixel limits (decompression
    bombs); store the **original unchanged** (content-addressed, read-only, outside `public/`);
    serve only **renditions** (re-encoded, metadata-stripped) to browsers and PDFs. Originals and
    location metadata (GPS) are owner-only. SVG and other active formats are rejected.
14. Secrets only in `.env.local` (restricted file permissions); none with `NEXT_PUBLIC_`.
15. App logs never contain passwords, tokens, API keys, cost values, client contact data, or
    full URLs carrying tokens. `audit_log` records personal-data fields as "changed".
16. Backups encrypted; server disk encrypted; restore tested.

## Constraints
- No third-party identity provider, no cloud secrets manager, no public exposure (ADR-006).
- Data sent to the Claude API follows ADR-019 (no cost, supplier, or client personal data).
- Future share links: follow `permissions.md § Future: client access` exactly.

## Workflows

### New use case / entry point
1. Pick the permission from `permissions.md` (new row → ask owner).
2. `authorize` + scoping + Zod + DTO mapping in the use case.
3. Tests: every forbidden role rejected; sales cannot reach another salesperson's resource;
   serialized sales DTO has no forbidden keys; route handler rejects bad Origin/missing CSRF.

### Phase-end security review
Permission tests for all use cases, DTO leak tests, approval-bypass tests (edit after approval,
revision of approved, custom line, client-supplied price), header check, `npm audit`, secret scan,
backup restore, TLS/firewall check on the server.

## Done checklist
- [ ] `authorize` + scoping in every use case; forbidden-role tests
- [ ] No owner-only fields in sales DTOs (tested)
- [ ] CSRF/Origin on state-changing route handlers; headers present
- [ ] Inputs validated; uploads safe; no secrets/tokens/PII in logs
