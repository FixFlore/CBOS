# Media Library

Business and data rules for Ciao Berto's image library. Decisions: ADR-025 (library),
ADR-026 (AI image operations, proposed). Storage requirements: `database.md § Media`.
Access: `permissions.md`. Question IDs (M1 …) refer to `decisions.md § Open questions`.

## Requirements (owner, 2026-09-29)

1. Bulk ingestion of the existing image library **before** product creation.
2. Images exist independently of products; product association is optional and can be added later.
3. Existing post-ready images are never automatically altered.
4. Original files are immutable.
5. AI enhancement is an optional, secondary operation.
6. Duplicate detection, metadata extraction, image search and human review are supported.

## Evidence (sample scan, 2026-09-29)

Scanned 402 JPG/PNG files in `Desktop/Produkts`, `Dera Avanti/Classic/Elitano/Lumina/Zenith`,
`Images`, `Foto nga Klienti` (~0.8 GB). The full library's location and size are UNKNOWN (M1).

| Finding | Consequence |
|---|---|
| 3 byte-identical files stored in different product folders (e.g. `Door/Bella/25252.jpg` = `Door/Merano/25252.jpg`) | Folder ≠ product; one image may link to several products |
| 19 file names reused for different content | File name is not identity; content hash is |
| 155 files with EXIF, **6 with GPS location** | Extract and keep metadata; GPS is sensitive and never leaves the original |
| 433×650 px up to 7008×4672 px; RGB, RGBA and palette PNGs | Display uses generated previews; originals are never converted |
| `Foto nga Klienti` = client-supplied photos | Consent/privacy question (M7); excluded from AI by default |

## Concepts

| Concept | Meaning |
|---|---|
| **Asset** | One unique image content (identified by SHA-256 of the original bytes) with its own internal ID |
| **Original** | The ingested file, stored byte-for-byte, read-only, forever |
| **Source record** | Every place an asset was found (path, file name, folder, batch). One asset may have many |
| **Rendition** | Generated thumbnail/preview for display. Disposable, regenerable, metadata-stripped |
| **Derived asset** | A new asset produced from another (e.g. AI-enhanced). Never replaces its parent |
| **Link** | Optional association asset ↔ product / variant / set / option value, with a role (primary, gallery, detail, technical) |
| **Ingest batch** | One bulk import run with its counts, errors and report |

## Rules

### Immutability
- Originals are stored content-addressed (`data/media/originals/<aa>/<bb>/<sha256>.<ext>`), write-once,
  read-only on disk. Nothing in BertoOS re-encodes, crops, compresses, colour-converts, rotates or
  strips an original.
- Integrity: the stored file's SHA-256 must equal the asset's hash — checked on ingest, backup and restore.
- "Post-ready" images are used as they are. Any change is a **new derived asset** requiring review.
- Assets are never hard-deleted in V1; they can be hidden (`archived`) by the owner.

### Ingestion
- Bulk ingestion from a folder on the server or an attached drive, run by an authorized user as an
  admin job; resumable and idempotent (same bytes → same asset).
- Per file: validate (real image by magic bytes, decodable, within size/pixel limits), hash, store
  original, extract metadata, create renditions, compute visual fingerprint, record source.
- Invalid or oversize files are **reported, not altered** — they stay out of the library until a
  person decides.
- Folder and file names are stored as **hints** (e.g. `Door/Bella`) and can be shown as link
  suggestions; they never create links automatically.
- Accepted formats V1: JPEG, PNG, WebP (WebP added 2026-10-01 for the ciaoberto.hu door photos; TIFF/HEIC/RAW/PSD pending M3). SVG and video: no.

### Duplicates
- **Exact duplicates** (same SHA-256): stored once; every source location recorded. Lossless — no review needed.
- **Near duplicates** (visual fingerprint distance below a threshold: resized, re-exported, cropped):
  flagged as candidates for **human review**; decisions `same image / keep both / prefer one`.
  Never merged, hidden or deleted automatically.
  Exception (owner, 2026-11-17): pairs involving a 3D render layer (folder `…/3D` or below, e.g.
  `Dyer/CLASSIC/3D`) are not shown for review — the colour layers of one door look alike by design.
  They stay in `media_duplicate_candidates` (nothing deleted or decided).

### Metadata
- Technical: format, width, height, orientation tag, colour mode, file size, bit depth.
- EXIF/IPTC/XMP: capture date, camera, lens, author/copyright fields — stored as extracted JSON.
- Sensitive: GPS and similar location data are flagged (`has_location`), visible only to the owner,
  and never copied into renditions, PDFs, AI requests or exports.
- Human metadata: title, description (sq/en/de), tags, usage status, rights/source notes.

### Usage status and review
- `usage_status`: `unknown` (default) · `post_ready` · `needs_work` · `do_not_use` — set by people (M2).
- `review_status`: `new` → `reviewed`. The review queue shows new assets, near-duplicate candidates,
  suggested links, sensitive metadata and failed files.
- Every review decision is an append-only event (who, when, what).

### Search
Filter and search by: file name, source path hints, tags, title/description, dimensions,
orientation, capture date, format, usage status, review status, linked/unlinked, linked product,
duplicate status, batch. Visual "find similar" by fingerprint. Text search via SQLite FTS5.
Optional AI-generated tags/descriptions only if ADR-026 is accepted.

### Product association
- Optional, many-to-many, added any time; one asset can illustrate several products (evidence above).
- A link records role, position and who linked it. Offers and PDFs use a linked asset's rendition;
  the final offer PDF embeds it, so later link changes never alter sent documents.

### AI operations (optional, secondary — ADR-026, proposed)
- **Enhancement** (upscale, exposure, background cleanup…) always creates a **derived asset** with
  parent, operation, tool, parameters, requester; it starts as `proposed` and is usable only after
  human acceptance. The original remains and stays the default.
- **Tagging/description** (vision analysis) produces suggestions only; accepted by a person.
- Constraint: the Claude API analyses images but does not edit or generate them. Enhancement
  therefore needs a local tool or another provider — which ADR-001/019 currently forbid (M4).
- Sending images to any AI service is data leaving the machine: owner opt-in per ADR; client photos
  and images with location data excluded by default (M5, M7).

## Implemented (2026-09-29)

- Import: `npm run media:ingest` (CLI) or **Rishikimi → Importo një dosje** (owner). Web imports
  run in the background, one at a time per server; the review page refreshes while running.
- Rejected files are listed once, not again on every re-scan.
- Tags: free text, lower-case, max 20 per image, set by reviewers; clickable filter chips.
- Search matches file names, folder names, titles and tags (LIKE; FTS5 later if needed).
- Original download: owner only, served untouched as an attachment; refused if the file on disk
  changed since indexing (re-scan first).
