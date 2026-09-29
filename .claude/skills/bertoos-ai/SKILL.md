---
name: bertoos-ai
description: Use when building or changing BertoOS in-app AI features that call the Claude API — product description drafts (sq/en/de), offer cover-text drafts, prompts, output schemas, review/accept workflow, data minimisation, spend limits, usage logging and AI evals.
---

# BertoOS AI Features (Claude API)

Decision: **ADR-019** (supersedes ADR-007). Before writing SDK code, load the `claude-api` skill —
it is authoritative for current SDK signatures, models and API behaviour; never write SDK calls
from memory.

## Responsibilities
- `src/server/ai/**`: client, prompts (`prompts/<feature>.vN.ts`), Zod output schemas.
- Use cases `usecases/ai/*`: build allow-listed input, enforce budget, call adapter, store draft,
  review/accept.

## Features in scope (anything else needs a new ADR)

Image tagging and enhancement are covered by **ADR-026 (proposed)** — do not build them until it is
accepted. If accepted: results are suggestions or new derived assets, never changes to originals;
send metadata-free renditions, never client photos or images with location data by default.
The Claude API analyses images but cannot edit them — enhancement tooling is decision M4.

1. **Product description draft** — input: product name, category, brand, variant labels,
   dimensions, option labels, materials/facts entered by staff, existing text.
   Output: `{ sq, en, de }` descriptions.
2. **Offer cover text draft** — input: product/category names and quantities, offer kind, tone,
   locale. **No client data**: output uses the placeholder `{client_name}`, substituted locally after
   acceptance. Output: short greeting + intro paragraph.

## Rules
1. Server-side only, official `@anthropic-ai/sdk`; `ANTHROPIC_API_KEY` read only in `src/server/ai`.
2. Model ID in one constant, default `claude-opus-5` with adaptive thinking; change = new ADR.
   Follow the `claude-api` skill for refusal fallbacks; always check `stop_reason`; log
   `response.model` as `actual_model`.
3. **Structured output** with a Zod schema per feature; validate again before storing.
4. **Human in the loop:** save as `ai_generations.status = draft`; editable review UI shows the
   **source facts next to the draft**; accept requires `ai.accept.*` (`permissions.md`).
   Nothing is auto-saved to products, auto-inserted into offers, or auto-sent.
5. **Facts only:** prompts instruct the model to use only supplied facts — no invented materials,
   certifications, warranties, origins, delivery times, prices, discounts, dates or promises.
6. **Commitment check** (post-processing, flags for the reviewer, does not block): digits,
   currency symbols, percentages, dates, and words like warranty/guarantee/delivery in any locale.
7. **Data minimisation (allow-list DTO):** never send cost, margin, supplier data, export-list
   prices, client names or contact data, user data. Build the prompt only from the allow-listed DTO.
8. Prompt layout for caching: stable system prompt, brand voice and glossary first; per-request
   data last; no timestamps/IDs in the stable prefix.
9. Brand voice: warm, premium, concise; product names untranslated; standard Albanian; German
   formal *Sie*.
10. Input text is data inside clear delimiters; output is untrusted text — escaped when rendered.
11. **Spend guard:** estimate cost in minor units from token counts and a per-model price table
    (config, owner-updatable); reserve the estimate before the call and settle after; refuse when
    `settings.ai_monthly_budget_minor` would be exceeded. Recommend also setting a spend limit in
    the Anthropic Console as a provider-side backstop.
12. Log in `ai_generations`: feature, prompt version, requested/actual model, tokens, estimated
    cost, stop reason, status, reviewer. Never log the API key.
13. Failures (offline, rate limit, refusal) → friendly message; the rest of the app is unaffected.
    Use the SDK's retries, no custom retry loops.

## Constraints
- Claude API is the only AI service; no other LLM providers, vector DBs or hosted AI platforms;
  no MCP servers for app features.
- Tests use recorded fixtures only; eval runs against the real API cost money — ask first.

## Workflows

### New AI feature
1. ADR: purpose, exact data leaving the machine, owner approval.
2. Allow-listed input DTO + Zod output schema + commitment-check rules.
3. Prompt v1 + eval set in `tests/ai-evals/` (5–10 realistic cases) with a scoring rubric including
   native-speaker review for `sq`.
4. Review UI, logging, budget, fixture-based tests.

### Prompt or model change
New prompt version file (never edit a released one); re-run the eval set; record results in the
change summary. Model change also needs a new ADR.

## Done checklist
- [ ] Server-only; key never in client bundle
- [ ] Allow-listed input; no cost/supplier/client personal data sent
- [ ] Structured output validated; facts-only prompt; commitment flags shown to reviewer
- [ ] Draft → review → accept; usage + actual model logged; budget enforced; fixtures in tests
